// https://help.cluster.mu/hc/ja/articles/360029465811 (2026-12-23)
// Read dimensions without decoding a second copy of the textures.
export function dimensions(bytes) {
  if (bytes.byteLength >= 24 && bytes.getUint32(0) === 0x89504e47 &&
      bytes.getUint32(4) === 0x0d0a1a0a && bytes.getUint32(12) === 0x49484452)
    return [bytes.getUint32(16), bytes.getUint32(20)];
  if (bytes.byteLength < 4 || bytes.getUint16(0) !== 0xffd8) return;
  let pos = 2;
  while (pos + 4 <= bytes.byteLength && bytes.getUint8(pos++) === 255) {
    const marker = bytes.getUint8(pos++);
    if (marker === 255) { pos--; continue; }
    if (marker === 0xda || marker === 0xd9) return;
    const size = bytes.getUint16(pos);
    if (size < 2 || pos + size > bytes.byteLength) return;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4,0xc8,0xcc].includes(marker) && size >= 8)
      return [bytes.getUint16(pos + 5), bytes.getUint16(pos + 3)];
    pos += size;
  }
}

function textureStats(j, body, materials) {
  const ids = new Set();
  // Standard glTF, VRMC_materials_mtoon and legacy VRM texture slots.
  for (const id of materials) {
    const m = j.materials?.[id];
    for (const group of [m, m?.pbrMetallicRoughness, ...Object.values(m?.extensions ?? {})])
      for (const [key, value] of Object.entries(group ?? {}))
        if (key.endsWith("Texture") && value?.index != null) ids.add(value.index);
    const slots = j.extensions?.VRM?.materialProperties?.[id]?.textureProperties;
    for (const index of Object.values(slots ?? {})) if (index >= 0) ids.add(index);
  }
  let pixels = 0, edge = 0, unknown = false;
  for (const source of new Set([...ids].map(i => j.textures?.[i]?.source))) {
    const image = j.images?.[source];
    const view = j.bufferViews?.[image?.bufferView];
    const offset = view?.byteOffset ?? 0;
    const dims = body && view?.buffer === 0 && offset >= 0 &&
      offset + view.byteLength <= body.byteLength &&
      dimensions(new DataView(body, offset, view.byteLength));
    if (!dims || !dims[0] || !dims[1]) { unknown = true; continue; }
    pixels += dims[0] * dims[1];
    edge = Math.max(edge, ...dims);
  }
  return { pixels: unknown ? null : pixels, edge };
}

export function estimate(parser, triangles, materials, bytes) {
  const j = parser.json, ext = j.extensions, legacy = !!ext.VRM && !ext.VRMC_vrm;
  const {pixels, edge} = textureStats(j, parser.extensions?.KHR_binary_glTF?.body, materials);
  const warnings = [];
  function limit(label, value, max) {
    if (value > max) warnings.push(label + " " + value.toLocaleString("ja-JP") +
      "（上限 " + max.toLocaleString("ja-JP") + "）");
  }
  if (bytes > 100000000) warnings.push("ファイル容量を確認してください（上限100 MB）");
  const bones = legacy ? new Set(ext.VRM.humanoid.humanBones.map(b => b.bone))
    : new Set(Object.keys(ext.VRMC_vrm.humanoid.humanBones));
  const required = ["hips", "spine", "head", ...(legacy ? ["chest", "neck"] : [])];
  for (const side of ["left", "right"])
    for (const part of ["UpperArm","LowerArm","Hand","UpperLeg","LowerLeg","Foot"])
      required.push(side + part);
  const missing = required.filter(b => !bones.has(b));
  if (missing.length) warnings.push("必須ボーン不足 " + missing.join(", "));
  if (!legacy) {
    const spring = ext.VRMC_springBone;
    limit("三角形", triangles, 72000);
    limit("マテリアル", materials.size, 25);
    limit("サブメッシュ", j.meshes.reduce((n,m) => n + m.primitives.length, 0), 25);
    limit("ノード", j.nodes.length, 1000);
    limit("揺れものの関節", new Set((spring?.springs ?? []).flatMap(s => s.joints.map(a => a.node))).size, 200);
    limit("コライダー", spring?.colliders?.length ?? 0, 500);
    limit("コンストレイント", j.nodes.filter(n => n.extensions?.VRMC_node_constraint).length, 50);
    limit("画像の長辺", edge, 8192);
  }
  const rows = ["最高","高","中","低"].map((name,i) => {
    const mesh = legacy ? [80000,64000,32000,32000][i] : 72000;
    const texture = [12,4,4,2][i] * 1e6;
    return { name, mesh, texture, shape: triangles <= mesh ? "維持" : legacy ? "削減" : "超過",
      image: pixels == null ? "不明" : pixels <= texture ? "範囲内" : "縮小" };
  });
  return {legacy, pixels, rows, warnings, merge: legacy && materials.size > 100};
}

export function showCluster(panel, parser, triangles, materials, bytes) {
  panel.hidden = false;
  const el = id => panel.querySelector("#" + id);
  const summary = el("clusterSummary");
  const table = el("clusterRows");
  table.closest("table").hidden = true;
  table.replaceChildren();
  el("clusterNotes").textContent = "";
  summary.className = "";
  try {
    const {legacy, pixels, rows, warnings, merge} = estimate(parser, triangles, materials, bytes);
    table.closest("table").hidden = false;
    const intact = rows.filter(r => r.shape === "維持").at(-1)?.name;
    summary.textContent = warnings.length ? "アップロード条件を要確認" :
      intact === "低" ? "低でも形状を維持できそうです" :
      intact === "最高" ? "最高なら形状を維持できそうです" :
      intact ? "高以上なら形状を維持できそうです" : "最高でも形状が削減されそうです";
    if (warnings.length || !intact) summary.className = "caution";
    for (const r of rows) {
      const row = table.insertRow();
      row.title = r.mesh.toLocaleString("ja-JP") + " △ ／ " + r.texture / 1e6 + " Mpx";
      for (const text of [r.name, r.shape, r.image]) {
        const cell = row.insertCell();
        cell.textContent = text;
        if (["削減","縮小","超過","不明"].includes(text)) cell.className = "caution";
      }
    }
    el("clusterNotes").textContent = [
      ...warnings,
      pixels == null ? "一部の画像サイズを取得できません。" :
        "使用画像の合計 約 " + (pixels / 1e6).toLocaleString("ja-JP",{maximumFractionDigits:3}) + " Mpx",
      legacy ? "中・低では揺れものが停止。形状削減時は輪郭線も消えます。" :
        "画質による形状削減はありません。",
      merge && "マテリアルが100を超え、統合の可能性があります。",
    ].filter(Boolean).join("\n");
  } catch {
    summary.textContent = "このモデルは判定できません";
  }
}
