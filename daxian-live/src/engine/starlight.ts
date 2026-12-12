// Stable indices tie the paper fibres to their actual destination in Three.js.
export function seed(i:number) {
  const f=Math.sin(i*127.1+31.17)*43758.5453;
  return f-Math.floor(f);
}
export function orbit(i:number){
  const n=(j:number)=>seed(i+27011*j);
  const core=n(1)<.125;
  const r=core?.67*n(2)**.65:.3+3.58*n(2)**.93;
  const arm=i%3;
  const a=arm*2.094395+3.16*Math.log(1+r)+.09*Math.sin(5*r)+
    (n(3)+n(4)-1)*(core?5:n(5)<.20?2.8:.39);
  const v=(n(6)+n(7)+n(8)-1.5)*(.10+.57*Math.exp(-r*1.7))+.05*Math.sin(a*3);
  const x=r*Math.cos(a),z=r*Math.sin(a);
  const y=v*.91-z*.415;
  return {x:.906*x+.423*y,y:.906*y-.423*x,z:v*.415+z*.91,r,arm,core};
}

export function diskScale(aspect:number){
  return Math.min(1,Math.max(.8,aspect*(aspect<.72?1.6:1.05)));
}
