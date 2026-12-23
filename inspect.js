import { SkeletonHelper, Color, MeshBasicMaterial, Points, PointsMaterial } from "three";

const $ = id => document.getElementById(id);
const create = tag => document.createElement(tag);
const pageSize = 24;
function toggle(el, enabled) {
  el.classList.toggle("on",enabled);
  el.setAttribute("aria-pressed", String(enabled));
}

export function createInspector(model, scene, meshes, invalidate) {
  const groups = new Map(), entries = {mat:[],expression:[],morph:[]};
  const overrides = {expression:new Map(),morph:new Map()};
  const em = model.expressionManager;
  let bones, wire, page = 0, changedOnly = false, solo = null;
  let kind = "mat", built = false;
  const filtered = new Set();
  const hints = {
    mat:"「単独」で選んだ素材だけを表示します。",
    expression:"表情を重ねて確認できます。二値の表情はオン・オフで切り替わります。",
    morph:"チェックを外すと自動の動きに戻ります。",
  };

  function build() {
    const morphs = new Map();
    for (const {mesh, id, name, meshId, meshName} of meshes) {
      if (!groups.has(id)) groups.set(id,{name, items:[]});
      groups.get(id).items.push({mesh,visible:mesh.visible});
      if (!mesh.morphTargetInfluences) continue;
      const names = [];
      for (const [n,index] of Object.entries(mesh.morphTargetDictionary ?? {})) names[index]=n;
      for (let index=0;index<mesh.morphTargetInfluences.length;index++) {
        const key = meshId + ":" + index;
        if (!morphs.has(key)) morphs.set(key,{
          name:names[index] ?? "Target "+index, part:meshName, bindings:[],
        });
        morphs.get(key).bindings.push({mesh,index,prev:0});
      }
    }
    entries.mat=[...groups.values()];
    entries.expression=(em?.expressions ?? []).map(expression=>({
      name:expression.expressionName, expression,
    }));
    entries.morph=[...morphs.values()];
    for (const option of $("inspectKind").options) {
      option.textContent=option.textContent.split("（")[0]+"（"+entries[option.value].length+"）";
    }
    built=true;
  }
  function visibility() {
    for (const group of entries.mat)
      for (const item of group.items)
        item.mesh.visible=item.visible && (solo ? solo===group : !filtered.has(group));
    invalidate();
  }
  function changed(entry) {
    return kind==="mat" ? filtered.has(entry) || solo===entry : overrides[kind].has(entry);
  }
  function row(entry) {
    const div=create("div"), label=create("label"), input=create("input"), name=create("span");
    input.type="checkbox";
    name.textContent=entry.name;
    label.append(input,name);
    div.append(label);
    if (kind==="mat") {
      const button=create("button");
      button.textContent=solo===entry?"戻す":"単独";
      toggle(button,solo===entry);
      input.checked=solo ? entry===solo : !filtered.has(entry);
      input.onchange=()=>{
        solo=null;
        if (input.checked) filtered.delete(entry); else filtered.add(entry);
        visibility();
        list();
      };
      button.onclick=()=>{
        solo=solo===entry?null:entry;
        visibility();
        list();
      };
      div.style.display="flex";
      div.style.gap="5px";
      label.style.flex="1";
      label.style.minWidth="0";
      div.append(button);
    } else {
      const map=overrides[kind], value=create("output"), slider=create("input");
      input.checked=map.has(entry);
      slider.type="range";
      slider.max=100;
      slider.step=entry.expression?.isBinary?100:1;
      slider.value=Math.round(100*(map.get(entry) ?? 0));
      slider.setAttribute("aria-label",entry.name);
      const update=()=>{
        value.textContent=input.checked?slider.value+"%":"自動";
        name.classList.toggle("active",input.checked);
        if (input.checked) map.set(entry,Number(slider.value)/100);
        else map.delete(entry);
        invalidate();
      };
      input.onchange=()=>{
        if (input.checked) slider.value=100;
        else slider.value=0;
        update();
        if (changedOnly) list();
      };
      slider.oninput=()=>{ input.checked=true;update(); };
      value.textContent=input.checked?slider.value+"%":"自動";
      label.append(value);
      if(entry.part) {
        const caption=create("small");
        caption.textContent=entry.part;
        caption.style.overflowWrap="anywhere";
        div.append(caption);
      }
      div.append(slider);
    }
    name.classList.toggle("active",changed(entry));
    return div;
  }
  function list() {
    const query=$("inspectSearch").value.trim().toLowerCase();
    const matches=entries[kind].filter(e=>(!changedOnly||changed(e)) &&
      (e.name+" "+(e.part??"")).toLowerCase().includes(query));
    page=Math.min(page,Math.max(0,Math.ceil(matches.length/pageSize)-1));
    const start=page*pageSize, end=Math.min(start+pageSize,matches.length);
    $("inspectHint").textContent=hints[kind];
    $("inspectAll").textContent=kind==="mat"?"全表示":"指定を解除";
    toggle($("inspectActive"),changedOnly);
    $("inspectPrev").disabled=page===0;
    $("inspectNext").disabled=end>=matches.length;
    $("inspectCount").textContent=matches.length?(start+1)+"–"+end+" / "+matches.length:"0 件";
    $("inspectList").replaceChildren(...matches.slice(start,end).map(row));
  }
  function clearVisibility() {
    filtered.clear();
    solo=null;
    visibility();
  }
  function releaseBones() {
    scene.remove(bones);
    bones.children[0].material.dispose();
    bones.dispose();
    bones=null;
  }
  function clearHelpers() {
    if (bones) releaseBones();
    wire?.dispose();
    wire=null;
    toggle($("bones"),false);
    toggle($("wire"),false);
  }
  function reset() {
    clearHelpers();
    clearVisibility();
    overrides.expression.clear();
    overrides.morph.clear();
    changedOnly=false;
    page=0;
    $("inspectSearch").value="";
    if (built) list();
  }
  function open() {
    if(built) return;
    build();
    $("inspectKind").value=kind;
    $("inspectSearch").value="";
    $("bones").onclick=()=>{
      if (bones) releaseBones();
      else {
        bones=new SkeletonHelper(model.scene);
        bones.setColors(new Color(0xff435d),new Color(0xffb026));
        bones.frustumCulled=false;
        bones.renderOrder=100000;
        const joints=new Points(bones.geometry,new PointsMaterial({
          color:0xe02b53,size:3.2,sizeAttenuation:false,toneMapped:false,
          depthTest:false,depthWrite:false,transparent:true,
        }));
        joints.renderOrder=bones.renderOrder+1;
        joints.frustumCulled=false;
        bones.add(joints);
        scene.add(bones);
      }
      toggle($("bones"),!!bones);
      invalidate();
    };
    $("wire").onclick=()=>{
      if (wire) {wire.dispose();wire=null;}
      else wire=new MeshBasicMaterial({wireframe:true,color:0x6952c9,toneMapped:false});
      toggle($("wire"),!!wire);
      invalidate();
    };
    $("inspectKind").onchange=()=>{
      kind=$("inspectKind").value;
      changedOnly=false;
      $("inspectSearch").value="";
      page=0;
      list();
    };
    $("inspectSearch").oninput=()=>{page=0;list();};
    $("inspectActive").onclick=()=>{changedOnly=!changedOnly;page=0;list();};
    $("inspectPrev").onclick=()=>{page--;list();};
    $("inspectNext").onclick=()=>{page++;list();};
    $("inspectAll").onclick=()=>{
      if (kind==="mat") clearVisibility();
      else overrides[kind].clear();
      changedOnly=false;
      list();
      invalidate();
    };
    $("clearInspect").onclick=reset;
    list();
  }

  // Do not let manual inspection change the animation mixer's cached values.
  function draw(render) {
    if (!wire && !overrides.expression.size && !overrides.morph.size) return render();
    try {
      for (const [entry,weight] of overrides.expression) {
        entry.previous=entry.expression.weight;
        entry.expression.weight=weight;
      }
      if (overrides.expression.size) em.update();
      for (const [entry,weight] of overrides.morph)
        for (const b of entry.bindings) {
          b.prev=b.mesh.morphTargetInfluences[b.index];
          b.mesh.morphTargetInfluences[b.index]=weight;
        }
      render();
    } finally {
      for (const entry of overrides.morph.keys())
        for (const b of entry.bindings) b.mesh.morphTargetInfluences[b.index]=b.prev;
      for (const entry of overrides.expression.keys()) entry.expression.weight=entry.previous;
      if (overrides.expression.size) em.update();
    }
  }
  function dispose() {
    clearHelpers();
    if (!built) return;
    $("inspectList").replaceChildren();
    for (const el of $("inspectPane").querySelectorAll("select,input,button"))
      el.onchange=el.oninput=el.onclick=null;
  }
  return {open,reset,dispose,draw,get wire(){return wire;}};
}
