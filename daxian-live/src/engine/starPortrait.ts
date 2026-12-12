import * as THREE from 'three';
import {orbit,seed as random} from './starlight';

// Sample the same poses used on the trip. Each character owns a separate
// depth range and a stable set of vertices throughout the morph.
const cast = [
  {url:'v55/rabbit_market_b/03', count:17100, x:-.88, bottom:-1.13, height:3.87, angle:-.11, z:0},
  {url:'v56a/penguin_cabin/04', count:14600, x:1, bottom:-1.14, height:2.56, angle:.04, z:.16},
  {url:'v55/pig_return_b/04', count:8047, x:.05, bottom:-2.28, height:1.45, angle:.08, z:.81},
];

export async function readPortrait(signal:AbortSignal, retry:boolean) {
  const layers=await Promise.all(cast.map(async actor=>{
    const res=await fetch('./assets/'+actor.url+'.webp',{signal,cache:retry?'reload':'default'});
    if(!res.ok)throw Error('Missing star pose');
    const bitmap=await createImageBitmap(await res.blob());
    const canvas=document.createElement('canvas');
    canvas.width=bitmap.width;canvas.height=bitmap.height;
    const ctx=canvas.getContext('2d')!;
    ctx.drawImage(bitmap,0,0);bitmap.close();
    return ctx.getImageData(0,0,canvas.width,canvas.height);
  }));
  const n=43747,pos=new Float32Array(n*3),rgb=new Float32Array(n*3),seed=new Float32Array(n*3);
  let i=0;
  for(const [index,actor] of cast.entries()){
    const {width:w,height:h,data}=layers[index];
    const pixels:number[]=[];
    let left=w,right=0,top=h,base=0;
    for(let j=0;j<w*h;j++){
      if(data[4*j+3]<155)continue;
      const x=j%w,y=Math.floor(j/w);
      pixels.push(j);
      left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);base=Math.max(y,base);
    }
    if(!pixels.length)throw Error('Empty star pose');
    const scale=actor.height/(base-top), c=Math.cos(actor.angle),s=Math.sin(actor.angle);
    for(let m=0;m<actor.count;m++,i++){
      const j=pixels[Math.floor((m+random(i))*pixels.length/actor.count)];
      const x=(j%w-(left+right)/2+random(i+2)-.5)*scale*(index===1?-1:1);
      const y=((base+top)/2-Math.floor(j/w)+random(i+11)-.5)*scale;
      const edge=[-2,2,-2*w,2*w].some(d=>data[(j+d)*4+3]<130)?1:0;
      const z=actor.z+.49*Math.sqrt(Math.max(0,1-(2*x/((right-left)*scale))**2-(2*y/actor.height)**2))+.075*random(i+51);
      const k=1-z/11.4;
      pos.set([(actor.x+c*x-s*y)*k,(actor.bottom+actor.height/2+s*x+c*y)*k,z],3*i);
      const light=[1,.61,.28];
      for(let a=0;a<3;a++)rgb[3*i+a]=Math.pow(data[j*4+a]/255,2)*.84+edge*light[a]*.69+(a===2?.025:.01);
      seed.set([random(i+68),edge,index],3*i);
    }
  }
  // A crescent trail catching the trio in mid-jump.
  for(;i<n;i++){
    const a=(random(i)-.5)*2.72,d=random(i+54)**4, r=2.21+d*.38+.036*random(i+18);
    pos.set([r*Math.sin(a),-.89-r*.79*Math.cos(a),-.25+.38*Math.sin(a*3)],3*i);
    rgb.set([1.4-d,.78,.26+d],3*i);
    seed.set([random(i+91),.6,3],3*i);
  }
  return {pos,rgb,seed};
}

// One vertex per sample of the trio, from paper through the tree.
// Geometry can start flying before the binary portrait has even downloaded.
export function createPortrait(tree:{pos:Float32Array,col:Float32Array},paper?:ImageData|null){
  const n=43747,geo=new THREE.BufferGeometry();
  const galaxy=new Float32Array(n*3),info=new Float32Array(n*4);
  const branch=new Float32Array(n*3),pineColor=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    const star=orbit(i+19000),u=random(i+1111),v=random(i+90541);
    galaxy.set([star.x,star.y+.12,star.z],i*3);
    let ink=0;
    if(paper){
      const idx=4*(Math.floor(v*paper.height)*paper.width+Math.floor(u*paper.width));
      ink=1-paper.data[idx+1]/255;
    }
    info.set([u,v,star.r,ink],i*4);
    const j=(i*3191)%(tree.pos.length/3)*3;
    for(let k=0;k<3;k++){
      branch[3*i+k]=tree.pos[j+k]+(random(i+61213*k)-.5)*.061;
      pineColor[3*i+k]=tree.col[j+k];
    }
  }
  for(const key of ['position','tint','seed'])geo.setAttribute(key,new THREE.BufferAttribute(new Float32Array(n*3),3));
  geo.setAttribute('galaxy',new THREE.BufferAttribute(galaxy,3));
  geo.setAttribute('info',new THREE.BufferAttribute(info,4));
  geo.setAttribute('branch',new THREE.BufferAttribute(branch,3));
  geo.setAttribute('pineColor',new THREE.BufferAttribute(pineColor,3));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      paper: {value:1}, rect: {value:new THREE.Vector4()}, fit:{value:1},
      toTree:{value:0}, quiet:{value:0}, pixels:{value:1},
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
    attribute vec3 tint,seed,galaxy,branch,pineColor;
    attribute vec4 info;
    uniform float t,phase,size,force,reveal,paper,fit,toTree,quiet,pixels;
    uniform vec4 rect;
    uniform vec3 touch;
    varying vec3 col;
    varying float opacity, star;
    void main(){
      float a=fract(info.x*972.31+info.y*737.49);
      float b=fract(a*77.21);
      float delay=.28*clamp(length(position.xy-vec2(-.54,1.43))*.205,0.,1.)+.17*a;
      float gathered=smoothstep(delay,delay+.55,phase);
      float exitK=smoothstep(.17*a,.80+.20*a,toTree);
      float r=info.z;
      vec3 src=galaxy;
      float angle=(1.-quiet)*(.14*sin(.16*t)/(1.+.3*r)+gathered*2.85);
      float c=cos(angle),s=sin(angle);
      vec3 axis=vec3(.444,-.6656,-.60);
      src=src*c+cross(axis,src)*s+axis*dot(axis,src)*(1.-c);
      vec3 dst=position*fit;

      float rhythm=t*1.85+seed.z*1.64;
      if(seed.z<2.5) {
        dst.y+=fit*(.065+.034*seed.z)*sin(rhythm);
        dst.x+=fit*.032*cos(rhythm);
      }
      dst.x+=smoothstep(2.12,2.96,position.y)*sign(position.x)*.062*sin(t*2.7+dst.x)*exp(-abs(reveal-7.6)*2.);
      vec3 p=mix(src,dst,gathered);
      p.z+=sin(gathered*3.14159)*(a-.45)*1.34;
      p=mix(p,branch,exitK);
      float arc=sin(exitK*3.14159)*2.1*(.55+b*.85);
      p.xz=mat2(cos(arc),-sin(arc),sin(arc),cos(arc))*p.xz;
      p.xy+=.006*vec2(cos(a*53.+t),sin(a*67.+t*1.3));
      vec2 delta=p.xy-touch.xy;
      float push=force*pow(max(0.,1.-length(delta)/1.21),2.);
      p+=push*vec3(normalize(delta+.0001)*.66,.84*a);
      vec4 view=modelViewMatrix*vec4(p,1.);
      vec4 clip=projectionMatrix*view;
      vec2 uv=info.xy-.5;
      float cut=clamp((uv.y+.86+uv.x*.39)/1.89,0.,1.);
      float birth=.035+.38*(.5-sin(asin(1.-2.*cut)/3.));
      float k=smoothstep(birth,.79+.21*b,paper);
      vec2 origin=rect.xy+uv*rect.zw;
      float spin=(1.-k)*(2.33+.53*b)*(1.-quiet);
      vec2 target=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*(clip.xy/clip.w);
      vec2 ndc=mix(origin,target,k);
      ndc+=sin(k*3.14159)*vec2((a-.5)*.25,.23+.13*b);
      gl_Position=vec4(ndc*clip.w,clip.zw);
      float pulse=.72+.28*cos(t*(1.4+a)+a*101.);
      float heat=1.-smoothstep(.17,1.95,r+.61*(b-.5));
      vec3 color=mix(mix(vec3(.048,.45,1.05),vec3(.67,.21,.73),.5+.5*sin(r*4.+b*3.)),vec3(1.09,.59,.26),heat);
      color=mix(color,vec3(.78,.91,1.28),smoothstep(.78,1.,a));
      color=mix(mix(vec3(1.7,.89,.27),vec3(1.4,.15,.04),info.w),color,smoothstep(.17,.76,k));

      star=step(.997,a)*mix(1.,step(.14,tint.r)*(1.-step(.3,seed.z)*.65),gathered);
      col=mix(color*(.48+pulse*.39),tint*(.65+pulse*.42),gathered);
      col=mix(col,vec3(1.72,1.14,.54),star*pulse*gathered);
      col+=vec3(.55,.36,.12)*exp(-pow(abs((reveal-5.58)*3.+position.y*.54-position.x*.26),2.))*seed.y*gathered;
      col=mix(col,pineColor,exitK);
      float galSize=(1.21+pow(a,6.)*2.25+star*8.*pulse)*pixels*mix(.55,1.,smoothstep(.04,.86,k));
      float faceSize=size*(1.84+a*1.12+star*9.*pulse+seed.y*.32);
      gl_PointSize=clamp(mix(galSize,faceSize,gathered)*11.4/max(1.,-view.z),1.2,30.);
      opacity=mix((.30+.39*pulse)*(.1+.90*k),(.65+.35*pulse),gathered);
      opacity*=smoothstep(birth,birth+.035,paper)*(1.-smoothstep(.62,1.,exitK));
      if(opacity<.001)gl_PointSize=1.;
    }`,
    fragmentShader: `
    varying vec3 col;
    varying float opacity,star;
    void main(){
      vec2 d=abs(gl_PointCoord-.5)*2.;
      float f=1.-smoothstep(.15,1.,length(d));
      if(star>.5){
        float rays=exp(-min(d.x,d.y)*18.)*pow(max(0.,1.-max(d.x,d.y)),1.5);
        f=exp(-dot(d,d)*29.)+.11*f+.94*rays;
      }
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
     p=mix(vec3(-.49,2.62,.34),vec3(-.54,1.43,.98),eye);
     sz=mix(96.,51.,eye);
     rgb=vec3(1.55,1.02,.47);
     alpha=.48*smoothstep(6.9,7.5,clock)+eye*smoothstep(.91,2.18,clock)+exp(-pow(abs((clock-7.39)*3.7),2.));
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
