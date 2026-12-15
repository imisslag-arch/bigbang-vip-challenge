/**
 * Premium BIGBANG VIP Result & Ranking System
 * Exact tiers (do not change without approval):
 *   NEW FAN 0–6 | REAL FAN 7–13 | SENIOR VIP 14–19 | TRUE VIP 20–21
 */
const fs = require('fs');
const path = 'G:/download/bigbnag-vip-main/bigbnag-vip-main/index.html';
let html = fs.readFileSync(path, 'utf8');

const resultCSS = `
/* === Premium Result & Ranking === */
#result{position:relative}
#result .result-hero{text-align:center;padding:28px 10px 8px}
#result .result-panel{position:relative;overflow:hidden;text-align:center;border:1px solid #5a4925;background:linear-gradient(160deg,#1c1810 0%,#0e0e0e 45%,#16120a 100%);box-shadow:0 0 0 1px #d8b45a22,0 24px 60px #000a}
#result .result-panel::before{content:"";position:absolute;inset:-40% -20% auto;height:60%;background:radial-gradient(ellipse at center,#d8b45a33 0%,transparent 70%);pointer-events:none;animation:goldAura 4s ease-in-out infinite}
@keyframes goldAura{0%,100%{opacity:.45;transform:scale(1)}50%{opacity:.85;transform:scale(1.08)}}
.score-reveal{font-size:clamp(52px,14vw,84px);font-weight:900;color:var(--gold);margin:8px 0 4px;letter-spacing:-2px;text-shadow:0 0 28px #d8b45a66;animation:scorePop .9s cubic-bezier(.2,1.4,.3,1) both}
@keyframes scorePop{0%{opacity:0;transform:scale(.55) translateY(18px)}60%{opacity:1;transform:scale(1.08)}100%{transform:scale(1)}}
.score-label{font-size:11px;letter-spacing:4px;color:#b9aa83;font-weight:800}
.rank-title{font-size:clamp(26px,7vw,40px);font-weight:900;margin:18px 0 8px;letter-spacing:1px;background:linear-gradient(110deg,#fff6d6,#d8b45a 40%,#f0d58d 70%,#b78a34);-webkit-background-clip:text;background-clip:text;color:transparent;animation:rankIn .8s .25s both}
@keyframes rankIn{from{opacity:0;transform:translateY(14px) scale(.92)}to{opacity:1;transform:none}}
.rank-desc{color:#c2bba9;font-size:15px;line-height:1.55;max-width:34em;margin:0 auto 18px;animation:fadeUp .7s .4s both}
@keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.breakdown{display:grid;gap:8px;margin:18px 0 22px;text-align:left}
.breakdown .row-item{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-radius:12px;background:#ffffff08;border:1px solid #ffffff12;font-size:13px}
.breakdown .row-item span{color:#a7a7a7}.breakdown .row-item b{color:var(--gold);font-size:16px;font-variant-numeric:tabular-nums}
.rank-badge{width:88px;height:88px;margin:0 auto 12px;border-radius:50%;display:grid;place-items:center;font-size:40px;border:2px solid #d8b45a;background:radial-gradient(circle,#3a301d,#111);box-shadow:0 0 30px #d8b45a44;animation:badgePulse 2.4s ease-in-out infinite}
@keyframes badgePulse{0%,100%{box-shadow:0 0 18px #d8b45a33}50%{box-shadow:0 0 40px #d8b45a88}}
/* Rank-specific effects */
#result.rank-new .rank-badge{border-color:#6b6558;box-shadow:0 0 16px #6b655844;animation:none}
#result.rank-new .score-reveal{text-shadow:none;font-size:clamp(44px,12vw,68px)}
#result.rank-new .rank-title{background:linear-gradient(110deg,#cfc8b8,#9a9284);-webkit-background-clip:text;background-clip:text}
#result.rank-real .rank-badge{animation:badgePulse 2s ease-in-out infinite}
#result.rank-senior .result-panel{box-shadow:0 0 0 1px #d8b45a55,0 0 50px #d8b45a33,0 24px 60px #000a}
#result.rank-senior .rank-badge{animation:badgePulse 1.6s ease-in-out infinite}
#result.rank-true .result-panel{box-shadow:0 0 0 1px #f0d58d88,0 0 70px #d8b45a55,0 24px 60px #000a}
#result.rank-true .rank-badge{animation:trueSpin 3s linear infinite;border-width:3px;box-shadow:0 0 50px #f0d58daa}
#result.rank-true .score-reveal{animation:scorePop .9s cubic-bezier(.2,1.4,.3,1) both,trueGlow 1.8s ease-in-out infinite alternate}
@keyframes trueSpin{to{transform:rotate(360deg)}}
@keyframes trueGlow{from{text-shadow:0 0 20px #d8b45a66}to{text-shadow:0 0 48px #f0d58dcc,0 0 80px #d8b45a88}}
#result.rank-true .spark{position:absolute;width:6px;height:6px;border-radius:50%;background:#f0d58d;pointer-events:none;animation:sparkFly 1.8s ease-out infinite}
@keyframes sparkFly{0%{opacity:0;transform:translate(0,0) scale(.4)}20%{opacity:1}100%{opacity:0;transform:translate(var(--sx),var(--sy)) scale(0)}}
.share-actions{display:grid;gap:10px;margin-top:8px}
.share-note{font-size:11px;color:#7a7468;margin-top:8px;line-height:1.5}
#shareCard{position:fixed;left:-9999px;top:0;width:1080px;height:1920px}
`;

if (!html.includes('Premium Result & Ranking')) {
  html = html.replace('</style>', resultCSS + '\n</style>');
}

const newResultHTML = `<section id="result" class="hidden">
<div class="result-hero"><div class="crown" id="resultCrown">♛</div><div class="sub">QUIZ COMPLETED</div><h1>YOUR VIP<br><span class="gold">RANK</span></h1></div>
<div class="panel result result-panel" id="resultPanel">
<div class="rank-badge" id="rankBadge">♛</div>
<div class="score-label">FINAL SCORE</div>
<div class="score-reveal" id="score">0 / 21</div>
<div class="rank-title" id="rank"></div>
<div class="rank-desc" id="message"></div>
<div class="breakdown">
  <div class="row-item"><span>Easy MC</span><b id="easyScore">0 / 10</b></div>
  <div class="row-item"><span>Hell MC</span><b id="hardScore">0 / 5</b></div>
  <div class="row-item"><span>Guess The Song</span><b id="songScore">0 / 6</b></div>
</div>
<div class="share-actions">
<button class="btn" type="button" onclick="startGame()">PLAY AGAIN / 再玩一次</button>
<button class="btn secondary" type="button" id="shareBtn">SHARE STORY CARD / 分享成绩卡</button>
<button class="btn secondary" type="button" onclick="location.reload()">HOME / 回主页</button>
</div>
<p class="share-note">生成黑金 Instagram Stories 竖版卡片（1080×1920），可保存后发到 Stories。</p>
</div>
<div class="foot">THANK YOU, VIP ♛ · YEW SPACE × BIGBANG</div>
<canvas id="shareCard" width="1080" height="1920" aria-hidden="true"></canvas>
</section>`;

const resultStart = html.indexOf('<section id="result"');
const resultEnd = html.indexOf('</section>', resultStart) + '</section>'.length;
if (resultStart < 0) throw new Error('result section not found');
html = html.slice(0, resultStart) + newResultHTML + html.slice(resultEnd);

// Replace ranking constants + showResult through end of script (keep next listener)
const oldRank = 'const RANK_THRESHOLDS={legendary:19,super:16,trueVip:12,rising:8};';
const newRankBlock = `const RANK_TIERS=[
  {id:"true",min:20,max:21,title:"TRUE VIP",css:"rank-true",badge:"♛",zh:"你是行走的 BIGBANG 百科！皇冠灯为你闪到爆。",en:"Walking BIGBANG encyclopedia. Crown lights up for you."},
  {id:"senior",min:14,max:19,title:"SENIOR VIP",css:"rank-senior",badge:"★",zh:"资深 VIP 本色！歌单和冷知识都在线。",en:"Senior VIP energy — deep cuts and deep knowledge."},
  {id:"real",min:7,max:13,title:"REAL FAN",css:"rank-real",badge:"♫",zh:"真正的粉丝入门完成！再刷一轮更强。",en:"You're a Real Fan — one more round and you'll climb."},
  {id:"new",min:0,max:6,title:"NEW FAN",css:"rank-new",badge:"✦",zh:"新粉报到！听多几首，下次冲更高排名。",en:"New Fan unlocked — keep listening and come back stronger."}
];
function getRankInfo(s){
  const n=Math.max(0,Math.min(TOTAL_Q,Number(s)||0));
  for(const t of RANK_TIERS){if(n>=t.min&&n<=t.max)return t}
  return RANK_TIERS[RANK_TIERS.length-1];
}`;
if (!html.includes(oldRank)) throw new Error('old RANK_THRESHOLDS not found');
html = html.replace(oldRank, newRankBlock);

const oldShow = `function showResult(){
 stopTimer();$("game").classList.add("hidden");$("result").classList.remove("hidden");$("score").textContent=score+" / "+TOTAL_Q;
 $("easyScore").textContent=breakdown.easy+"/10";$("hardScore").textContent=breakdown.hell+"/5";$("songScore").textContent=breakdown.song+"/6";
 let r,m;if(score>=RANK_THRESHOLDS.legendary){r="LEGENDARY VIP";m="你是真正的 BIGBANG 行走百科！"}else if(score>=RANK_THRESHOLDS.super){r="SUPER VIP";m="资深 VIP，实力非常强！"}else if(score>=RANK_THRESHOLDS.trueVip){r="TRUE VIP";m="你对 BIGBANG 很熟悉！"}else if(score>=RANK_THRESHOLDS.rising){r="RISING VIP";m="不错哦，再挑战一次！"}else{r="BABY VIP";m="继续补课，下次成为真正 VIP！"}
 $("rank").textContent=r;$("message").textContent=m;
}
$("next").addEventListener("click",()=>{if(!answered)submit();else nextQuestion()});`;

const newShow = `function animateScore(target){
  const el=$("score");let start=null;const dur=1100;
  function frame(ts){
    if(!start)start=ts;
    const p=Math.min(1,(ts-start)/dur);
    const eased=1-Math.pow(1-p,3);
    const val=Math.round(target*eased);
    el.textContent=val+" / "+TOTAL_Q;
    if(p<1)requestAnimationFrame(frame);else el.textContent=target+" / "+TOTAL_Q;
  }
  requestAnimationFrame(frame);
}
function clearResultFX(){
  const panel=$("resultPanel");
  panel.querySelectorAll(".spark").forEach(n=>n.remove());
  ["rank-new","rank-real","rank-senior","rank-true"].forEach(c=>$("result").classList.remove(c));
}
function applyRankFX(tier){
  clearResultFX();
  $("result").classList.add(tier.css);
  $("rankBadge").textContent=tier.badge;
  if(tier.id==="true"){
    const panel=$("resultPanel");
    for(let i=0;i<12;i++){
      const s=document.createElement("span");
      s.className="spark";
      const ang=(i/12)*Math.PI*2;
      s.style.setProperty("--sx",Math.cos(ang)*120+"px");
      s.style.setProperty("--sy",Math.sin(ang)*120+"px");
      s.style.left="50%";s.style.top="28%";s.style.animationDelay=(i*0.12)+"s";
      panel.appendChild(s);
    }
  }
}
function showResult(){
  stopTimer();
  // Score only counts correct answers; unanswered/wrong never increment score.
  const finalScore=Math.max(0,Math.min(TOTAL_Q,score|0));
  const tier=getRankInfo(finalScore);
  $("game").classList.add("hidden");
  $("result").classList.remove("hidden");
  applyRankFX(tier);
  animateScore(finalScore);
  $("rank").textContent=tier.title;
  $("message").textContent=tier.zh+"\\n"+tier.en;
  $("message").style.whiteSpace="pre-line";
  $("easyScore").textContent=breakdown.easy+" / 10";
  $("hardScore").textContent=breakdown.hell+" / 5";
  $("songScore").textContent=breakdown.song+" / 6";
  window.__lastResult={score:finalScore,breakdown:{...breakdown},tier};
}
function drawShareCard(){
  const data=window.__lastResult||{score:score,breakdown:breakdown,tier:getRankInfo(score)};
  const c=$("shareCard");const ctx=c.getContext("2d");
  const W=1080,H=1920;
  // background
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,"#2a2010");g.addColorStop(.45,"#090909");g.addColorStop(1,"#120e08");
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  // gold frame
  ctx.strokeStyle="#d8b45a";ctx.lineWidth=6;ctx.strokeRect(48,48,W-96,H-96);
  ctx.strokeStyle="#d8b45a55";ctx.lineWidth=2;ctx.strokeRect(68,68,W-136,H-136);
  // header
  ctx.fillStyle="#d8b45a";ctx.font="700 28px sans-serif";ctx.textAlign="center";
  ctx.fillText("YEW SPACE  ×  BIGBANG",W/2,160);
  ctx.fillStyle="#f6f2e9";ctx.font="900 64px sans-serif";
  ctx.fillText("VIP CHALLENGE",W/2,250);
  ctx.fillStyle="#b9aa83";ctx.font="600 26px sans-serif";
  ctx.fillText("RESULT CARD",W/2,300);
  // badge
  ctx.beginPath();ctx.arc(W/2,460,90,0,Math.PI*2);
  ctx.fillStyle="#1a1510";ctx.fill();ctx.strokeStyle="#d8b45a";ctx.lineWidth=4;ctx.stroke();
  ctx.fillStyle="#f0d58d";ctx.font="80px serif";ctx.fillText(data.tier.badge||"♛",W/2,490);
  // score
  ctx.fillStyle="#b9aa83";ctx.font="700 24px sans-serif";ctx.fillText("FINAL SCORE",W/2,620);
  ctx.fillStyle="#d8b45a";ctx.font="900 120px sans-serif";
  ctx.fillText(data.score+" / 21",W/2,760);
  // rank
  ctx.fillStyle="#f0d58d";ctx.font="900 72px sans-serif";
  ctx.fillText(data.tier.title,W/2,880);
  // desc
  ctx.fillStyle="#c2bba9";ctx.font="400 30px sans-serif";
  const desc=data.tier.en||"";
  wrapText(ctx,desc,W/2,960,820,40);
  // breakdown box
  const bx=140,by=1120,bw=800,bh=320;
  ctx.fillStyle="#17120acc";ctx.fillRect(bx,by,bw,bh);
  ctx.strokeStyle="#5a4925";ctx.lineWidth=2;ctx.strokeRect(bx,by,bw,bh);
  const rows=[
    ["Easy MC", (data.breakdown.easy||0)+" / 10"],
    ["Hell MC", (data.breakdown.hell||0)+" / 5"],
    ["Guess The Song", (data.breakdown.song||0)+" / 6"]
  ];
  rows.forEach((row,i)=>{
    const y=by+70+i*80;
    ctx.fillStyle="#a7a7a7";ctx.font="600 28px sans-serif";ctx.textAlign="left";
    ctx.fillText(row[0],bx+48,y);
    ctx.fillStyle="#d8b45a";ctx.font="800 32px sans-serif";ctx.textAlign="right";
    ctx.fillText(row[1],bx+bw-48,y);
  });
  ctx.textAlign="center";
  ctx.fillStyle="#68645c";ctx.font="600 22px sans-serif";
  ctx.fillText("MADE FOR BIGBANG VIPs",W/2,H-120);
  return c;
}
function wrapText(ctx,text,x,y,maxWidth,lineHeight){
  const words=String(text).split(" ");
  let line="",yy=y;
  for(let n=0;n<words.length;n++){
    const test=line+words[n]+" ";
    if(ctx.measureText(test).width>maxWidth && n>0){ctx.fillText(line,x,yy);line=words[n]+" ";yy+=lineHeight}
    else line=test;
  }
  ctx.fillText(line,x,yy);
}
function shareResultCard(){
  const c=drawShareCard();
  c.toBlob(blob=>{
    if(!blob){alert("无法生成分享卡片");return}
    const file=new File([blob],"bigbang-vip-result.png",{type:"image/png"});
    if(navigator.canShare&&navigator.canShare({files:[file]})){
      navigator.share({files:[file],title:"BIGBANG VIP Challenge",text:((window.__lastResult&&window.__lastResult.tier.title)||"VIP")+" · "+score+" / 21"}).catch(()=>downloadShareBlob(blob));
    }else downloadShareBlob(blob);
  },"image/png");
}
function downloadShareBlob(blob){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);
  a.download="BIGBANG_VIP_Result_"+Date.now()+".png";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
$("next").addEventListener("click",()=>{if(!answered)submit();else nextQuestion()});
$("shareBtn").addEventListener("click",shareResultCard);
`;

if (!html.includes(oldShow)) throw new Error('old showResult block not found');
html = html.replace(oldShow, newShow);

fs.writeFileSync(path, html);

// Sanity
const checks = {
  trueVip: html.includes('TRUE VIP') && html.includes('min:20'),
  senior: html.includes('SENIOR VIP') && html.includes('min:14'),
  real: html.includes('REAL FAN') && html.includes('min:7'),
  newFan: html.includes('NEW FAN') && html.includes('min:0'),
  noOldRanks: !html.includes('LEGENDARY VIP') && !html.includes('RANK_THRESHOLDS'),
  share: html.includes('shareResultCard') && html.includes('shareCard'),
  animate: html.includes('animateScore'),
  breakdownLabels: html.includes('Easy MC') && html.includes('Guess The Song'),
};
console.log(JSON.stringify(checks, null, 2));
if (Object.values(checks).some(v => !v)) process.exit(1);
