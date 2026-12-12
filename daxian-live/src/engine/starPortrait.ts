import * as THREE from 'three';

// Attributes are baked from the original front view. No portrait texture is drawn.
export function createPortrait(raw: ArrayBuffer) {
  const data = new DataView(raw),
    n = data.byteLength / 9;
  if (!Number.isInteger(n) || n < 10000) throw new Error('Incomplete star data');
  const pos = new Float32Array(n * 3),
    rgb = new Float32Array(n * 3),
    seed = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = i * 9,
      x = data.getUint16(k, true),
      y = data.getUint16(k + 2, true);
    const z = (data.getUint8(k + 4) - 55) / 143;
    const r = data.getUint8(k + 5) / 255,
      g = data.getUint8(k + 6) / 255,
      b = data.getUint8(k + 7) / 255;
    const edge = data.getUint8(k + 8) / 255;
    const compensate = 1 - z / 11.4;
    pos.set([(x - 157) * 0.0136 * compensate, (333 - y) * 0.0136 * compensate, z], i * 3);
    const light = r > 0.6 && g > 0.45 && b > 0.38;
    const c = light ? [r * r * 0.99, g * g * 1.02, b * b * 1.13] : [r * r * 1.35, g * g * 1.22, b * b * 1.04];
    rgb.set([c[0] + edge * 0.68, c[1] + edge * 0.46, c[2] + edge * 0.17], 3 * i);
    seed.set([Math.random(), edge, y < 211 ? 0.01 : y < 340 ? 0.32 : 0.18], 3 * i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('tint', new THREE.BufferAttribute(rgb, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      t: { value: 0 },
      phase: { value: 0 },
      size: { value: 1 },
      touch: { value: new THREE.Vector3() },
      force: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
    attribute vec3 tint, seed;
    uniform float t,phase,size,force;
    uniform vec3 touch;
    varying vec3 col;
    varying float opacity, star;
    void main(){
      float a=seed.x;
      float gathered=smoothstep(seed.z*.85, .71+seed.z*.85,phase);
      float drift=1.-gathered;
      vec3 p=position;
      float ang=drift*5.+a*39.;
      p+=vec3(cos(ang)*3.5,sin(ang)*1.95,sin(ang*2.)*2.)*drift;
      p.xy+=.007*vec2(cos(a*53.+t),sin(a*67.+t*1.3));
      vec2 delta=p.xy-touch.xy;
      float push=.63*force*pow(max(0.,1.-length(delta)/.74),2.);
      p+=push*vec3(normalize(delta+.0001)*.47, .6*a);
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      float pulse=.72+.28*cos(t*(1.4+a)+a*101.);
      star=step(.997,a)*step(.14,tint.r)*(1.-step(.3,seed.z));
      col=mix(tint*(.65+pulse*.42),vec3(1.72,1.14,.44),star*pulse);
      col+=vec3(.11,.08,.032)*push;
      gl_PointSize=size*(1.38+a*1.26+star*6.*pulse+seed.y*.3)*11.4/(-view.z);
      opacity=(.46+.48*pulse)*smoothstep(.04,.65,gathered);
    }`,
    fragmentShader: `
    varying vec3 col;
    varying float opacity,star;
    void main(){
      vec2 d=abs(gl_PointCoord-.5)*2.;
      float f=1.-smoothstep(.21,1.,length(d));
      if(star>.5)f=max(f*.64,(1.-smoothstep(.0,.1,min(d.x,d.y)))*(1.-max(d.x,d.y)));
      gl_FragColor=vec4(col,f*opacity);
    }`,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return mesh;
}
