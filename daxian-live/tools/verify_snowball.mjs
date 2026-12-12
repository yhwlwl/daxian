// Run with node tools/verify_snowball.mjs. Only the test process sees closure state.
// The real v0.6 combat functions run without the rendering loop, using fixed timesteps.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
const source = readFileSync(new URL('../src/game/snowball.js', import.meta.url), 'utf8');
const code = source.slice(source.indexOf('const $ ='), source.indexOf('// drawing'));
const dummy = { style: {}, classList: { add() {}, remove() {} } };
const root = { getElementById: () => ({ ...dummy, getContext: () => ({}) }), querySelector: () => dummy };
runInNewContext(
  code +
    `
function scenario(){
 score=[0,0];round=1;resetRound();mode='play'
 ai.think=ai.fire=ai.dodgeCheck=1000;ai.dir=[0,0]
}
function step(n){for(let i=0;i<n&&mode==='play';i++)update(.01)}
for(const [l,ammo,standard,pile] of [['easy',7,.85,.35],['normal',5,1.2,.5],['hard',4,1.5,.6]]){
 level=l
 for(const fast of [false,true]){
   scenario();assert.equal(P.ammo,ammo);P.ammo-=1
   if(fast){P.x=44;P.y=228}
   step(Math.round((fast?pile:standard)*100)-1);assert.equal(P.ammo,ammo-1);step(2);assert.equal(P.ammo,ammo)
 }
}
console.log('PASS reserves and reload on terrain / piles, all levels')
level='normal';scenario()
held={t:now-.37};toss();assert.equal(P.ammo,4);assert.equal(shots[0].vy,-285)
step(83);assert.equal(E.hp,3)
scenario();held={t:now-.39};toss();assert.equal(P.ammo,3);assert.equal(shots[0].vy,-265)
step(90);assert.equal(E.hp,2)
scenario();P.ammo=1;held={t:now-.5};toss();assert.equal(shots.length,0);assert.equal(P.ammo,1)
scenario();P.ammo=0;assert.equal(fire(P,1,0),false);assert.equal(P.ammo,0)
scenario();E.vx=100;assert(assistedAim({manual:false}).dx>0)
assert(Math.abs(assistedAim({manual:true,dx:1,dy:0}).dy)<.0001)
held={t:now};toss();const speed=shots[0].vx;E.x=48;step(22);assert.equal(shots[0].vx,speed);step(80);assert.equal(E.hp,4)
console.log('PASS direct damage, charging, insufficient ammo, lead, manual aim and dodge by movement')
scenario();walls=[{x:180,y:240,w:60,h:20,hp:3,z:25}]
assert(blocked(180,236));fire(P,0,-1);step(50);assert.equal(walls[0].hp,2);assert.equal(E.hp,4)
fire(P,0,-1,true,false,212);step(88);assert.equal(E.hp,2);assert.equal(walls[0].hp,2)
scenario();walls=[{x:180,y:240,w:60,h:20,hp:3,z:25}]
fire(P,0,-1,true,false,91);step(55);assert.equal(walls[0].hp,0)
scenario();fire(P,0,-1,true,false,212);E.x+=37;step(90);assert.equal(E.hp,3)
scenario();E.y=P.y-52;fire(E,0,1);dash(P,1,0);assert.equal(stats.parries,1);assert.equal(shots[1].ref,true);assert.equal(P.dashCd,3.1)
scenario();P.vx=100;stepActor(P,0,0,.01,112);const off=P.vx;P.y=228;P.vx=100;stepActor(P,0,0,.01,112);assert(P.vx>off)
console.log('PASS cover, lob, wall destruction, splash, parry and ice')
scenario();E.hp=3;step(4502);assert.equal(score[0],1)
scenario();step(4502);assert(sudden);assert(clock>14.9);hurt(P);assert.equal(score[1],1)
scenario();step(6005);assert.equal(mode,'round');assert.equal(score.join(), '0,0')
scenario();E.hp=P.hp=1;hurt(E);hurt(P);finish(1);assert.equal(score.join(),'1,0')
console.log('PASS regulation time, sudden death, draw replay, first hit and single settlement')
`,
  { assert, root, previous: 'normal', sound() {}, resetInput() {}, console, performance },
);
