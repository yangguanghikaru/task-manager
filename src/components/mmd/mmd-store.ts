// MMD の設定とファイルを、この端末のブラウザー（IndexedDB）にだけ保存する。サーバーには送らない

export type MmdSettings = {
  enabled: boolean; // 今日の画面に出す
  modelPath: string; // zip の中の、表示するモデル（.pmx）のパス
  modelPaths: string[]; // zip の中の .pmx の一覧
  zoom: number;
  place: number;
  opacity: number;
  useCamera: boolean;
  mood: string; // ダンスに重ねる表情。空なら重ねない
  credit: string; // モデルとダンスの作者の表記。画面の隅に出す
};

export type MmdData = {
  settings: MmdSettings;
  model: File | null; // モデルの zip
  motion: File | null; // ダンスの .vmd
  camera: File | null; // ダンス用のカメラの .vmd（なくてもよい）
  face: File | null; // 表情の .vmd（なくてもよい）
};

export const EMPTY_MMD_DATA: MmdData = {
  settings: {
    enabled: false,
    modelPath: "",
    modelPaths: [],
    zoom: 1,
    place: 0.8,
    opacity: 0.7,
    useCamera: false,
    mood: "",
    credit: "",
  },
  model: null,
  motion: null,
  camera: null,
  face: null,
};

const DB_NAME = "mmd";
const STORE_NAME = "data";

// IndexedDB を開き、1回のまとまり（トランザクション）で run を実行して、閉じる
async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => () => T,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const getResult = run(transaction.objectStore(STORE_NAME));
      transaction.oncomplete = () => resolve(getResult());
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** 保存したものを読む。保存していない項目は初期値になる */
export function loadMmdData(): Promise<MmdData> {
  return withStore("readonly", (store) => {
    const settings = store.get("settings");
    const model = store.get("model");
    const motion = store.get("motion");
    const camera = store.get("camera");
    const face = store.get("face");
    return () => ({
      settings: { ...EMPTY_MMD_DATA.settings, ...settings.result },
      model: model.result ?? null,
      motion: motion.result ?? null,
      camera: camera.result ?? null,
      face: face.result ?? null,
    });
  });
}

/** 渡した項目だけを保存する。容量が足りないときなどは例外を投げ、何も変えない */
export function saveMmdData(changes: Partial<MmdData>): Promise<void> {
  return withStore("readwrite", (store) => {
    for (const [key, value] of Object.entries(changes)) store.put(value, key);
    return () => undefined;
  });
}

/** 保存したファイルと設定を、すべて消す */
export function clearMmdData(): Promise<void> {
  return withStore("readwrite", (store) => {
    store.clear();
    return () => undefined;
  });
}
