// Node 22.18+   node tools/verify-oracle.mjs
import assert from 'node:assert/strict'
import { twin, decks, realms, grade, allowance } from '../src/game/oracleDeck.ts'

const prompts = new Set()
for (const [level, [, n, , width, locks]] of realms.entries()) {
  for (const q of decks[level]) {
    assert(!prompts.has(q.line))
    prompts.add(q.line)
    assert.equal(q.choices.length, n)
    assert.equal(new Set(q.choices).size, n)
  }
  for (const sign of [-1, 1]) {
    for (const turn of [-720, 0, 360]) {
      assert.equal(grade(turn + sign * width * .2, width), 2)
      assert.equal(grade(turn + sign * (width * .2 + .001), width), 1)
      assert.equal(grade(turn + sign * width / 2, width), 1)
      assert.equal(grade(turn + sign * (width / 2 + .001), width), 0)
    }
  }
  for(let i=0; i<3**locks; i++){
    const scores=Array.from({length:locks},(_,j)=>Math.floor(i/3**j)%3)
    const {rank,count}=allowance(level,scores)
    assert.equal(rank,Math.trunc(scores.reduce((x,y)=>x+y,0)/locks))
    assert.equal(count,Math.min(n-1,rank+1))
  }
}
assert(prompts.size>=60)
console.log(prompts.size,'unique prompts, 6 realms, all lock combinations and wraparound boundaries passed')
for(let level=2;level<6;level++){
  const width=realms[level][3]
  for(const angle of [0,720,-720]) assert.equal(twin(level,angle,width).grade,2)
  assert.equal(twin(level,width*.48,width).grade,0)
  assert.equal(twin(level,width*.3,width).grade,1)
  assert.equal(twin(level,level===2?240:180,width).grade,0)
}
assert.equal(twin(2,360,38).grade,0)
