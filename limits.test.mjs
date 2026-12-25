import test from "node:test";
import assert from "node:assert/strict";
import { checkSize, latestQueue, preflight } from "./limits.mjs";

test("file thresholds apply before allocating a buffer", () => {
  const m = 1024 ** 2;
  assert.equal(checkSize(128*m), false);
  assert.equal(checkSize(128*m+1), true);
  assert.equal(checkSize(512*m), true);
  assert.throws(() => checkSize(512*m+1));
  assert.equal(checkSize(64*m, true), false);
  assert.throws(() => checkSize(64*m+1, true));
});

function sample(extension, width = 512, height = 512) {
  const json = JSON.stringify({
    extensions: { [extension]: {} }, images: [{ bufferView: 0 }],
    bufferViews: [{ buffer: 0, byteLength: 24 }],
  });
  const len = Math.ceil(json.length / 4) * 4;
  const data = new ArrayBuffer(20 + len + 8 + 24);
  const b = new DataView(data);
  [0x46546c67, 2, data.byteLength, len, 0x4e4f534a].forEach((v,i) => b.setUint32(i*4,v,true));
  new Uint8Array(data, 20, len).set(new TextEncoder().encode(json.padEnd(len)));
  b.setUint32(20+len,24,true);
  b.setUint32(24+len,0x004e4942,true);
  [0x89504e47,0x0d0a1a0a,13,0x49484452,width,height].forEach((v,i) => b.setUint32(28+len+4*i,v));
  return data;
}
test("embedded image budget, GLB length and extension", () => {
  assert.equal(preflight(sample("VRM")), false);
  assert.equal(preflight(sample("VRMC_vrm_animation"),true), false);
  assert.equal(preflight(sample("VRMC_vrm",16384,8193)), true);
  assert.throws(() => preflight(sample("VRMC_vrm",16385)));
  assert.throws(() => preflight(sample("VRM").slice(0,-1)));
  assert.throws(() => preflight(sample("VRM"), true));
});
test("only the latest pending request runs after an active load", async () => {
  const queue = latestQueue(), calls = [];
  const running = queue(async () => { calls.push(1); await Promise.resolve(); });
  queue(() => calls.push(2));
  queue(() => calls.push(3));
  await running;
  assert.deepEqual(calls, [1,3]);
});
