import { Vector3, Quaternion, Euler, MathUtils } from "three";
const tmp = new Vector3(),
  tmp2 = new Vector3();
const rad = Math.PI / 180,
  { sin, cos, PI } = Math,
  tau = 2 * PI;
const smooth = (x) => {
  x = MathUtils.clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};
function hold(t, start, rise, stop, fall) {
  return smooth((t - start) / rise) * (1 - smooth((t - stop) / fall));
}
const pulse = (t, at, before, after) => hold(t, at - before, before, at, after);
// Brief preparation, accent, softer echo, then a hold.
function beat(t) {
  return (
    pulse(t, 0.94, 0.19, 0.19) -
    0.48 * pulse(t, 1.14, 0.16, 0.17) +
    0.46 * pulse(t, 1.34, 0.2, 0.3) +
    0.62 * pulse(t, 4.46, 0.25, 0.26) +
    0.36 * pulse(t, 4.87, 0.18, 0.25) +
    0.92 * pulse(t, 8.32, 0.24, 0.23) -
    0.42 * pulse(t, 8.57, 0.2, 0.22) +
    0.32 * pulse(t, 8.81, 0.19, 0.24) +
    0.52 * pulse(t, 12.42, 0.16, 0.27) +
    pulse(t, 15.17, 0.28, 0.23) -
    0.45 * pulse(t, 15.42, 0.24, 0.24) +
    0.63 * pulse(t, 15.76, 0.25, 0.29) +
    0.48 * pulse(t, 20.33, 0.25, 0.35)
  );
}
const glance = (t) =>
  hold(t, 0.27, 0.12, 0.94, 0.15) -
  hold(t, 3.5, 0.14, 4.35, 0.16) +
  0.63 * hold(t, 7.2, 0.13, 8.25, 0.13) -
  0.8 * hold(t, 11.64, 0.14, 12.36, 0.14) +
  hold(t, 14.45, 0.15, 15.07, 0.13) -
  hold(t, 19.03, 0.14, 20.24, 0.15);
const tilt = (t) =>
  hold(t, 0.86, 0.41, 2.07, 0.7) +
  0.23 * pulse(t, 1.24, 0.14, 0.31) -
  0.74 * hold(t, 4.33, 0.49, 5.5, 0.81) -
  hold(t, 8.3, 0.37, 9.64, 0.78) +
  0.46 * hold(t, 12.1, 0.6, 12.96, 0.58) +
  0.84 * hold(t, 15.18, 0.4, 16.52, 0.65) -
  0.9 * hold(t, 20.18, 0.52, 21.5, 0.9);
const wave = (t) =>
  hold(t, 0.77, 0.57, 2.31, 0.79) + hold(t, 19.94, 0.69, 21.45, 0.91);
const cheer = (t) =>
  hold(t, 8.06, 0.54, 9.77, 0.88) + hold(t, 14.9, 0.55, 16.74, 0.92);
const nod = (t) =>
  8 * pulse(t, 4.5, 0.22, 0.32) +
  5 * pulse(t, 4.93, 0.2, 0.29) +
  6 * pulse(t, 12.5, 0.25, 0.44) -
  3 * pulse(t, 8.62, 0.21, 0.38) -
  3.5 * pulse(t, 15.48, 0.25, 0.31) +
  4 * pulse(t, 15.84, 0.23, 0.35);
export function idolPose(vrm, time, style, rotate, solve, auto, fan = false) {
  const dir = vrm.meta.metaVersion === "0" ? -1 : 1,
    node = (name) => vrm.humanoid.getNormalizedBoneNode(name);
  const t = time % 24,
    w = (t * tau) / 24,
    gain = [0.58, 1, 1.32][style];
  const breath = sin(6 * w - 0.6),
    sway = 0.68 * sin(7 * w + 0.23) + 0.32 * sin(3 * w - 0.21);
  const accent = beat(t),
    cock = tilt(t),
    turn = glance(t - 0.14);
  const read =
    hold(t, 3.49, 0.47, 4.5, 0.6) +
    hold(t, 11.62, 0.42, 12.46, 0.65) +
    hold(t, 18.94, 0.51, 20.29, 0.63);
  const shift = 0.049 * sway * gain + 0.012 * cock;
  const drop =
    0.014 +
    gain * (0.006 * (1 - cos(14 * w)) + 0.032 * accent + 0.008 * read) +
    0.003 * (1 - breath);
  const yaw = 3.7 * sin(7 * w - 0.6) + 3 * glance(t - 0.34);
  const roll = 3.6 * sway * gain;
  const hips = node("hips");
  rotate("hips", 0, -yaw * rad, roll * rad);
  solve(shift, Math.max(0.004, drop));
  const chestPitch =
    2.4 + 1.15 * breath + read * 6 + 3.5 * beat(t - 0.055) * gain;
  const chestYaw = 5 * glance(t - 0.29) + 2.7 * sin(7 * w - 0.31);
  const chestRoll = 2.8 * gain * tilt(t - 0.14) - 1.8 * sway;
  const chain = ["spine", "chest", "upperChest"].filter((k) => node(k));
  for (const name of chain)
    rotate(
      name,
      (rad * chestPitch) / chain.length,
      (rad * (yaw + chestYaw)) / chain.length,
      (rad * (chestRoll - roll)) / chain.length,
    );
  const pitch =
    1 +
    nod(t) * gain +
    read * 5 +
    1.35 * sin(8 * w + 0.1) +
    beat(t - 0.09) * 2.2;
  const look = turn * 10 + sin(5 * w - 0.45) * 2.1 - cock * 2.3;
  const headRoll = gain * (10.8 * cock + 1.9 * sin(7 * w - 0.86));
  const neck = node("neck") ? 0.32 : 0;
  for (const [name, k] of [
    ["neck", neck],
    ["head", 1 - neck],
  ])
    rotate(
      name,
      k * rad * (pitch - chestPitch),
      k * rad * (look - chestYaw),
      k * rad * (headRoll - chestRoll),
    );
  for (const [side, s] of [
    ["left", 1],
    ["right", -1],
  ]) {
    const isLead = t < 10 ? s === -1 : s === 1;
    const delay = 0.055 + (s > 0 ? 0.081 : 0);
    const hi = isLead ? wave(t) : 0,
      both = cheer(t - delay),
      up = hi + both;
    const lift = isLead ? wave(t + 0.07) : 0;
    const trailing = isLead ? wave(t - 0.08) : 0;
    const flick = trailing * sin((t - (t < 10 ? 1.28 : 20.52)) * 12.3);
    const ease = beat(t - delay);
    const pump =
      gain *
      (pulse(t - delay, 8.63, 0.23, 0.38) +
        pulse(t - delay, 15.49, 0.24, 0.25) +
        0.74 * pulse(t - delay, 16, 0.23, 0.36));
    rotate(
      side + "Shoulder",
      0,
      -s * rad * (2 + 3 * up),
      s * rad * (0.85 * breath + 5 * up + 2.5 * pump),
    );
    // Author arm and forearm in the same shoulder frame, then convert to local rotations.
    const arm = (forward, out, inward) =>
      new Quaternion().setFromEuler(
        new Euler(
          -dir * forward * rad,
          -s * inward * rad,
          -dir * s * (90 - out) * rad,
          "YXZ",
        ),
      );
    const ua = [
        -5 + 2.6 * sin(7 * w - 0.9) * s + 38 * lift + 31 * both + 7 * pump,
        13 + 3 * s * sway + 24 * lift + 4 * both + 2 * gain * ease,
        9 * both,
      ],
      fa = [
        14 +
          4 * sin(7 * w - 1.2) * s +
          135 * trailing +
          121 * both +
          7 * pump +
          6 * s * hold(t, 15.04, 0.54, 16.7, 0.91) -
          3 * ease,
        5 + 3 * trailing - 8 * both + 7 * flick + 5 * pump,
        3 + 5 * both,
      ];
    let upper = arm(...ua),
      fore = arm(...fa);
    const available =
      node(side + "IndexProximal") &&
      node(side + "MiddleProximal") &&
      node(side + "RingProximal") &&
      node(side + "LittleProximal");
    const cue = t - delay;
    const peace =
      fan && available
        ? (s < 0 ? hold(cue, 0.96, 0.43, 2.25, 0.51) : 0) +
          hold(cue, 19.82, 0.71, 21.51, 0.79)
        : 0;
    const ears = fan ? hold(cue, 7.61, 0.97, 9.79, 1.03) : 0;
    const gal =
      fan && available && s > 0 ? hold(cue, 14.7, 0.65, 16.74, 0.78) : 0;
    const v = peace + gal;
    const flap =
      gain *
      (pulse(cue, 8.88, 0.18, 0.22) + 0.7 * pulse(cue, 9.43, 0.17, 0.23));
    const spread = 10 + flap * 16 + s * 3 * sin(7 * w);
    const sign = peace + ears + gal;
    let handTarget;
    if (sign > 0) {
      const reach =
        node(side + "LowerArm").position.length() +
        node(side + "Hand").position.length();
      const high = smooth(
        ((node("head").getWorldPosition(tmp).y -
          node(side + "UpperArm").getWorldPosition(tmp2).y) /
          reach -
          0.25) *
          8,
      );
      const u = ears
        ? [151 + 16 * high, 33 - 8 * high, 0]
        : gal
          ? [71, 13, 8]
          : [38, 28, 5];
      const f = ears
        ? [179, -41 + 9 * high, 0]
        : gal
          ? [80, 3, 3]
          : [151, -3, 0];
      const target = gal ? arm(25, 12, 0) : arm(176, ears ? spread : 14, 0);
      target.multiply(
        new Quaternion().setFromEuler(
          new Euler(dir * rad * (gal ? -79 : 83), 0, 0),
        ),
      );
      handTarget = arm(...f)
        .invert()
        .multiply(target);
      const mix = (src, dst, arc) =>
        arm(
          ...src.map(
            (x, i) =>
              x +
              (dst[i] - x) * sign +
              (i === 1 ? arc * 4 * sign * (1 - sign) : 0),
          ),
        );
      upper = mix(ua, u, ears ? 27 : 0);
      fore = mix(fa, f, ears ? 10 : 0);
      if (ears > 0)
        fore = arm(
          fa[0] + (f[0] - fa[0]) * (ears + 0.85 * ears * (1 - ears)),
          fa[1] + (f[1] - fa[1]) * ears + 40 * ears * (1 - ears),
          fa[2] * (1 - ears),
        );
    }
    // Keep the same hand path while sharing axial roll across the arm.
    let wristFix;
    if (ears > 0) {
      const x = new Vector3(1, 0, 0);
      const twist = (q, deg) => {
        const current = 2 * Math.atan2(q.x, q.w);
        q.multiply(
          new Quaternion().setFromAxisAngle(
            x,
            ears * (-dir * deg * rad - current),
          ),
        );
      };
      const oldFore = fore.clone();
      twist(upper, 32);
      twist(fore, 65);
      wristFix = fore.clone().invert().multiply(oldFore);
      const clavicle = node(side + "Shoulder");
      if (clavicle) {
        const elevation = new Quaternion().setFromAxisAngle(
          new Vector3(0, 0, 1),
          dir * s * 12 * rad * ears,
        );
        clavicle.quaternion.multiply(elevation);
        elevation.invert();
        upper.premultiply(elevation);
        fore.premultiply(elevation);
      }
    }
    node(side + "UpperArm").quaternion.copy(upper);
    node(side + "LowerArm").quaternion.copy(upper.invert().multiply(fore));
    rotate(
      side + "Hand",
      rad * (6 + 60 * trailing + 6 * both),
      s * rad * (4 + 3 * sin(7 * w - 1.7)),
      s * rad * (3 + 14 * flick * gain + 3 * ease - 8 * both),
    );
    if (handTarget) node(side + "Hand").quaternion.slerp(handTarget, sign);
    if (wristFix) node(side + "Hand").quaternion.premultiply(wristFix);
    rotate(
      side + "ThumbProximal",
      0,
      s * rad * (8 + 16 * both + 27 * v),
      -s * rad * (5 + 18 * both + 29 * v),
    );
    rotate(side + "ThumbDistal", 0, 0, -s * rad * (7 + 18 * both + 29 * v));
    const curl = (1 - trailing) * (13 + 58 * cheer(t - delay - 0.07));
    for (const [i, finger] of ["Index", "Middle", "Ring", "Little"].entries()) {
      const bend =
        curl * (0.83 + 0.11 * i) * (1 - sign) +
        (i >= 2 ? 83 : 2) * v +
        flap * ears * 13;
      rotate(
        side + finger + "Proximal",
        0,
        s *
          rad *
          ((i - 1.45) * (1.8 + 3.3 * trailing) * (1 - sign) +
            (i === 0 ? -14 : i === 1 ? 12 : 0) * v),
        -s * bend * rad * 0.8,
      );
      rotate(side + finger + "Intermediate", 0, 0, -s * bend * rad);
      rotate(side + finger + "Distal", 0, 0, -s * bend * rad * 0.54);
    }
  }
  if (!auto) return;
  if (vrm.lookAt) {
    vrm.lookAt.yaw = glance(t) * 14 - look * 0.78;
    vrm.lookAt.pitch = read * 8 - pitch * 0.8;
  }
  const em = vrm.expressionManager;
  if (!em) return;
  const smile = Math.max(
    wave(t - 0.04),
    cheer(t - 0.1),
    0.78 * hold(t, 4.4, 0.29, 5.26, 0.6),
    0.6 * hold(t, 12.4, 0.32, 13.2, 0.55),
  );
  const blink = Math.max(
    ...[
      0.89, 3.61, 4.53, 7.28, 10.42, 10.75, 12.45, 15.13, 18.29, 20.24, 23.03,
    ].map((at) => pulse(t, at, 0.078, 0.151)),
  );
  const wink = hold(t, 1.53, 0.095, 1.83, 0.16);
  const happy = em.getExpression("happy") ? "happy" : "relaxed";
  em.setValue(
    happy,
    (0.105 + smile * (0.39 + 0.13 * gain)) * (1 - 0.9 * wink) * (1 - blink),
  );
  if (em.getExpression("blink")) em.setValue("blink", blink);
  else for (const side of ["Left", "Right"]) em.setValue("blink" + side, blink);
  if (wink > 0 && em.getExpression("blinkRight"))
    em.setValue("blinkRight", wink);
  else if (wink > 0) em.setValue("blink", wink);
  em.setValue("aa", 0.1 * smile + 0.07 * pulse(t, 8.7, 0.25, 0.45));
}
