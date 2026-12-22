import * as T from "three";
// Native MSAA resolves first. Filter display-space pixels with premultiplied alpha.
export function createFinish(renderer) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const u = {
    frame: { value: null },
    pixel: { value: new T.Vector2() },
    amount: { value: 0 },
    mode: { value: 0 },
  };
  const mat = new T.ShaderMaterial({
    uniforms: u,
    depthWrite: false,
    depthTest: false,
    blending: T.NoBlending,
    vertexShader: `varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
   varying vec2 v;
   uniform sampler2D frame;
   uniform vec2 pixel;
   uniform float amount,mode;
   vec4 tap(vec2 d){return texture2D(frame,v+d*pixel);}
   vec3 light(vec2 d){
    vec4 p=tap(d);
    return p.rgb*smoothstep(.66,.97,dot(p.rgb,vec3(.24,.65,.11)));
   }
   void main(){
    vec4 c=tap(vec2(0.));
    if(c.a<.001){gl_FragColor=c;return;}
    vec3 rgb=c.rgb/c.a;
    vec4 around=tap(vec2(1,0))+tap(vec2(-1,0))+tap(vec2(0,1))+tap(vec2(0,-1));
    vec3 detail=clamp(rgb-around.rgb/max(.001,around.a),vec3(-.09),vec3(.09));
    float lum=dot(rgb,vec3(.2126,.7152,.0722));
    vec3 result=rgb;
    if(mode<1.5){
     result+=detail*.65+(rgb-lum)*.13+(rgb-.5)*.052;
    }else{
     vec3 bloom=vec3(0.);
     for(int i=0;i<12;i++){
      float a=float(i)*2.39996;
      bloom+=light(vec2(cos(a),sin(a))*(1.5+float(i)*.68));
     }
     result+=(1.-rgb)*(bloom/12.)*.48+vec3(.023,.012,.024)*(1.-rgb)+detail*.18;
    }
    gl_FragColor=vec4(clamp(mix(rgb,result,amount),0.,1.)*c.a,c.a);
   }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  return function finish(mode, intensity) {
    if (!mode || !intensity) {
      u.frame.value?.dispose();
      u.frame.value = null;
      return;
    }
    const { width, height } = renderer.domElement;
    let tex = u.frame.value;
    if (!tex || tex.image.width !== width || tex.image.height !== height) {
      tex?.dispose();
      tex = u.frame.value = new T.FramebufferTexture(width, height);
      tex.minFilter = tex.magFilter = T.LinearFilter;
    }
    u.pixel.value.set(1 / width, 1 / height);
    u.mode.value = mode;
    u.amount.value = intensity / 100;
    renderer.copyFramebufferToTexture(tex);
    renderer.render(scene, camera);
  };
}
