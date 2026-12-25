import { createFinish } from "./finish.js";
import { checkSize, preflight, latestQueue } from "./limits.mjs";
import { createInspector } from "./inspect.js";
import { showRanks } from "./vrchat.mjs";
import { showCluster } from "./cluster.mjs";

import { parseMotion, bindMotion } from "./vrma.mjs";
import { idolPose } from "./idol.js";
import { gaitRig } from "./gait.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
const $ = (x) => document.getElementById(x),
  post = (x) => window.chrome.webview.postMessage(x),
  stage = document.querySelector("main");
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(28, 1, 0.005, 200);
let renderer;
try {
  renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
} catch (e) {
  $("notice").textContent =
    "WebGL 2 を利用できません。GPU 設定をご確認ください。";

  throw e;
}
stage.prepend(renderer.domElement);
const ctl = new OrbitControls(cam, renderer.domElement),
  key = new T.DirectionalLight(),
  fill = new T.HemisphereLight(0xffffff, 0xeeeafa),
  rim = new T.DirectionalLight();
scene.add(key, fill, rim);
cam.position.z = 4;
let inspector, modelMeshes = [];
let head = new T.Vector3(),
  vrm,
  box,
  t = 0,
  paused = false,
  serial = 0,
  dirty = true,
  view = 0,
  preset = 0;
const body = new T.Vector3(), vertical = new T.Vector3(0, 1, 0);
const correction = new T.Vector3();
let lastYaw;
const pivot = () => view === 1 || view === 4 ? head : body;
ctl.addEventListener("change", () => {
  dirty = true;
  const yaw = ctl.getAzimuthalAngle();
  // Keep a pan in the same place on screen as the camera orbits the avatar.
  if (vrm && lastYaw != null && yaw !== lastYaw) {
    const axis = pivot();
    correction.copy(ctl.target).sub(axis).applyAxisAngle(vertical, yaw - lastYaw)
      .add(axis).sub(ctl.target);
    ctl.target.add(correction);
    cam.position.add(correction);
    cam.updateMatrixWorld();
  }
  lastYaw = yaw;
});
ctl.autoRotateSpeed = 2.5;
function group(id, fn) {
  Array.from($(id).children).forEach(
    (el, i) =>
      (el.onclick = () => {
        for (let b of $(id).children) b.classList.toggle("on", b === el);
        fn(i);
        dirty = true;
      }),
  );
}
function fit(i) {
  custom = false;
  view = i;
  if (!vrm) return;
  const size = box.getSize(new T.Vector3()),
    center = body.clone(),
    h = size.y;
  let span = Math.max(
    h * 1.22,
    (Math.min(size.x, h * 1.25) * 1.1) / cam.aspect,
  );
  if (i === 1) {
    center.copy(head);
    center.y += h * 0.049;
    span = h * 0.34 * Math.max(1, 1 / cam.aspect);
  }
  if (i === 4) {
    center.copy(head);
    center.y -= h * 0.088;
    span = h * 0.54 * Math.max(1, 1.2 / cam.aspect);
    if (motion() === 7) {
      center.y += h * 0.054;
      span *= 1.19;
    }
  }
  ctl.target.copy(center);
  cam.position.copy(center);
  cam.position[i === 3 ? "x" : "z"] +=
    ((i === 2 ? -1 : 1) * span) / (2 * Math.tan((cam.fov * Math.PI) / 360));
  lastYaw = undefined;
  ctl.update();
  lastYaw = ctl.getAzimuthalAngle();
  dirty = true;
}
function resize() {
  const w = Math.max(1, stage.clientWidth),
    h = Math.max(1, stage.clientHeight);
  const cap = [1800000, 4400000, 8400000][quality];
  const dpr = Math.min(
    devicePixelRatio * [1, 1.4, 2][quality],
    Math.sqrt(cap / (w * h)),
    renderer.capabilities.maxTextureSize / Math.max(w, h),
  );
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  if (!custom) fit(view);
  const gl = renderer.getContext(),
    samples = gl.getParameter(gl.SAMPLES);
  $("res").textContent =
    renderer.domElement.width +
    " × " +
    renderer.domElement.height +
    (samples > 1 ? "　MSAA ×" + samples : "");
  dirty = true;
}
window.onresize = resize;
group("view", fit);
group(
  "bg",
  (i) =>
    (stage.style.background = ["", "radial-gradient(#434659,#181926)", "#fff"][
      i
    ]),
);
function lighting() {
  let a = +$("angle").value,
    p = +$("power").value / 100;
  $("deg").textContent = a + "°";
  $("amount").textContent = Math.round(p * 100) + "%";
  key.position.set(
    Math.sin((a * Math.PI) / 180),
    0.65,
    Math.cos((a * Math.PI) / 180),
  );
  rim.position.set(0.6, 0.45, -1);
  key.color.set([0xfffaf6, 0xffb06c, 0xb6dcff][preset]);
  rim.color.set([0xffffff, 0xff7188, 0x817fff][preset]);
  key.intensity = 1.43 * p;
  fill.intensity = (preset ? 0.58 : 0.85) * p;
  rim.intensity = (preset ? 0.9 : 0.28) * p;
  dirty = true;
}
group("lights", (i) => {
  preset = i;
  lighting();
});
$("power").oninput = $("angle").oninput = lighting;
lighting();
$("spin").onclick = () => {
  ctl.autoRotate = !ctl.autoRotate;
  $("spin").classList.toggle("on", ctl.autoRotate);
};
const motion = () => Number($("motion").value);
let external, player, motionRequest = 0, lastBuiltIn = "0";
function updateTime() {
  $("seek").value = t;
  $("elapsed").textContent = t.toFixed(2) + " / " + player.duration.toFixed(2) + " 秒";
}
$("seek").oninput = () => {
  pause(true);
  t = +$("seek").value;
  dirty = true;
};
let style = 1;
group("style", (i) => (style = i));
function pause(v) {
  paused = v;
  $("pause").textContent = v ? "▶　再生" : "Ⅱ　一時停止";
}
$("pause").onclick = () => pause(!paused);
$("motion").onchange = () => {
  const playingFile = motion() === 8;
  const idol = motion() === 6 || motion() === 7;
  player?.stop();
  if (playingFile) player.start();
  else lastBuiltIn = $("motion").value;
  $("vrmaBar").hidden = !playingFile;
  $("face").disabled = playingFile;
  $("style").hidden = !idol;
  $("face").options[0].text = idol ? "自動（アイドル）" : "通常";
  $("motionMessage").textContent = "";
  if (view === 4) fit(view);
  pause(false);
  t = 0;
  if (![3, 4].includes(motion())) phase = 0;
  dirty = true;
};
$("face").onchange = () => (dirty = true);
let gait,
  phase = 0;
function advance(dt) {
  t += dt;
  if (motion() === 8) t = player.duration ? t % player.duration : 0;
  if (![3, 4].includes(motion())) return;
  phase = (phase + (dt * 30) / (motion() === 4 ? 20 : 32)) % 1;
}
$("step").onclick = () => {
  if (!vrm) return;
  pause(true);
  advance(1 / 30);
  pose(1 / 30);
  draw();
  dirty = false;
};
function waveRight(hum, dir, time) {
  // Author the three segments in shoulder space. The T-pose palm faces -Y.
  const swing = Math.sin(6 * time);
  const segment = (roll, lean, forward) =>
    new T.Quaternion().setFromEuler(
      new T.Euler(dir * roll, forward, dir * lean, "ZYX"),
    );
  const upper = segment(-1.22, 0.38 + 0.04 * swing, 0.24);
  const fore = segment(-1.48, -1.44 + 0.24 * swing, 0.22);
  const hand = segment(-Math.PI / 2,
    -1.44 + 0.24 * swing + 0.23 * Math.sin(6 * time - 0.45), 0.04);
  hum.getNormalizedBoneNode("rightUpperArm").quaternion.copy(upper);
  hum.getNormalizedBoneNode("rightLowerArm").quaternion.copy(upper.invert().multiply(fore));
  hum.getNormalizedBoneNode("rightHand").quaternion.copy(fore.invert().multiply(hand));
}
function pose(dt) {
  if (motion() === 8) {
    player.sample(t);
    updateTime();
    vrm.update(dt);
    return;
  }
  const m = motion(),
    hum = vrm.humanoid,
    sin = Math.sin;
  hum.resetNormalizedPose();
  const dir = vrm.meta.metaVersion === "0" ? -1 : 1;
  const bone = (name, x, y = 0, z = 0) =>
    hum.getNormalizedBoneNode(name)?.rotation.set(dir * x, y, dir * z, "ZXY");
  let em = vrm.expressionManager;
  em?.resetValues();
  if (
    vrm.lookAt &&
    (m < 6 || $("face").value) &&
    (vrm.lookAt.yaw || vrm.lookAt.pitch)
  ) {
    vrm.lookAt.yaw = 0;
    vrm.lookAt.pitch = 0;
    vrm.lookAt.update(0);
  }
  if (m >= 6)
    idolPose(vrm, t, style, bone, gait.stand, !$("face").value, m === 7);
  else if (m === 3 || m === 4) gait(phase, m === 4, bone);
  else if (m !== 5) {
    const bow = m === 2 ? 0.45 * (1 - Math.cos(t * 2)) : 0;
    bone("spine", 0.022 * sin(t * 2) + bow * 0.35, 0);
    bone("hips", bow * 0.56, 0, 0.018 * sin(t * 2));
    bone(
      "head",
      0.04 * sin(t * 2) + bow * 0.18,
      0.11 * sin(t * 1.4),
      0.034 * sin(t),
    );
    for (let [side, s] of [
      ["left", 1],
      ["right", -1],
    ]) {
      if (m === 1 && s === -1) waveRight(hum, dir, t);
      else {
        bone(side + "UpperArm", 0, 0, -s * 1.28);
        bone(side + "LowerArm", 0, -s * 0.16, -s * 0.09);
      }
      bone(side + "UpperLeg", 0, 0, s * 0.045);
      bone(side + "LowerLeg", 0);
    }
  }
  if (em) {
    if ($("face").value) em.setValue($("face").value, 1);
    else if (m !== 5 && m < 6)
      em.setValue("blink", Math.max(0, 1 - Math.abs((t % 3.9) - 3.6) * 12));
  }
  vrm.update(dt);
}
const finish = createFinish(renderer);
function draw() {
  if (inspector) inspector.draw(renderModel);
  else renderModel();
}
function renderView() {
  if (!inspector?.wire) return renderer.render(scene, cam);
  // Override meshes only, so the bone overlay retains its colors.
  try {
    for (const item of modelMeshes) {
      item.previous = item.mesh.material;
      item.mesh.material = inspector.wire;
    }
    renderer.render(scene, cam);
  } finally {
    for (const item of modelMeshes) {
      item.mesh.material = item.previous;
      item.previous = null;
    }
  }
}
function renderModel() {
  renderView();
  if (vrm) finish(+$("postfx").value, +$("strength").value);
}
let last = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  if (document.hidden || ms - last < 30) return;
  let dt = Math.min(0.05, (ms - last) / 1000);
  last = ms;
  if (!vrm && !dirty) return;
  if (ctl.autoRotate && vrm) ctl.update(dt);
  if (!dirty && (paused || !vrm)) return;
  if (vrm) {
    if (!paused) advance(dt * +$("rate").value);
    pose(paused ? 0 : dt * +$("rate").value);
  }
  draw();
  dirty = false;
}
requestAnimationFrame(frame);
function parseModel(data) {
    const loader = new GLTFLoader(
      new T.LoadingManager().setURLModifier((u) => {
        if (!/^(blob:|data:)/i.test(u)) throw Error("外部参照を含むモデルです");
        return u;
      }),
    );
    loader.register((p) => new VRMLoaderPlugin(p));
    return loader.parseAsync(data, "");
}
const enqueueModel = latestQueue(), enqueueMotion = latestQueue();
function load(name, get, animationFile) {
  const id = ++serial;
  ++motionRequest;
  $("motionMessage").textContent = "";
  $("notice").textContent = "読み込み中…";
  return enqueueModel(() => loadModel(id, name, get, animationFile));
}
function approveSize(bytes) {
  if (checkSize(bytes) && !confirm(`約 ${Math.ceil(bytes / 1048576)} MiB の大きなモデルです。メモリを多く使います。開きますか？`))
    throw Error("読み込みをキャンセルしました。");
}
async function loadModel(id, name, get, animationFile) {
  try {
    if (!/\.vrm$/i.test(name)) throw Error("VRM ファイルを選択してください");
    const data = await get();
    if (id !== serial) return;
    if (preflight(data) && !confirm("画像の展開に 512 MiB 以上必要になる可能性があります。続けますか？"))
      throw Error("読み込みをキャンセルしました。");
    const gltf = await parseModel(data),
      v = gltf.userData.vrm;
    if (!v?.humanoid) {
      VRMUtils.deepDispose(gltf.scene);
      throw Error("VRM 0.x / 1.0 を選択してください");
    }
    if (id !== serial) {
      VRMUtils.deepDispose(v.scene);
      return;
    }
    VRMUtils.rotateVRM0(v);
    v.scene.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(v.scene, true);
    if (!Number.isFinite(bounds.max.y - bounds.min.y) || !(bounds.max.y > bounds.min.y)) {
      VRMUtils.deepDispose(v.scene);
      throw Error("表示できるメッシュがありません");
    }

    if (vrm) {
      prefs = snapshot();
      inspector?.dispose();
      player?.stop();
      scene.remove(vrm.scene);
      VRMUtils.deepDispose(vrm.scene);
    }
    vrm = v;
    box = bounds;
    // Accessories and tails can shift the mesh bounds far from the spine.
    v.humanoid.getRawBoneNode("hips").getWorldPosition(body);
    body.y = (box.min.y + box.max.y) / 2;
    v.humanoid.getRawBoneNode("head").getWorldPosition(head);
    scene.add(v.scene);
    let count = 0;
    const materials = new Set(), meshes = [], bones = new Set();
    v.scene.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false;
        count += (o.geometry.index || o.geometry.attributes.position).count / 3;
        // Count source material IDs, excluding generated MToon outlines.
        const ref = gltf.parser.associations.get(o);
        const primitive =
          gltf.parser.json.meshes[ref?.meshes]?.primitives[ref?.primitives];
        if (primitive?.material != null) materials.add(primitive.material);
        const id = primitive?.material ?? -1;
        const meshId = ref?.meshes ?? o.uuid;
        meshes.push({mesh:o, id, meshId,
          name:gltf.parser.json.materials?.[id]?.name || (id < 0 ? "標準" : "Material "+id),
          meshName:gltf.parser.json.meshes?.[meshId]?.name || o.name || "Mesh "+meshes.length});
        if (o.skeleton) for (const bone of o.skeleton.bones) bones.add(bone);
      }
    });
    $("name").textContent = name;
    $("name").title = name;
    $("quick").hidden = $("tabs").hidden = false;
    $("quick").textContent = Math.round(count).toLocaleString()+" △　"+
      materials.size+" マテリアル　"+(data.byteLength/1048576).toFixed(1)+" MB";
    $("quick").title = $("quick").textContent;
    post("title:" + name);
    $("tag").textContent =
      "VRM " + (v.meta.metaVersion === "0" ? "0.x" : "1.0");
    $("info").textContent = [
      v.meta.name || v.meta.title,
      v.meta.author || v.meta.authors?.join(", "),
      Math.round(count).toLocaleString() +
        " △　" +
        (data.byteLength / 1048576).toFixed(1) +
        " MB",
      "マテリアル数　" + materials.size.toLocaleString(),
      "ボーン数　" + bones.size.toLocaleString(),
      "VRM 表情　" + (v.expressionManager?.expressions.length ?? 0),
    ]
      .filter(Boolean)
      .join("\n");
    $("info").style.whiteSpace = "pre-line";
    showCluster($("cluster"), gltf.parser, Math.round(count), materials, data.byteLength);
    showRanks($("vrchat"), gltf.parser.json, Math.round(count), bones.size);
    $("rankJump").hidden = $("clusterJump").hidden = false;
    modelMeshes = meshes;
    inspector = createInspector(v, scene, meshes, () => {dirty=true;});
    if (!$("inspectPane").hidden) inspector.open();
    $("face").length = 1;
    $("face").selectedIndex = 0;
    for (let e of v.expressionManager?.expressions || []) {
      let k = e.expressionName;
      $("face").add(
        new Option(
          {
            happy: "喜び",
            angry: "怒り",
            sad: "悲しみ",
            relaxed: "楽しい",
            surprised: "驚き",
            blink: "まばたき",
          }[k] || k,
          k,
        ),
      );
    }
    gait = gaitRig(v, box);
    if (external) {
      try {
        player = bindMotion(external, v);
        if (motion() === 8) player.start();
      } catch {
        external = player = null;
        $("motion").value = lastBuiltIn;
        $("externalMotion").remove();
        $("motion").onchange();
        $("motionMessage").textContent = "このモデルにはVRMAを適用できません";
      }
    }
    applyPose(prefs);
    $("notice").textContent = "";
    if (animationFile) openMotion(animationFile);
  } catch (e) {
    if (id === serial) {
      $("notice").textContent =
        "開けませんでした。" + e.message + "　クリックして再選択";

    }
  }
}
$("notice").onclick = $("open").onclick = () => $("file").click();
async function openMotion(file) {
  if (!vrm) {
    $("notice").textContent = "先に VRM モデルを開いてください。VRMA と一緒にドロップすることもできます。";
    return;
  }
  const request = ++motionRequest;
  $("motionMessage").textContent = "VRMA を読み込み中…";
  return enqueueMotion(() => loadMotion(request, file));
}
async function loadMotion(request, file) {
  try {
    checkSize(file.size, true);
    const data = await file.arrayBuffer();
    if (request !== motionRequest) return;
    if (preflight(data, true) && !confirm("画像の展開に 512 MiB 以上必要になる可能性があります。続けますか？"))
      throw Error("読み込みをキャンセルしました。");
    const animation = await parseMotion(data);
    if (request !== motionRequest) return;
    const next = bindMotion(animation, vrm);
    player?.stop();
    external = animation;
    player = next;
    if (!$("externalMotion")) {
      const option = new Option("VRMA（読み込み済み）", "8");
      option.id = "externalMotion";
      $("motion").add(option);
    }
    $("motionName").textContent = file.name;
    $("seek").max = player.duration || 1;
    $("seek").disabled = !player.duration;
    $("motion").value = "8";
    $("face").selectedIndex = 0;
    $("motion").onchange();
    $("notice").textContent = "";
    showPane(0);
    $("vrmaBar").scrollIntoView({block: "nearest"});
  } catch (error) {
    if (request === motionRequest) {
      showPane(0);
      $("motionMessage").textContent = "VRMA を開けませんでした。" + error.message;
      $("motionMessage").scrollIntoView({block: "nearest"});
    }
  }
}
function read(files) {
  const model = [...files].find(f => /\.vrm$/i.test(f.name));
  const animation = [...files].find(f => /\.vrma$/i.test(f.name));
  if (model) load(model.name, () => {
    approveSize(model.size);
    return model.arrayBuffer();
  }, animation);
  else if (animation) openMotion(animation);
  else if (files.length) $("notice").textContent = "VRM または VRMA を選択してください";
}
$("openMotion").onclick = () => $("motionFile").click();
for (const input of [$("file"), $("motionFile")]) input.onchange = () => {
  read(input.files);
  input.value = "";
};
window.ondragover = (e) => {
  e.preventDefault();
  document.body.className = "drag";
};
window.ondragleave = () => (document.body.className = "");
window.ondrop = (e) => {
  e.preventDefault();
  document.body.className = "";
  read(e.dataTransfer.files);
};
window.onkeydown = (e) => {
  if (e.target.matches("input,textarea")) return;
  if (e.ctrlKey && e.key === "o") $("open").click();
  else if (e.code === "Space" && e.target.tagName !== "SELECT")
    $("pause").click();
  else if (e.key === "Home") $("view").children[0].click();
  else return;
  e.preventDefault();
};
window.chrome.webview.addEventListener("message", (e) =>
  load(e.data, async () => {
    let r = await fetch("/model");
    if (r.status === 413) throw Error("読み込み上限（512 MiB）を超えています。");
    if (!r.ok) throw Error("ファイルを読めません");
    try {
      approveSize(Number(r.headers.get("Content-Length")));
      return await r.arrayBuffer();
    } finally {
      if (!r.bodyUsed) await r.body?.cancel().catch(() => {});
      post("model-read");
    }
  }),
);
const keyName = "peek.settings.2";
let ready = false,
  custom = false,
  quality = 1,
  loadingControls = false;
const stored = () => {
  try {
    return JSON.parse(localStorage.getItem(keyName)) || {};
  } catch {
    return {};
  }
};
let prefs = stored();
const active = (id) =>
  Array.from($(id).children).findIndex((b) => b.classList.contains("on"));
function snapshot() {
  const state = {
    view,
    bg: active("bg"),
    style,
    preset,
    quality,
    paused,
    spin: ctl.autoRotate,
    t: paused ? t : 0,
    phase: paused ? phase : 0,
    face: vrm ? $("face").value : prefs.face,
  };
  for (const k of ["angle", "power", "motion", "rate", "postfx", "strength"])
    state[k] = $(k).value;
  if (motion() === 8) {
    state.motion = lastBuiltIn;
    state.paused = false;
    state.t = 0;
  }
  if (vrm && (custom || ctl.autoRotate)) {
    const h = box.max.y - box.min.y,
      anchor = pivot();
    state.offset = ctl.target.clone().sub(anchor).divideScalar(h).toArray();
    state.eye = cam.position.clone().sub(ctl.target).divideScalar(h).toArray();
  } else if (!vrm && view === prefs.view) {
    state.offset = prefs.offset;
    state.eye = prefs.eye;
  }
  return state;
}
function save() {
  if (!ready || loadingControls) return;
  prefs = snapshot();
  try {
    localStorage.setItem(keyName, JSON.stringify(prefs));
  } catch {}
}
function effect() {
  $("strength").disabled = $("postfx").value === "0";
  $("strengthText").textContent = $("strength").value + "%";
  dirty = true;
}
function applyControls(p) {
  loadingControls = true;
  for (const [k, d] of Object.entries({
    angle: -30,
    power: 100,
    motion: 0,
    rate: 1,
    postfx: 1,
    strength: 45,
  })) {
    $(k).value = p[k] ?? d;
    if ($(k).value === "") $(k).value = d;
  }
  for (const [id, i] of Object.entries({
    style: p.style ?? 1,
    lights: p.preset ?? 0,
    bg: p.bg ?? 0,
    quality: p.quality ?? 1,
    view: p.view ?? 0,
  }))
    ($(id).children[i] || $(id).children[0]).click();
  $("motion").onchange();
  effect();
  ctl.autoRotate = !!p.spin;
  $("spin").classList.toggle("on", ctl.autoRotate);
  loadingControls = false;
}
function applyPose(p) {
  loadingControls = true;
  const spin = ctl.autoRotate;
  ctl.autoRotate = false;
  $("view").children[view].click();
  if (
    [p.offset, p.eye].every(
      (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite),
    )
  ) {
    const h = box.max.y - box.min.y,
      anchor = pivot();
    ctl.target.fromArray(p.offset).multiplyScalar(h).add(anchor);
    cam.position.fromArray(p.eye).multiplyScalar(h).add(ctl.target);
    lastYaw = undefined;
    ctl.update();
    lastYaw = ctl.getAzimuthalAngle();
    custom = true;
  }
  ctl.autoRotate = spin;
  $("face").value = p.face || "";
  if ($("face").selectedIndex < 0) $("face").selectedIndex = 0;
  pause(!!p.paused);
  phase = Number.isFinite(p.phase) ? p.phase : 0;
  t = Number.isFinite(p.t) ? p.t : 0;
  dirty = true;
  loadingControls = false;
}
group("quality", (i) => {
  quality = i;
  resize();
});
$("postfx").onchange = effect;
$("strength").oninput = effect;
$("reset").onclick = () => {
  prefs = {};
  inspector?.reset();
  applyControls(prefs);
  if (vrm) applyPose(prefs);
  save();
};
$("cache").onclick = () => {
  if (!confirm("Pippi の WebView2 ディスクキャッシュを削除しますか？ モデルと設定は残ります。")) return;
  post("clear-cache");
};
ctl.addEventListener("start", () => {
  if (vrm) custom = true;
});
ctl.addEventListener("end", save);
renderer.domElement.addEventListener("pointermove", (e) => {
  if (e.buttons && custom) save();
});
for (const ev of ["click", "input", "change"])
  document.addEventListener(ev, (e) => {
    if (e.isTrusted && e.target.closest("#controlPane")) save();
  });
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.key === "Home") save();
});
applyControls(prefs);
ready = true;

function showPane(i) {
  ["controlPane","inspectPane","infoPane"].forEach((id,index)=>{
    $(id).hidden=index!==i;
    const tab=$("tabs").children[index];
    tab.classList.toggle("on",index===i);
    tab.setAttribute("aria-pressed",String(index===i));
  });
  if (i===1) inspector?.open();
  document.querySelector("aside").scrollTop=0;
}
group("tabs",showPane);
$("graphics").onclick = () => {
  showPane(0);
  $("quality").parentElement.scrollIntoView({
    block: "center",
    behavior: "smooth",
  });
};
$("clusterJump").onclick = () => {
  showPane(2);
  $("cluster").scrollIntoView({block:"start"});
};
$("rankJump").onclick = () => {
  showPane(2);
  $("vrchat").scrollIntoView({block:"start"});
};

function dismissWelcome() {
  $("welcome").hidden = true;
  try {
    localStorage.setItem("peek.defaultsPrompt", "1");
  } catch {}
}
$("later").onclick = dismissWelcome;
$("defaults").onclick = $("chooseDefault").onclick = () => {
  dismissWelcome();
  post("defaults");
};
try {
  $("welcome").hidden = !!localStorage.getItem("peek.defaultsPrompt");
} catch {}
post("ready");
