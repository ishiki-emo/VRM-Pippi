// VRChat Creation, Performance Ranks. Checked 2026-12-23.
// https://creators.vrchat.com/avatars/avatar-performance-ranking-system/
export const ranks = ["Excellent", "Good", "Medium", "Poor", "Very Poor"];
const rules = [
  ["triangles", "三角形", [32000,70000,70000,70000], [7500,10000,15000,20000]],
  ["slots", "素材スロット", [4,8,16,32], [1,1,2,4]],
  ["skinned", "スキン付き", [1,2,8,16], [1,1,2,2]],
  ["basic", "通常メッシュ", [4,8,16,24], [1,1,2,2]],
  ["bones", "ボーン", [75,150,256,400], [75,90,150,150]],
];

export function predict(stats, mobile) {
  const rows = rules.map(([key,label,pc,phone]) => {
    const limits = mobile ? phone : pc;
    const value = stats[key];
    if (!Number.isSafeInteger(value) || value < 0) throw Error("Invalid "+key);
    const rank = limits.filter(limit => value > limit).length;
    return {label,value,rank,limits};
  });
  const rank = Math.max(...rows.map(r=>r.rank));
  const limiting = rank ? rows.filter(r=>r.rank===rank) : [];
  return {rank,rows,limiting};
}

// Count mesh instances in the default scene, not the Three.js child meshes
// created when a glTF mesh contains several primitives.
export function meshStats(json,triangles,bones) {
  const stats = {triangles,bones,skinned:0,basic:0,slots:0};
  const pending = [...json.scenes[json.scene ?? 0].nodes];
  const seen = new Set();
  while (pending.length) {
    const id = pending.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    const node = json.nodes[id];
    for (const child of node.children ?? []) pending.push(child);
    if (node.mesh == null) continue;
    const mesh = json.meshes[node.mesh];
    if (node.extensions?.EXT_mesh_gpu_instancing ||
        mesh.primitives.some(p=>(p.mode ?? 4)<4)) throw Error("Unsupported mesh");
    stats.slots += mesh.primitives.length;
    if (node.skin != null || mesh.primitives.some(p=>p.targets?.length)) stats.skinned++;
    else stats.basic++;
  }
  if (!stats.slots || !triangles) throw Error("No triangles");
  return stats;
}

export function displayNotice(mobile) {
  if (mobile.rank < 3) return "";
  const reason = mobile.rows[0].rank === 4 ? "三角形数が20,000を超えています。" : "";
  return reason+"モバイルの初期設定では非表示になる見込みです。ランクだけではアップロード可否は決まりません。";
}

export function showRanks(panel,json,triangles,bones) {
  const rows = panel.querySelector("tbody");
  const hint = panel.querySelector("#rankHint");
  const details = panel.querySelector("details");
  const cards = panel.querySelector("#rankCards");
  const notice = panel.querySelector("#mobileDisplay");
  notice.textContent="";
  details.open = false;
  rows.replaceChildren();
  cards.replaceChildren();
  const fmt = n=>n.toLocaleString("ja-JP");
  try {
    const stats = meshStats(json,triangles,bones);
    const platforms = ["PC","モバイル / Quest"];
    const results = platforms.map((_,i)=>predict(stats,i===1));
    notice.textContent=displayNotice(results[1]);
    const updates=[];
    results.forEach(({rank,limiting},i)=>{
      const card=document.createElement("div");
      const title=document.createElement("span");
      const badge=document.createElement("strong");
      title.textContent=platforms[i];
      badge.textContent=ranks[rank];
      badge.dataset.rank=rank;
      card.append(title,badge);
      cards.append(card);
      if (rank) {
        const targets=limiting.map(row=>row.label+" "+fmt(row.limits[rank-1])+"以下");
        updates.push((i?"モバイル":"PC")+" で "+ranks[rank-1]+" を目指すなら\n"+targets.join("、"));
      }
    });
    results[0].rows.forEach(({label,value},i)=>{
      const tr=rows.insertRow();
      const metric=tr.insertCell();
      metric.textContent=label;
      const number=document.createElement("b");
      number.textContent=fmt(value);
      metric.append(number);
      for (const result of results) {
        const cell=tr.insertCell();
        const {rank}=result.rows[i];
        cell.textContent=ranks[rank];
        cell.dataset.rank=rank;
      }
    });
    hint.textContent=updates.join("\n\n");
    details.hidden=false;
  } catch {
    cards.textContent="このモデルは推定できません";
    details.hidden=true;
  }
}
