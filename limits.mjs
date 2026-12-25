import { dimensions } from "./cluster.mjs";

const MiB = 1024 ** 2;
export function checkSize(bytes, motion = false) {
  const limit = motion ? 64 : 512;
  if (!Number.isSafeInteger(bytes) || bytes < 20)
    throw Error("ファイルの長さが正しくありません。");
  if (bytes > limit * MiB)
    throw Error(`読み込み上限（${limit} MiB）を超えています。`);
  return bytes > 128 * MiB;
}

// Inspect embedded PNG/JPEG headers before the loader allocates decoded images.
export function preflight(data, motion = false) {
  checkSize(data.byteLength, motion);
  const b = new DataView(data);
  const u32 = i => b.getUint32(i, true);
  const len = u32(12), bin = 20 + len;
  const invalid = () => { throw Error("VRM / VRMA のデータが不完全です。"); };
  if (u32(0) !== 0x46546c67 || u32(4) !== 2 || u32(8) !== b.byteLength ||
      u32(16) !== 0x4e4f534a || !len || len % 4 || bin > b.byteLength) invalid();
  if (len > 32 * MiB) throw Error("モデル情報が上限（32 MiB）を超えています。");
  let json;
  try {
    json = JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(new Uint8Array(data, 20, len)));
  } catch { invalid(); }
  if (!(motion ? json?.extensions?.VRMC_vrm_animation :
      json?.extensions?.VRM || json?.extensions?.VRMC_vrm)) invalid();
  if (bin === b.byteLength) return false;
  if (bin + 8 > b.byteLength || u32(bin+4) !== 0x004e4942 ||
      u32(bin) > b.byteLength - bin - 8) invalid();
  let pixels = 0;
  for (const img of json.images ?? []) {
    if (img.bufferView == null) continue;
    const view = json.bufferViews?.[img.bufferView];
    const offset = view?.byteOffset ?? 0, size = view?.byteLength;
    if (view?.buffer !== 0 || !Number.isSafeInteger(offset) || offset < 0 ||
        !Number.isSafeInteger(size) || size <= 0 || offset + size > u32(bin)) invalid();
    const d = dimensions(new DataView(data, bin + 8 + offset, size));
    if (!d) continue;
    const [w,h] = d;
    if (!w || !h) invalid();
    pixels += w * h;
    if (Math.max(w,h) > 16384 || pixels > 256 * MiB)
      throw Error("画像の解像度または合計画素数が読み込み上限を超えています。");
  }
  return pixels > 128 * MiB;
}

// One active parse, one replaceable pending task.
export function latestQueue() {
  let busy = false, pending;
  return async task => {
    pending = task;
    if (busy) return;
    busy = true;
    try {
      while (pending) {
        const next = pending;
        pending = null;
        await next();
      }
    } finally { busy = false; }
  };
}
