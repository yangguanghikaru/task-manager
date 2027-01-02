import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Engine } from "@babylonjs/core/Engines/engine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import "babylon-mmd/esm/Loader/mmdOutlineRenderer";
import { MmdStandardMaterialBuilder } from "babylon-mmd/esm/Loader/mmdStandardMaterialBuilder";
import "babylon-mmd/esm/Loader/pmxLoader";
import { SdefInjector } from "babylon-mmd/esm/Loader/sdefInjector";
import { VmdLoader } from "babylon-mmd/esm/Loader/vmdLoader";
import "babylon-mmd/esm/Runtime/Animation/mmdRuntimeCameraAnimation";
import "babylon-mmd/esm/Runtime/Animation/mmdRuntimeModelAnimation";
import { MmdCamera } from "babylon-mmd/esm/Runtime/mmdCamera";
import type { MmdMesh } from "babylon-mmd/esm/Runtime/mmdMesh";
import { MmdRuntime } from "babylon-mmd/esm/Runtime/mmdRuntime";
import { MmdStandardMaterialProxy } from "babylon-mmd/esm/Runtime/mmdStandardMaterialProxy";
import { MmdWasmInstanceTypeSPR } from "babylon-mmd/esm/Runtime/Optimized/InstanceType/singlePhysicsRelease";
import { GetMmdWasmInstance } from "babylon-mmd/esm/Runtime/Optimized/mmdWasmInstance";
import { MultiPhysicsRuntime } from "babylon-mmd/esm/Runtime/Optimized/Physics/Bind/Impl/multiPhysicsRuntime";
import { MmdBulletPhysics } from "babylon-mmd/esm/Runtime/Optimized/Physics/mmdBulletPhysics";
import { unzipSync } from "fflate";

// MMD（3Dモデルとダンスのデータ）を canvas に描く部品。React には依存しない。
// モデルの zip とダンス（.vmd）は、呼ぶ側が渡す。この部品は、どこにも送信も保存もしない

const MAX_FPS = 60; // ずっと動かすので、速い画面でも毎秒60回までにする
const BLEND_SECONDS = 0.6; // ダンスの終わりから始めへ戻るとき、なめらかにつなぐ秒数
// 長さの差が150コマ（5秒）未満なら、同じ曲のために作られたカメラ・表情とみなす
const SAME_SONG_TOLERANCE = 150;

const IMAGE_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  bmp: "image/bmp",
  gif: "image/gif",
  webp: "image/webp",
};

// 選べる表情と、使うモーフ（顔の形の変化）の名前。モデルにない名前は使わない
const MOODS: Record<string, string[]> = {
  ほほえみ: ["にこり", "口角上げ"],
  笑顔: ["笑い", "口角上げ"],
  困り顔: ["困る"],
  照れ: ["照れ", "恥ずかしい"],
  びっくり: ["びっくり"],
};

export type MmdView = {
  zoom: number; // 大きさ。1 で全身が画面に入る
  place: number; // 左右の位置。-1（左端）〜 1（右端）
  useCamera: boolean; // ダンス用のカメラの動きを使う（大きさと左右の位置は効かなくなる）
  mood: string; // ダンスの口の動きに重ねる表情（MOODS の名前）。空なら重ねない
};

export type MmdStage = {
  cameraReady: boolean; // ダンス用のカメラの動きが使えるか（渡していない・長さが合わないときは false）
  moods: string[]; // このモデルで選べる表情
  setView: (view: MmdView) => void;
  setPaused: (paused: boolean) => void;
  dispose: () => void;
};

type ZipEntry = { path: string; data: Uint8Array<ArrayBuffer> };

// zip の名前の文字コードは、分からないことがある（中国語の GBK か、日本語の Shift_JIS）。
// 読めた名前をすべて返す。fflate は、UTF-8 の印がない名前を1バイトずつの文字にして返す
function possibleNames(name: string): string[] {
  const codes = Array.from(name, (c) => c.charCodeAt(0));
  if (codes.some((code) => code > 255)) return [name];
  const names = new Set<string>();
  for (const encoding of ["utf-8", "gbk", "shift_jis"]) {
    try {
      const decoder = new TextDecoder(encoding, { fatal: true });
      names.add(decoder.decode(Uint8Array.from(codes)));
    } catch {
      // この文字コードでは読めない
    }
  }
  return names.size > 0 ? [...names] : [name];
}

async function readZip(zip: Blob): Promise<ZipEntry[]> {
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  return Object.entries(files).flatMap(([name, data]) =>
    possibleNames(name).map((path) => ({
      path: path.replaceAll("\\", "/"),
      data: data as Uint8Array<ArrayBuffer>,
    })),
  );
}

const extensionOf = (path: string) =>
  path.slice(path.lastIndexOf(".") + 1).toLowerCase();

/** zip の中のモデル（.pmx）のパスを、大きい順に返す。衣装ちがいで2つ以上入っていることがある */
export async function listMmdModels(zip: Blob): Promise<string[]> {
  const models = (await readZip(zip)).filter(
    (entry) => extensionOf(entry.path) === "pmx",
  );
  return models
    .filter((m, i) => models.findIndex((o) => o.data === m.data) === i)
    .sort((a, b) => b.data.length - a.data.length)
    .map((m) => m.path);
}

/**
 * canvas にモデルを読み込み、ダンスをくり返し踊らせる。使い終わったら dispose を呼ぶ。
 * signal を中止すると、読み込みの途中でもやめて片付け、AbortError を投げる
 */
export async function createMmdStage(
  canvas: HTMLCanvasElement,
  {
    model,
    modelPath,
    motion,
    camera: cameraMotion,
    face: faceMotion,
    view: firstView,
    signal,
  }: {
    model: Blob; // モデルの zip
    modelPath: string; // listMmdModels が返したパス
    motion: Blob; // ダンスの .vmd
    camera: Blob | null; // ダンス用のカメラの .vmd
    face: Blob | null; // 表情の .vmd。ダンスに入っている表情の代わりに使う
    view: MmdView;
    signal: AbortSignal;
  },
): Promise<MmdStage> {
  const engine = new Engine(canvas, true, {
    alpha: true,
    premultipliedAlpha: false,
  });
  engine.maxFPS = MAX_FPS;
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio, 1.5));
  SdefInjector.OverrideEngineCreateEffect(engine);
  const scene = new Scene(engine);
  const cleanups: (() => void)[] = [
    () => engine.dispose(), // scene も一緒に片付く
  ];
  const dispose = () => {
    while (cleanups.length > 0) cleanups.pop()!();
  };

  try {
    scene.clearColor = new Color4(0, 0, 0, 0); // 背景は透明
    scene.ambientColor = new Color3(0.5, 0.5, 0.5);
    const camera = new FreeCamera("camera", Vector3.Zero(), scene);
    camera.fov = Math.PI / 6;
    const danceCamera = new MmdCamera("dance-camera", Vector3.Zero(), scene);
    camera.maxZ = danceCamera.maxZ = 5000;
    // 光は1つだけ、ほぼ正面から当てる。上から当てると、前髪や鼻の影で顔が暗く見える
    new DirectionalLight("light", new Vector3(0.2, -0.3, 1), scene);

    // モデル
    const entries = await readZip(model);
    signal.throwIfAborted();
    const pmx = entries.find((entry) => entry.path === modelPath);
    if (pmx === undefined) throw new Error("zip の中にモデルがありません");
    const folder = modelPath.slice(0, modelPath.lastIndexOf("/") + 1);
    const images = entries
      .filter(
        ({ path }) =>
          path.startsWith(folder) && extensionOf(path) in IMAGE_TYPES,
      )
      .map(({ path, data }) => ({
        relativePath: path.slice(folder.length),
        mimeType: IMAGE_TYPES[extensionOf(path)],
        data: data.slice().buffer,
      }));
    const container = await LoadAssetContainerAsync(
      new File([pmx.data], "model.pmx"),
      scene,
      {
        rootUrl: "",
        pluginOptions: {
          mmdmodel: {
            boundingBoxMargin: 0,
            materialBuilder: new MmdStandardMaterialBuilder(),
            referenceFiles: images,
          },
        },
      },
    );
    signal.throwIfAborted();
    container.addAllToScene();
    const mesh = container.meshes[0] as MmdMesh;
    for (const part of mesh.metadata.meshes)
      part.alwaysSelectAsActiveMesh = true;
    const top = mesh.getHierarchyBoundingVectors().max.y; // 帽子なども入る高さ

    // 髪と服の揺れ
    const wasm = await GetMmdWasmInstance(new MmdWasmInstanceTypeSPR());
    signal.throwIfAborted();
    const physics = new MultiPhysicsRuntime(wasm);
    cleanups.push(() => {
      // babylon-mmd 1.3.0 の dispose は、片付けたあとのメモリーを見て待ち続け、画面が固まることがある。
      // ここで使う wasm は1つのスレッドだけで動き、待つ相手がいないので、待たないようにする
      physics.lock.wait = () => {};
      physics.dispose();
    });
    physics.setGravity(new Vector3(0, -98, 0));
    physics.register(scene);

    const runtime = new MmdRuntime(scene, new MmdBulletPhysics(physics));
    cleanups.push(() => runtime.dispose(scene));
    const mmd = runtime.createMmdModel(mesh, {
      materialProxyConstructor: MmdStandardMaterialProxy,
    });
    cleanups.push(() => runtime.destroyMmdModel(mmd));

    // ダンスとカメラ
    const loader = new VmdLoader(scene);
    const dance = await loader.loadAsync(
      "dance",
      new File([motion], "dance.vmd"),
    );
    signal.throwIfAborted();
    const end = dance.endFrame;
    if (
      end < 1 ||
      dance.boneTracks.length + dance.movableBoneTracks.length === 0
    ) {
      throw new Error("体の動きが入った .vmd ではありません");
    }
    const danceRun = mmd.runtimeAnimations.get(
      mmd.createRuntimeAnimation(dance),
    )!;
    danceRun.induceMaterialRecompile(true, runtime);
    let cameraRun: { animate: (frame: number) => void } | null = null;
    if (cameraMotion !== null) {
      const data = new File([cameraMotion], "camera.vmd");
      const moves = await loader.loadAsync("camera", data);
      signal.throwIfAborted();
      if (Math.abs(moves.endFrame - end) < SAME_SONG_TOLERANCE) {
        const handle = danceCamera.createRuntimeAnimation(moves);
        cameraRun = danceCamera.runtimeAnimations.get(handle)!;
      }
    }

    let face: {
      run: { animate: (frame: number) => void };
      end: number;
    } | null = null;
    if (faceMotion !== null) {
      const data = new File([faceMotion], "face.vmd");
      const moves = await loader.loadAsync("face", data);
      signal.throwIfAborted();
      if (moves.morphTracks.length > 0) {
        const handle = mmd.createRuntimeAnimation(moves);
        const run = mmd.runtimeAnimations.get(handle)!;
        run.induceMaterialRecompile(true, runtime);
        // 別の曲の表情なら、ダンスとは別に、表情だけでくり返す
        const sameSong = Math.abs(moves.endFrame - end) < SAME_SONG_TOLERANCE;
        face = { run, end: sameSong ? end : moves.endFrame };
      }
    }

    // 骨の姿勢。毎回、初めの姿勢に戻してから、ダンスの姿勢を重ねる
    const bones = mmd.runtimeBones.map(({ name, linkedBone }) => ({
      name,
      bone: linkedBone,
      rest: linkedBone.getRestMatrix().getTranslation(),
      lastRotation: Quaternion.Identity(),
      lastPosition: linkedBone.getRestMatrix().getTranslation(),
    }));
    const root = bones.find(({ name }) => name === "全ての親");
    const identity = Quaternion.Identity();
    const rotation = new Quaternion();
    const position = new Vector3();
    let view = firstView;
    let frame = 0;
    let faceFrame = 0;
    let blend = 1; // 前の姿勢から、今の姿勢へ移った割合

    function pose() {
      const seconds = Math.min(engine.getDeltaTime() / 1000, 0.1);
      const offset = root && !usesDanceCamera() ? view.place * reach() : 0;
      frame += seconds * 30; // MMD は毎秒30コマ
      faceFrame += seconds * 30;
      blend = Math.min(1, blend + seconds / BLEND_SECONDS);
      if (frame >= end) {
        for (const b of bones) {
          b.lastRotation.copyFrom(b.bone.rotationQuaternion);
          b.lastPosition.copyFrom(b.bone.position);
        }
        if (root) root.lastPosition.x -= offset;
        frame = 0;
        if (face?.end === end) faceFrame = 0;
        blend = 0;
        mmd.ikSolverStates.fill(1);
        mmd.rigidBodyStates.fill(1);
      }
      for (const b of bones) {
        b.bone.rotationQuaternion = identity;
        b.bone.position = b.rest;
      }
      mmd.morph.resetMorphWeights();
      danceRun.animate(frame);
      face?.run.animate(faceFrame % face.end);
      for (const name of MOODS[view.mood]?.filter(hasMorph) ?? []) {
        mmd.morph.setMorphWeight(name, 1);
      }
      if (view.mood === "笑顔" && hasMorph("笑い")) {
        mmd.morph.setMorphWeight("まばたき", 0); // 閉じた目を、もう一度閉じると形が崩れる
      }
      if (blend < 1) {
        const k = blend * blend * (3 - 2 * blend);
        for (const b of bones) {
          const { bone } = b;
          Quaternion.SlerpToRef(
            b.lastRotation,
            bone.rotationQuaternion,
            k,
            rotation,
          );
          bone.rotationQuaternion = rotation;
          Vector3.LerpToRef(b.lastPosition, bone.position, k, position);
          bone.position = position;
        }
      }
      if (root && offset !== 0) {
        position.copyFrom(root.bone.position);
        position.x += offset;
        root.bone.position = position;
      }
      if (usesDanceCamera()) cameraRun!.animate(frame);
    }
    const hasMorph = (name: string) =>
      mmd.morph.getMorphIndices(name) !== undefined;
    const usesDanceCamera = () => view.useCamera && cameraRun !== null;

    // 画面の中央から端までの、モデルが動ける距離
    const reach = () => {
      const half = Math.tan(camera.fov / 2) * Math.abs(camera.position.z);
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      return Math.max(0, half * aspect - top * 0.28);
    };
    function aim() {
      const visible = (top * 1.1) / view.zoom; // 画面に入る高さ
      // 大きくしたときは、顔が入るように上へ寄せる
      const y = view.zoom <= 1 ? top * 0.5 : top * 1.03 - visible / 2;
      camera.position.set(0, y, -visible / 2 / Math.tan(camera.fov / 2));
      scene.activeCamera = usesDanceCamera() ? danceCamera : camera;
    }

    scene.onBeforeAnimationsObservable.add(pose); // runtime より先に姿勢を決める
    runtime.register(scene);
    aim();
    await scene.whenReadyAsync();
    signal.throwIfAborted();

    const observer = new ResizeObserver(() => engine.resize());
    observer.observe(canvas);
    cleanups.push(() => observer.disconnect());

    const render = () => scene.render();
    let running = false;
    return {
      cameraReady: cameraRun !== null,
      moods: Object.keys(MOODS).filter((m) => MOODS[m].some(hasMorph)),
      setView(next) {
        view = next;
        aim();
      },
      setPaused(paused) {
        if (running === !paused) return;
        running = !paused;
        if (paused) engine.stopRenderLoop(render);
        else engine.runRenderLoop(render);
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
