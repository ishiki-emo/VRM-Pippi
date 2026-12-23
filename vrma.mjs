import { AnimationMixer, LoopOnce, LoadingManager } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  VRMAnimationLoaderPlugin,
  createVRMAnimationClip,
} from "@pixiv/three-vrm-animation";

export async function parseMotion(data) {
  const manager = new LoadingManager().setURLModifier((url) => {
    if (!/^(blob:|data:)/i.test(url)) throw Error("外部参照は使えません");
    return url;
  });
  const loader = new GLTFLoader(manager);
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser));
  const gltf = await loader.parseAsync(data, "");
  const animation = gltf.userData.vrmAnimations?.[0];
  if (!animation) throw Error("VRMAのモーションが見つかりません");
  return animation;
}

export function bindMotion(animation, model) {
  const clip = createVRMAnimationClip(animation, model);
  if (!clip.tracks.length || !Number.isFinite(clip.duration) || clip.duration < 0 ||
      clip.tracks.some(track => !track.times.length ||
        !track.times.every(Number.isFinite) || !track.values.every(Number.isFinite)))
    throw Error("このモデルで再生できるモーションではありません");
  // The viewer owns the clock, including paused redraws and backwards seeks.
  const mixer = new AnimationMixer(model.scene);
  const action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
  action.paused = true;
  return {
    duration: clip.duration,
    start() {
      model.humanoid.resetNormalizedPose();
      model.expressionManager?.resetValues();
      model.lookAt?.reset();
      action.paused = true;
      action.play();
    },
    sample(time) {
      action.time = time;
      mixer.update(0);
    },
    stop() {
      action.stop();
      model.lookAt?.reset();
    },
  };
}
