import * as THREE from 'three';

export function seed(i:number) {
  const f=Math.sin(i*127.1+31.17)*43758.5453;
  return f-Math.floor(f);
}

export function diskScale(aspect:number){
  return Math.min(1.08,Math.max(.84,aspect*(aspect<.72?1.79:1.18)));
}

// Logarithmic spiral in its own inclined plane. Keep a thick central bulge,
// two main arms, inter-arm dust and a less tightly bound population.
export function orbit(i:number){
  const n=(j:number)=>seed(i+57011*j);
  const core=n(1)<.092;
  const r=core?.65*n(2)**.65:.18+4.36*n(2)**.87;
  const arm=i%2, halo=n(3)<.22;
  const spread=core?6.28:halo?3.14:n(4)<.28?.93:.39;
  const a=arm*Math.PI+4.46*Math.log(1+r)+.082*Math.sin(6*r)+
    (n(5)+n(6)-1)*spread+.38;
  const h=(n(7)+n(8)+n(9)-1.5)*(.16+.70*Math.exp(-r*1.6)+(halo?.89:0));
  const along=r*Math.cos(a),across=r*Math.sin(a);
  const y=h*.8-across*.60;
  return {x:.832*along-.555*y,y:.555*along+.832*y,z:h*.60+across*.8,r,arm,core};
}

// A co-rotating layer of emissive gas. Sample in disk space so dust lanes
// keep their relationship to the stars as the viewer tips the galaxy.
export function makeNebula(){
  const g=new THREE.PlaneGeometry(11,11);
  const m=new THREE.ShaderMaterial({
    uniforms:{strength:{value:0},time:{value:0}},
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec2 disk;
      void main(){
        disk=position.xy;
        vec3 p=vec3(.832*disk.x+.333*disk.y,.555*disk.x-.4992*disk.y+.12,.8*disk.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 disk;
      uniform float strength,time;
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 a=floor(p),u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(hash(a),hash(a+vec2(1,0)),u.x),
                   mix(hash(a+vec2(0,1)),hash(a+1.),u.x),u.y);
      }
      float clouds(vec2 p){
        float f=0.,amp=.54;
        for(int i=0;i<5;i++){
          f+=amp*noise(p);
          p=mat2(1.68,1.26,-1.26,1.68)*p+4.1;
          amp*=.49;
        }
        return f;
      }
      void main(){
        float r=length(disk);
        if(r>5.45)discard;
        float a=atan(disk.y,disk.x)-4.46*log(1.+r)-.082*sin(6.*r)-.38;
        vec2 p=mix(vec2(cos(a),sin(a))*r,disk,.65);
        float gas=clouds(p*3.8+.012*time);
        float filament=clouds(disk*9.+gas*3.);
        float d=sin(a+(gas-.5)*.67-.14*sin(.16*time)/(1.+.3*r));
        float arm=exp(-d*d*13.);
        float ridge=exp(-pow(abs(d+.21),2.)*85.);
        float fog=(.18+.85*arm+.46*ridge)*(.10+pow(gas*1.8,3.))*(.29+filament);
        fog*=1.-smoothstep(3.3,5.42,r);
        vec3 hot=vec3(1.,.62,.30),cold=mix(vec3(.028,.32,1.),vec3(.64,.145,.76),smoothstep(.32,.74,filament+.15*sin(4.*r)));
        vec3 rgb=mix(hot,cold,smoothstep(.42,2.3,r))*.16*fog;
        rgb+=vec3(.81,.33,.10)*exp(-r*1.8)*(.33+gas);
        rgb+=vec3(1.,.84,.55)*exp(-r*r*4.8)*1.1;
        gl_FragColor=vec4(rgb,strength);
      }`
  });
  const plane=new THREE.Mesh(g,m);
  plane.renderOrder=-2;
  plane.frustumCulled=false;
  return plane;
}
