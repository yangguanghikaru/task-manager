"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import MmdCanvas, { type MmdStatus } from "@/components/mmd/MmdCanvas";
import {
  clearMmdData,
  EMPTY_MMD_DATA,
  loadMmdData,
  saveMmdData,
  type MmdData,
  type MmdSettings,
} from "@/components/mmd/mmd-store";

const SAVE_ERROR =
  "この端末に保存できませんでした（空き容量と、プライベートブラウズでないことを確かめてください）";

/**
 * 設定の「MMD」タブ（docs/screens.md の S6）。今日の画面で踊らせるモデルとダンスを選ぶ。
 * ファイルも設定もこの端末のブラウザーにだけ保存し、変えたらすぐ保存する
 */
export default function MmdTab() {
  const [data, setData] = useState<MmdData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<MmdStatus>({ kind: "loading" });

  useEffect(() => {
    let ignore = false;
    loadMmdData().then(
      (loaded) => {
        if (!ignore) setData(loaded);
      },
      () => {
        if (!ignore) {
          setError("この端末に保存したデータを読み込めませんでした");
        }
      },
    );
    // 隠れるときにデータを消しておく（理由は MmdDancer と同じ）
    return () => {
      ignore = true;
      setData(null);
    };
  }, []);

  if (data === null) {
    return error ? <p className="text-danger">{error}</p> : <p>読み込み中…</p>;
  }
  const { settings, model, motion, camera, face } = data;

  // 画面を先に変え、そのあと保存する
  async function update(changes: Partial<MmdData>) {
    setData((current) => current && { ...current, ...changes });
    setError(null);
    try {
      await saveMmdData(changes);
    } catch {
      setError(SAVE_ERROR);
    }
  }
  const updateSettings = (changes: Partial<MmdSettings>) =>
    update({ settings: { ...settings, ...changes } });

  async function selectModel(file: File) {
    setError(null);
    try {
      const { listMmdModels } = await import("@/components/mmd/mmd-stage");
      const modelPaths = await listMmdModels(file);
      if (modelPaths.length > 0) {
        await update({
          model: file,
          settings: { ...settings, modelPaths, modelPath: modelPaths[0] },
        });
        return;
      }
    } catch {
      // zip として読めない。下の文を出す
    }
    setError("モデル（.pmx）が入った zip を選んでください");
  }

  async function clear() {
    if (!confirm("この端末に保存した MMD のファイルと設定を消しますか？")) {
      return;
    }
    try {
      await clearMmdData();
      setData(EMPTY_MMD_DATA);
      setError(null);
    } catch {
      setError("消せませんでした");
    }
  }

  return (
    <div className="max-w-xl space-y-4 text-sm">
      <p>
        {
          "今日の画面の背景で、選んだモデルをずっと踊らせます。ファイルはこの端末のブラウザーにだけ保存し、サーバーには送りません。"
        }
      </p>
      {error && <p className="text-danger">{error}</p>}

      <FileField
        label="モデル（.zip）"
        accept=".zip"
        file={model}
        onSelect={selectModel}
      />
      {settings.modelPaths.length > 1 && (
        <label className="block">
          <span className="mb-1 block text-muted">表示するモデル</span>
          <select
            value={settings.modelPath}
            onChange={(e) => updateSettings({ modelPath: e.target.value })}
            className="w-full border bg-field px-2 py-1"
          >
            {settings.modelPaths.map((path) => (
              <option key={path} value={path}>
                {path.slice(path.lastIndexOf("/") + 1)}
              </option>
            ))}
          </select>
        </label>
      )}
      <FileField
        label="ダンス（.vmd）"
        accept=".vmd"
        file={motion}
        onSelect={(file) => update({ motion: file })}
      />
      <FileField
        label="ダンス用のカメラ（.vmd。なくてもよい）"
        accept=".vmd"
        file={camera}
        onSelect={(file) => update({ camera: file })}
      />
      <FileField
        label="表情（.vmd。なくてもよい）"
        accept=".vmd"
        file={face}
        onSelect={(file) => update({ face: file })}
      />

      {model && motion && (
        <>
          <MmdCanvas data={data} paused={false} onStatus={setStatus} />
          <p className={status.kind === "error" ? "text-danger" : "text-muted"}>
            {STATUS_TEXT[status.kind]}
          </p>
          <Checkbox
            label="今日の画面に表示する（この端末だけ）"
            checked={settings.enabled}
            onChange={(enabled) => updateSettings({ enabled })}
          />
          {camera && (
            <Checkbox
              label="ダンス用のカメラを使う"
              checked={settings.useCamera}
              onChange={(useCamera) => updateSettings({ useCamera })}
            />
          )}
          {camera && status.kind === "ready" && !status.cameraReady && (
            <p className="text-danger">
              カメラの長さがダンスと合わないので、使えません
            </p>
          )}
          {status.kind === "ready" && status.moods.length > 0 && (
            <label className="block">
              <span className="mb-1 block text-muted">表情</span>
              <select
                value={settings.mood}
                onChange={(e) => updateSettings({ mood: e.target.value })}
                className="w-full border bg-field px-2 py-1"
              >
                <option value="">動きのファイルのまま</option>
                {status.moods.map((mood) => (
                  <option key={mood} value={mood}>
                    {mood}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Slider
            label="大きさ"
            min={0.5}
            max={3}
            value={settings.zoom}
            onChange={(zoom) => updateSettings({ zoom })}
          />
          <Slider
            label="左右の位置"
            min={-1}
            max={1}
            value={settings.place}
            onChange={(place) => updateSettings({ place })}
          />
          <Slider
            label="濃さ"
            min={0.1}
            max={1}
            value={settings.opacity}
            onChange={(opacity) => updateSettings({ opacity })}
          />
          <label className="block">
            <span className="mb-1 block text-muted">
              作者の表記（今日の画面の右下に出す）
            </span>
            <input
              type="text"
              value={settings.credit}
              onChange={(e) => updateSettings({ credit: e.target.value })}
              className="w-full border bg-field px-2 py-1"
            />
          </label>
        </>
      )}

      {(model || motion || camera || face) && (
        <button
          type="button"
          onClick={clear}
          className="border px-3 py-1 text-danger"
        >
          この端末から消す
        </button>
      )}
    </div>
  );
}

const STATUS_TEXT = {
  loading: "モデルを読み込み中…",
  ready: "この画面の背景でも踊っています。見ながら調整できます。",
  error:
    "表示できませんでした。体の動きが入ったダンスのファイルかを確かめてください",
} as const;

function FileField({
  label,
  accept,
  file,
  onSelect,
}: {
  label: string;
  accept: string;
  file: File | null;
  onSelect: (file: File) => void;
}) {
  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (selected) onSelect(selected);
    e.target.value = ""; // 同じファイルを選び直せるようにする
  }
  return (
    <div>
      <label className="block">
        <span className="mb-1 block text-muted">{label}</span>
        <input type="file" accept={accept} onChange={handleChange} />
      </label>
      {file && <p className="mt-1 break-all">保存済み：{file.name}</p>}
    </div>
  );
}

function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function Slider({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid grid-cols-[6rem_1fr] items-center gap-3">
      <span className="text-muted">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={0.05}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-accent"
      />
    </label>
  );
}
