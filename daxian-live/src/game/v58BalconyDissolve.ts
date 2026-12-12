import {orbit,diskScale} from '../engine/starlight';
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (t: number) => { const k = clamp01(t); return k * k * (3 - 2 * k); };
const grain = (i: number) => { const k = Math.sin(i * 127.1 + 31.17) * 43758.5453; return k - Math.floor(k); };
// One moving tear line shared by the paper mask and its small edge fragments.
function tear(x: number, p: number) {
  return -0.86 + p * 1.89 - x * .39 + Math.sin(x * 39 + p * 7) * .018 + Math.cos(x * 69 - p * 6) * .012;
}

export function clipBalconyPaper(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number) {
  const p = smooth((t - .035) / .38);
  c.beginPath();
  for (let i = 0; i <= 44; i++) {
    const u = -.75 + i * 1.5 / 44;
    const px = x + u * w, py = y + tear(u, p) * h;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.lineTo(x + w, y + h);
  c.lineTo(x - w, y + h);
  c.closePath();
  c.clip();
}

const fibres=Array.from({length:4600},(_,j)=>{
  const u=grain(j+512)-.5,v=grain(j+5341)-.5;
  const cut=clamp01((v+.86+u*.39)/1.89);
  const birth=.035+.38*(.5-Math.sin(Math.asin(1-2*cut)/3));
  const star=orbit(j*2);
  return {u,v,birth,star,delay:grain(j+1137),size:grain(j+2707)**5};
});

export function drawBalconyDissolve(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,
    tw:number,th:number,t:number,quiet:boolean,paper:ImageData|null){
  const tall=w/h<.72,cam=tall?11.4:8.5,f=h*1.2071;
  c.save();
  const open=smooth((t-.2)/.78);
  const mid=h*(tall?.431:.486),cx=w*(w/h>=1.2?.33:.5),fit=diskScale(w/h);
  const r=Math.max(1,h*.18*open);
  const light=c.createRadialGradient(cx,mid,0,cx,mid,r);
  light.addColorStop(0,'#ffcf89dc');light.addColorStop(.26,'#ffa98551');light.addColorStop(1,'#6179ff00');
  c.globalAlpha=open;c.fillStyle=light;c.fillRect(cx-r,mid-r,2*r,2*r);
  c.globalCompositeOperation='lighter';
  for(const {u,v,birth,star,delay,size} of fibres){
    if(t<birth)continue;
    const k=smooth((t-birth)/(.93-birth+.07*delay));
    const depth=f*fit/(cam-star.z*fit);
    const swirl=(1-k)*(quiet?.17:1.75);
    const a=Math.sin(swirl),b=Math.cos(swirl);
    const bow=Math.sin(k*Math.PI);
    const px=x+(cx-x)*k+tw*u*(1-k)+(star.x*b-star.y*a)*k*depth+bow*(v*tw*.8);
    const py=y+(mid-y)*k+th*v*(1-k)-(star.y*b+star.x*a)*k*depth-bow*h*(quiet?.03:.15);
    let red=false;
    if(paper&&k<.55){
      const index=4*(Math.floor((v+.5)*paper.height)*paper.width+Math.floor((u+.5)*paper.width));
      red=paper.data[index+1]<105;
    }
    const d=(.52+size*1.96)*Math.min(1.8,h/790)*(1+k*star.z/cam);
    c.globalAlpha=(.38+delay*.48)*(.55+k*.45);
    c.fillStyle=k<delay*.5||star.core?(red?'#ff5221':'#ffcb75'):star.arm===1?'#be9fff':'#73bcff';
    c.fillRect(px,py,d,d);
    if(size>.7){c.globalAlpha*=.13;c.fillRect(px-d,py-d,3*d,3*d)}
  }
  c.restore();
}

// Extend the existing painted night sky during the camera tilt. These grain-sized
// stationary stars are part of the sky plate, not emitter particles.
const SKY = Array.from({ length: 230 }, (_, i) => ({
  x: grain(i + 1010), y: grain(i + 1910), a: grain(i + 3010), size: .36 + grain(i + 4010) ** 3 * .56,
}));

export function drawExtendedNight(c: CanvasRenderingContext2D, w: number, h: number, revealed: number) {
  if (revealed < 2) return;
  c.save();
  c.fillStyle = '#c3d7ff';
  const blend = h * .17;
  for (const s of SKY) {
    const y = s.y * h * .58;
    const fade = clamp01((revealed + blend - y) / blend);
    if (fade < .02) continue;
    c.globalAlpha = (.10 + s.a * .30) * fade;
    c.fillRect(s.x * w, y, s.size, s.size);
  }
  c.restore();
}
