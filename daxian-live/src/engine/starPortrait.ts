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
    let z = (data.getUint8(k + 4) - 55) / 143;
    const r = data.getUint8(k + 5) / 255,
      g = data.getUint8(k + 6) / 255,
      b = data.getUint8(k + 7) / 255;
    const edge = data.getUint8(k + 8) / 255;
    const eye = y >= 216 && y <= 286 && x > 80 && x < 238;
    if (eye) {
      const ex = x < 159 ? 119 : 201;
      const d = ((x - ex) / 35) ** 2 + ((y - 251) / 31) ** 2;
      z += r > g * 1.45 && r < 0.8 ? 0.145 : 0.082 * Math.sqrt(Math.max(0, 1 - d));
    }
    if (y >= 284 && y < 302 && r > 0.64) z += 0.09;
    if (Math.hypot(x - 158, y - 414) < 16) z += 0.135;
    const compensate = 1 - z / 11.4;
    pos.set([(x - 157) * 0.0136 * compensate, (333 - y) * 0.0136 * compensate, z], i * 3);
    const light = r > 0.6 && g > 0.45 && b > 0.38;
    const c = light ? [r * r * 0.99, g * g * 1.02, b * b * 1.13] : [r * r * 1.35, g * g * 1.22, b * b * 1.04];
    if (eye && g > r * 1.04) {
      c[0] *= 0.48;
      c[1] *= 1.24;
      c[2] *= 1.42;
    }
    if (eye && g < r * 0.64) {
      c[0] *= 0.82;
      c[1] *= 0.73;
      c[2] *= 0.68;
    }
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
      reveal: { value: 0 },
      size: { value: 1 },
      touch: { value: new THREE.Vector3() },
      force: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
    attribute vec3 tint, seed;
    uniform float t,phase,size,force,reveal;
    uniform vec3 touch;
    varying vec3 col;
    varying float opacity, star;
    void main(){
      float a=seed.x;
      float delay=.62*clamp(length(position.xy-vec2(-.54,1.43))*.205,0.,1.)+.12*a;
      float gathered=smoothstep(delay,delay+.26,phase);
      float drift=1.-gathered;
      vec3 p=position;
      float ang=drift*5.+a*39.;
      p+=vec3(cos(ang)*3.5,sin(ang)*1.95,sin(ang*2.)*2.)*drift;
      float ear=smoothstep(2.12,2.96,p.y);
      p.x+=ear*ear*sign(p.x)*.062*sin(t*2.7+p.x)*exp(-abs(reveal-7.6)*2.);
      float hem=1.-smoothstep(-2.99,-2.67,p.y);
      p.y-=hem*a*a*.23;
      p.xy+=.005*vec2(cos(a*53.+t),sin(a*67.+t*1.3));
      vec2 delta=p.xy-touch.xy;
      float push=.63*force*pow(max(0.,1.-length(delta)/.74),2.);
      p+=push*vec3(normalize(delta+.0001)*.47, .6*a);
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      float pulse=.72+.28*cos(t*(1.4+a)+a*101.);
      star=step(.995,a)*step(.14,tint.r)*(1.-step(.3,seed.z));
      col=mix(tint*(.65+pulse*.42),vec3(1.72,1.14,.44),star*pulse);
      float wash=exp(-pow(abs((reveal-5.58)*3.+position.y*.54-position.x*.26),2.));
      col+=vec3(.55,.36,.12)*wash*seed.y;
      col+=vec3(.11,.08,.032)*push;
      gl_PointSize=gathered<.04?1.:min(28.,size*(1.42+a*1.18+star*9.*pulse+seed.y*.32)*11.4/max(.8,-view.z));
      opacity=(1.-.88*hem)*(.46+.48*pulse)*smoothstep(.04,.65,gathered);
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

// A single additional GPU pass for the spiral, lens flare and particles
// displaced by a fingertip. The orbit shares the portrait's local coordinates.
export function createOrbit() {
  const geo = new THREE.BufferGeometry(),
    n = 3600;
  const values = new Float32Array(n * 3);
  for (let j = 0; j < n; j++) values.set([j / n, Math.random(), Math.random()], j * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(values, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      clock: { value: 0 },
      size: { value: 1 },
      presence: { value: 1 },
      touch: { value: new THREE.Vector3() },
      power: { value: 0 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
  uniform float clock,size,presence,power;
  uniform vec3 touch;
  varying float alpha,flare;
  varying vec3 rgb;
  void main(){
   float seed=position.y,age=position.x;
   float phase=(clock-4.47-age*1.75)/3.07;
   float turn=phase*11.36+.64;
   float spread=age*age*.27+.008;
   float r=2.36-.88*phase+spread*sin(74.*seed);
   vec3 p=vec3(r*cos(turn),mix(-3.,3.,phase)+spread*cos(67.*seed)+.29*sin(turn),.48+r*.82*sin(turn));
   alpha=smoothstep(-.06,.06,phase)*(1.-smoothstep(.9,1.1,phase))*pow(1.-age,1.7)*(.35+position.z*.65);
   alpha*=smoothstep(-.65,.58,p.z)*(1.-smoothstep(.77,1.1,p.y)*(1.-smoothstep(1.42,1.78,p.y))*(1.-smoothstep(.96,1.42,abs(p.x))));
   rgb=mix(vec3(.25,.61,1.),vec3(1.3,.67,.17),smoothstep(.1,.43,seed));
   float sz=1.2+position.z*2.7;
   flare=0.;
   if(clock<2.7){
     float a=age*6.28318+clock*.86+seed*2.;
     float d=.055+seed*seed*3.8;
     p=vec3(-.54+d*cos(a),1.43+d*sin(a),.97+position.z*3.8-clock*.87);
     alpha=smoothstep(.1,1.,clock)*(1.-smoothstep(1.35,2.7,clock))*(.09+.54*position.z);
     sz*=.58;
   }
   if(age<.00025){
     flare=1.;
     float eye=1.-smoothstep(3.38,4.84,clock);
     p=mix(vec3(.9,2.65,-.08),vec3(-.54,1.43,.98),eye);
     sz=mix(96.,51.,eye);
     rgb=vec3(1.55,1.02,.47);
     alpha=eye*smoothstep(.91,2.18,clock)+exp(-pow(abs((clock-7.39)*3.7),2.));
   }else if(age>.86 && clock>4.){
     vec3 dir=position.zyx*vec3(71.,83.,43.);
     p=touch+vec3(sin(dir.x),cos(dir.x),sin(dir.z))*(.13+.58*seed);
     p.y+=.34*sin(dir.y+clock*2.);
     alpha=power*(.45+.4*cos(dir.y+clock*5.));
   }
   vec4 v=modelViewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*v;
   alpha*=presence;
   gl_PointSize=alpha<.001?1.:min(flare>.5?320.:12.,size*sz*10./max(1.,-v.z));
  }`,
    fragmentShader: `
  varying float alpha,flare;
  varying vec3 rgb;
  void main(){
   vec2 p=abs(gl_PointCoord-.5)*2.;
   float l=length(p);
   float k=1.-smoothstep(.1,1.,l);
   if(flare>.5)k=exp(-9.*l)*1.9+.2*exp(-3.8*l)+exp(-min(p.x,p.y)*94.)*pow(max(0.,1.-l),2.);
   gl_FragColor=vec4(rgb,k*alpha);
  }`,
  });
  const points = new THREE.Points(geo, material);
  points.renderOrder = 6;
  points.frustumCulled = false;
  return points;
}
