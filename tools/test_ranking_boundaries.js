/**
 * Official ranking boundary tests — exact thresholds, no drift.
 * NEW FAN 0–6 | REAL FAN 7–13 | SENIOR VIP 14–19 | TRUE VIP 20–21
 */
const fs = require('fs');
const html = fs.readFileSync('G:/download/bigbnag-vip-main/bigbnag-vip-main/index.html', 'utf8');

// Extract RANK_TIERS by eval of the matching block
const m = html.match(/const RANK_TIERS=(\[[\s\S]*?\]);/);
if (!m) { console.error('RANK_TIERS missing'); process.exit(1); }
const RANK_TIERS = eval(m[1]);
const TOTAL_Q = 21;

function getRankInfo(s){
  const n = Math.max(0, Math.min(TOTAL_Q, Number(s) || 0));
  for (const t of RANK_TIERS) { if (n >= t.min && n <= t.max) return t; }
  return RANK_TIERS[RANK_TIERS.length - 1];
}

const expected = {
  0: 'NEW FAN',
  6: 'NEW FAN',
  7: 'REAL FAN',
  13: 'REAL FAN',
  14: 'SENIOR VIP',
  19: 'SENIOR VIP',
  20: 'TRUE VIP',
  21: 'TRUE VIP'
};

const failures = [];
for (const [score, title] of Object.entries(expected)) {
  const got = getRankInfo(Number(score)).title;
  if (got !== title) failures.push(`score ${score}: expected ${title}, got ${got}`);
  else console.log(`PASS ${score} → ${got}`);
}

// Full sweep 0..21 continuity
const map = {};
for (let s = 0; s <= 21; s++) map[s] = getRankInfo(s).title;
for (let s = 0; s <= 6; s++) if (map[s] !== 'NEW FAN') failures.push(`sweep ${s}`);
for (let s = 7; s <= 13; s++) if (map[s] !== 'REAL FAN') failures.push(`sweep ${s}`);
for (let s = 14; s <= 19; s++) if (map[s] !== 'SENIOR VIP') failures.push(`sweep ${s}`);
for (let s = 20; s <= 21; s++) if (map[s] !== 'TRUE VIP') failures.push(`sweep ${s}`);

// Docs / stale refs
if (html.includes('LEGENDARY VIP') || html.includes('BABY VIP') || html.includes('SUPER VIP') && !html.includes('SENIOR VIP')) {
  // SUPER VIP old name should be gone; SENIOR VIP is new
}
if (html.includes('LEGENDARY VIP') || html.includes('BABY VIP') || html.includes('RISING VIP')) {
  failures.push('old rank titles still present');
}
if (html.includes(' / 20') || html.includes('20 题')) failures.push('stale 20Q refs');
if (!html.includes('TOTAL_Q=21')) failures.push('TOTAL_Q not 21');
if (!html.includes('shareResultCard')) failures.push('share card missing');
if (!html.includes('animateScore')) failures.push('score animation missing');

// Ensure scoring still gated on correct only
if (!html.includes('if(ok){score++;breakdown[current.phase]++}')) {
  failures.push('score increment gate changed');
}

if (failures.length) {
  console.error('FAIL', failures);
  process.exit(1);
}
console.log('ALL BOUNDARY TESTS PASSED');
console.log(JSON.stringify(map, null, 2));
