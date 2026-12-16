/**
 * Stage 3 automated logic checks — 21 question structure.
 */
const fs = require('fs');
const path = require('path');
const root = 'G:/download/bigbnag-vip-main/bigbnag-vip-main';
const bank = JSON.parse(fs.readFileSync(path.join(root, 'audio/song_bank.json'), 'utf8'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function shuffle(a){const x=[...a];for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]]}return x}
function pickSongRound(){
  const chosen=shuffle(bank).slice(0,6);
  const ids=new Set();
  return chosen.map((s,i)=>{
    if(ids.has(s.songId)) throw new Error('Duplicate');
    ids.add(s.songId);
    const section=Math.random()<0.5?'C1':'C2';
    const files=s.sections[section];
    let playSeconds,file,maxPlays;
    if(i<=2){playSeconds=5;file=files.file5;maxPlays=3}
    else if(i<=4){playSeconds=3;file=files.file3;maxPlays=2}
    else{playSeconds=2;file=files.file2;maxPlays=2}
    return {songId:s.songId,playSeconds,file,maxPlays,section,songSlot:i+1};
  });
}

const failures=[];
function assert(cond,msg){if(!cond) failures.push(msg)}

assert(html.includes('TOTAL_Q=21'), 'TOTAL_Q missing');
assert(html.includes('NEW FAN') && html.includes('REAL FAN') && html.includes('SENIOR VIP') && html.includes('TRUE VIP'), 'rank thresholds');
assert(html.includes('min:20') && html.includes('min:14') && html.includes('min:7') && html.includes('min:0'), 'rank mins');
assert(!html.includes(' / 20'), 'stale / 20');
assert(!html.includes('20 题'), 'stale 20 题');
assert(html.includes('songScore') && (html.includes('0 / 6') || html.includes('+"/ 6"') || html.includes('+" / 6"')), 'song score /6');
assert(!html.includes('current.difficulty'), 'difficulty leak in UI code');
assert(!/difficulty\+"|"\+current\.section| · "+current\.section/.test(html), 'metadata leak');

for (const s of bank) {
  for (const sec of ['C1','C2']) {
    assert(fs.existsSync(path.join(root, s.sections[sec].file5)), 'missing 5s');
    assert(fs.existsSync(path.join(root, s.sections[sec].file3)), 'missing 3s');
    assert(fs.existsSync(path.join(root, s.sections[sec].file2)), 'missing 2s '+s.sections[sec].file2);
  }
}

const signatures=new Set();
for (let i=0;i<40;i++){
  const round=pickSongRound();
  assert(round.length===6, 'need 6 songs');
  assert(new Set(round.map(r=>r.songId)).size===6, 'song repeat');
  assert(round[0].playSeconds===5 && round[0].maxPlays===3 && round[0].file.includes('/5s/'), 'slot1');
  assert(round[1].playSeconds===5 && round[1].maxPlays===3, 'slot2');
  assert(round[2].playSeconds===5 && round[2].maxPlays===3, 'slot3');
  assert(round[3].playSeconds===3 && round[3].maxPlays===2 && round[3].file.includes('/3s/'), 'slot4');
  assert(round[4].playSeconds===3 && round[4].maxPlays===2 && round[4].file.includes('/3s/'), 'slot5');
  assert(round[5].playSeconds===2 && round[5].maxPlays===2 && round[5].file.includes('/2s/'), 'slot6');
  signatures.add(round.map(r=>r.songId).sort().join('|'));
}
assert(signatures.size>1, 'not randomizing');

if (failures.length) {
  console.error('FAIL', failures.length);
  failures.forEach(f=>console.error(' -', f));
  process.exit(1);
}
console.log('PASS 21Q logic tests; unique song-sets:', signatures.size);
