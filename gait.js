import { Vector3 as V, Quaternion as Q, MathUtils } from "three";
const rad = Math.PI / 180,
  { sin, cos, sqrt } = Math,
  clamp = MathUtils.clamp;
const world = (b) => b.getWorldPosition(new V());
// Frame, forward ankle offset, pitch in degrees, sole clearance (lengths in leg units).
const walk = [
  [0, 0.333, -15, 0],
  [1, 0.301, -10, 0],
  [3, 0.235, 0, 0],
  [7, 0.075, 0, 0],
  [11, -0.085, 0, 0],
  [13, -0.17, 0, 0],
  [15, -0.265, 3, 0],
  [16, -0.317, 7, 0],
  [18, -0.409, 24, 0],
  [19, -0.44, 39, 0],
  [20, -0.449, 48, 0.035],
  [22, -0.36, 50, 0.058],
  [23, -0.255, 42, 0.066],
  [25, -0.018, 20, 0.052],
  [27, 0.197, 1, 0.026],
  [29, 0.335, -12, 0.028],
  [30, 0.366, -16, 0.023],
  [31, 0.36, -18, 0.011],
  [32, 0.333, -15, 0],
];
const jog = [
  [0, 0.254, -9, 0],
  [1, 0.178, -3, 0],
  [2, 0.096, 0, 0],
  [3, 0.008, 0, 0],
  [4, -0.08, 0, 0],
  [5, -0.175, 5, 0],
  [6, -0.277, 14, 0],
  [7, -0.383, 26, 0],
  [8, -0.48, 40, 0.055],
  [9, -0.545, 55, 0.102],
  [10, -0.54, 64, 0.142],
  [11, -0.465, 66, 0.186],
  [12, -0.339, 60, 0.205],
  [13, -0.196, 50, 0.195],
  [14, 0.006, 31, 0.15],
  [15, 0.207, 13, 0.104],
  [16, 0.37, 0, 0.076],
  [17, 0.403, -8, 0.069],
  [18, 0.385, -13, 0.047],
  [19, 0.32, -13, 0.022],
  [20, 0.254, -9, 0],
];
const pelvisWalk = [
  [0, -0.043],
  [2, -0.044],
  [4, -0.035],
  [8, -0.008],
  [10, -0.007],
  [12, -0.008],
  [14, -0.027],
  [16, -0.043],
];
const pelvisJog = [
  [0, -0.038],
  [1, -0.059],
  [3, -0.087],
  [4, -0.082],
  [6, -0.052],
  [7, -0.038],
  [8, -0.025],
  [9, -0.028],
  [10, -0.038],
];
// Periodic cubic Hermite with monotone tangents at the contact boundaries.
function sample(keys, f, k) {
  const n = keys.length - 1;
  let i = 0;
  while (i < n - 1 && keys[i + 1][0] <= f) i++;
  function slope(j) {
    const a = keys[j],
      b = keys[j + 1];
    return (b[k] - a[k]) / (b[0] - a[0]);
  }
  function tangent(j) {
    const a = slope((j + n - 1) % n),
      b = slope(j % n);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }
  const a = keys[i],
    b = keys[i + 1],
    h = b[0] - a[0],
    u = (f - a[0]) / h;
  return (
    a[k] +
    (b[k] - a[k]) * u * u * (3 - 2 * u) +
    h * u * (1 - u) * ((1 - u) * tangent(i) - u * tangent(i + 1))
  );
}
function orient(b, localAxis, direction) {
  const q = b.parent.getWorldQuaternion(new Q());
  b.quaternion.setFromUnitVectors(
    localAxis.clone().normalize(),
    direction.normalize().applyQuaternion(q.invert()),
  );
}
export function gaitRig(vrm, bounds) {
  const node = (k) => vrm.humanoid.getNormalizedBoneNode(k);
  const hips = node("hips"),
    rest = hips.position.clone(),
    dir = vrm.meta.metaVersion === "0" ? -1 : 1;
  const legs = ["left", "right"].map((side, i) => {
    const thigh = node(side + "UpperLeg"),
      shin = node(side + "LowerLeg"),
      foot = node(side + "Foot"),
      toe = node(side + "Toes");
    const a = shin.position.length(),
      b = foot.position.length(),
      L = a + b;
    const ankle = world(foot),
      height = clamp((ankle.y - bounds.min.y) / L, 0.045, 0.16);
    const front = toe
      ? clamp((world(toe).z - ankle.z) / L + 0.04, 0.16, 0.26)
      : 0.205;
    return {
      side,
      s: i ? -1 : 1,
      thigh,
      shin,
      foot,
      a,
      b,
      L,
      ankle,
      height,
      front,
      hip: world(thigh),
    };
  });
  const L = (legs[0].L + legs[1].L) / 2;
  function plant(targets) {
    // Lower the pelvis only when the planted leg would overextend.
    let correction = 0;
    for (const { leg, goal } of targets) {
      const d = world(leg.thigh).sub(goal);
      correction = Math.max(
        correction,
        d.y - sqrt(Math.max(0, (leg.L * 0.9996) ** 2 - d.x * d.x - d.z * d.z)),
      );
    }
    hips.position.y -= correction;
    for (const { leg, goal, pitch } of targets) {
      const { side, s, a, b, thigh, shin, foot } = leg;
      const delta = goal.sub(world(thigh)),
        d = Math.max(delta.length(), 0.00001);
      const axis = delta.clone().normalize(),
        pole = new V(s * 0.048, 0, 1);
      pole.addScaledVector(axis, -pole.dot(axis)).normalize();
      const along = (a * a - b * b + d * d) / (2 * d);
      const knee = axis
        .multiplyScalar(along)
        .addScaledVector(pole, sqrt(Math.max(0, a * a - along * along)));
      orient(thigh, shin.position, knee.clone());
      orient(shin, foot.position, delta.sub(knee));
      foot.quaternion
        .copy(shin.getWorldQuaternion(new Q()).invert())
        .multiply(new Q().setFromAxisAngle(new V(1, 0, 0), pitch))
        .multiply(hips.parent.getWorldQuaternion(new Q()));
    }
  }
  function stand(shift, drop) {
    hips.position.copy(rest);
    hips.position.x += dir * shift * L;
    hips.position.y -= drop * L;
    plant(
      legs.map((leg) => {
        const goal = leg.ankle.clone();
        goal.x = leg.hip.x * 0.89;
        goal.z += leg.s * 0.052 * L;
        return { leg, goal, pitch: 0 };
      }),
    );
  }
  function gait(phase, run, rotate) {
    const keys = run ? jog : walk,
      period = run ? 20 : 32,
      frame = phase * period,
      w = phase * Math.PI * 2;
    const shift = (run ? 0.016 : 0.031) * cos(w - (run ? 0.92 : 0.98));
    const roll = (run ? 3.1 : 3.4) * rad * cos(w - 1.18),
      yaw = -(run ? 6.3 : 4.8) * rad * cos(w);
    hips.position.copy(rest);
    hips.position.x += dir * shift * L;
    hips.position.y +=
      sample(run ? pelvisJog : pelvisWalk, frame % (period / 2), 1) * L;
    rotate("hips", 0, yaw, roll);
    const trunk = ["spine", "chest", "upperChest"].filter((k) => node(k));
    const lean = rad * (run ? 10 + 1.3 * cos(2 * w) : 3 + 0.6 * cos(2 * w));
    for (const k of trunk)
      rotate(
        k,
        lean / trunk.length,
        (-1.88 * yaw) / trunk.length,
        (-roll * 0.82) / trunk.length,
      );
    rotate("head", -lean * 0.83, 0.72 * yaw, -0.15 * roll);
    const targets = legs.map((leg) => {
      const { s, ankle, hip, height, front } = leg;
      const f = (frame + (s < 0 ? period / 2 : 0)) % period;
      const pitch = sample(keys, f, 2) * rad;
      const lift =
        height * (cos(pitch) - 1) +
        (pitch < 0 ? -0.08 : front) * sin(pitch) +
        sample(keys, f, 3);
      const goal = new V(
        hip.x * (run ? 0.65 : 0.78),
        ankle.y + lift * leg.L,
        hip.z + sample(keys, f, 1) * leg.L,
      );
      return { leg, goal, pitch };
    });
    plant(targets);
    for (const { side, s } of legs) {
      const swing = s * cos(w - 0.18),
        elbow = run ? 80 - 16 * swing : 20 - 9 * swing;
      node(side + "UpperArm").rotation.set(
        dir * rad * ((run ? 19 : 7) + (run ? 29 : 19) * swing),
        0,
        -dir * s * rad * 79,
        "XYZ",
      );
      rotate(side + "LowerArm", 0, -s * elbow * rad, -s * 0.025);
      rotate(side + "Hand", 0, s * 0.045, 0);
    }
  }
  return Object.assign(gait, { stand });
}
