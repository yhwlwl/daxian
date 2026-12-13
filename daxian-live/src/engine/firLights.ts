import * as THREE from 'three';
import {seed} from './starlight';

// A translucent veil anchored to actual needles and several fine strands
// on a common spiral. Render in tree space so the rear arc recedes on drag.
export function firLights(branches:Float32Array){
  const geometry = new THREE.BufferGeometry();
  const vertices:number[]=[], params:number[]=[];
  function emit(x:number,y:number,z:number,kind:number,f:number,i:number){
    vertices.push(x,y,z);
    params.push(kind,f,seed(i+410),seed(i+23184));
  }
  for(let i=0;i<1250;i++){
    const k=3*Math.floor(seed(i+37124)*8600);
    emit(branches[k],branches[k+1],branches[k+2],i%15===0?2:0,branches[k+1],i);
  }
  for(let i=0;i<9200;i++){
    const f=i/9200, a=f*22.6+.64, w=1-f;
    const lane=i%5, offset=lane===0?0:lane===1?.04:lane===2?-.036:(seed(i)-.5)*.42;
    const twist=3*a*.43;
    const r=.095+2.04*w+offset*Math.cos(twist)+.07*w*Math.sin(a*2.1);
    const y=-2.28+4.95*f+.19*w*Math.sin(a*2+.4)+offset*Math.sin(twist);
    emit(r*Math.cos(a),y,r*Math.sin(a),i%233===0?2:1,f,i);
  }
  // Small pendants and tapering showers of light below the outermost boughs.
  for(let j=0;j<38;j++){
    const a=j*2.4, y=-1.58+seed(j+190)*3.45;
    const radius=(2.74-y)*.46, drop=.21+seed(j+617)*.72;
    for(let k=0;k<=26;k++)emit(radius*Math.cos(a),y-drop*k/26,radius*Math.sin(a),k===26?2:3,k/26,j);
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('params',new THREE.Float32BufferAttribute(params,4));
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{clock:{value:0},presence:{value:0},resolution:{value:1}},
    vertexShader:`
      attribute vec4 params;
      uniform float clock,presence,resolution;
      varying vec3 light;
      varying float kind;
      void main(){
        kind=params.x;
        float f=params.y;
        vec3 p=position;
        float pulse=.5+.5*sin(clock*1.55+params.w*57.);
        float wave=pow(.5+.5*cos(18.85*f-1.96*clock),6.);
        float sz;
        if(kind<.5){
          float tint=.5+.5*sin(f*3.1+position.x*1.7+params.w);
          light=mix(vec3(.013,.22,.48),vec3(.35,.048,.44),tint)*.048;
          sz=45.+47.*params.z;
        }else if(kind<1.5){
          light=mix(vec3(1.,.35,.16),vec3(1.,.70,.38),params.w)*(.36+.66*wave);
          sz=2.3+params.z*2.2+1.8*wave;
          p.y+=.018*sin(29.*f-clock);
        }else if(kind<2.5){
          light=mix(vec3(.52,.83,1.),vec3(1.,.64,.29),step(.42,params.z))*(.47+1.15*pulse);
          sz=12.+pulse*pulse*28.;
        }else{
          light=vec3(1.,.66,.38)*(.23+.4*pulse);
          sz=1.62;
        }
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float front=smoothstep(-1.,1.,eye.z-modelViewMatrix[3].z);
        light*=presence*(.13+.87*front);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(sz*resolution*length(modelViewMatrix[0].xyz)*11.4/(-eye.z),1.,150.);
      }`,
    fragmentShader:`
      varying vec3 light;
      varying float kind;
      void main(){
        vec2 p=abs(gl_PointCoord-.5)*2.;
        float r=length(p);
        float v=exp(-r*r*5.);
        if(kind>1.5&&kind<2.5){
          v=.28*v+exp(-r*r*118.)+exp(-min(p.x,p.y)*37.)*pow(max(0.,1.-r),2.5);
        }
        gl_FragColor=vec4(light,v);
      }`,
  });
  const points=new THREE.Points(geometry,material);
  points.renderOrder=5;
  points.visible=false;
  return points;
}
