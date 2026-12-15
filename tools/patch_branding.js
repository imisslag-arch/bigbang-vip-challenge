/**
 * Add Yew Space logo, concert background, and Vivo X500 Pro Max winner prize.
 */
const fs = require('fs');
const path = 'G:/download/bigbnag-vip-main/bigbnag-vip-main/index.html';
let html = fs.readFileSync(path, 'utf8');

// Body background → concert scene
html = html.replace(
  'body{margin:0;background:radial-gradient(ellipse at top,#29200e 0,#090909 48%);color:#f6f2e9;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;min-height:100vh}',
  'body{margin:0;color:#f6f2e9;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;min-height:100vh;background:#090909}'
);

const brandCSS = `
/* === Branding: concert BG + Yew Space + prize === */
.page-bg{position:fixed;inset:0;z-index:0;background:#090909 url("assets/concert-bg.png") center center / cover no-repeat;pointer-events:none}
.page-bg::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,#090909e6 0%,#090909b8 28%,#090909cc 70%,#090909f2 100%)}
.wrap{position:relative;z-index:1}
.brandlogo{width:min(88%,420px);height:auto;object-fit:contain;margin:0 auto 14px;display:block;filter:drop-shadow(0 8px 24px #000a)}
.brand-tag{font-size:11px;letter-spacing:2px;color:#b9aa83;margin:0 0 10px;text-transform:uppercase}
.prize-banner{margin:16px 0 0;padding:14px 16px;border-radius:14px;border:1px solid #d8b45a88;background:linear-gradient(135deg,#3a301de6,#17120ae8);box-shadow:0 0 28px #d8b45a33;text-align:center}
.prize-banner .prize-kicker{font-size:10px;letter-spacing:2px;color:#f0d58d;font-weight:800;margin-bottom:6px}
.prize-banner .prize-title{font-size:15px;font-weight:900;color:#f6f2e9;line-height:1.35}
.prize-banner .prize-sub{font-size:12px;color:#c2bba9;margin-top:6px;line-height:1.45}
#result .result-logo{width:min(78%,340px);margin:0 auto 10px;display:block;filter:drop-shadow(0 6px 18px #0009)}
#result .prize-banner{animation:fadeUp .7s .55s both}
.panel,.result-panel{backdrop-filter:blur(8px);background:linear-gradient(145deg,#1b1b1be8,#111111f0)!important}
#game .panel{background:linear-gradient(145deg,#1b1b1bf2,#0e0e0ef5)!important}
`;

if (!html.includes('Brand: concert BG')) {
  html = html.replace('</style>', brandCSS + '\n</style>');
}

// Insert fixed background layer
if (!html.includes('class="page-bg"')) {
  html = html.replace('<body><main class="wrap">', '<body><div class="page-bg" aria-hidden="true"></div><main class="wrap">');
}

// Home hero with logo + prize
html = html.replace(
  `<div class="hero"><img src="assets/yew-space-logo.webp" alt="YEW SPACE" class="brandlogo" onerror="this.style.display='none'"><div class="crown">♛</div><h1>BIGBANG<br><span class="gold">VIP CHALLENGE</span></h1><div class="sub">你是真正的 VIP 吗？<br>ARE YOU A REAL VIP?</div></div>`,
  `<div class="hero">
<img src="assets/yew-space-logo.png" alt="YEW'S SPACE Camera Rental" class="brandlogo">
<div class="brand-tag">YEW'S SPACE · CAMERA RENTAL</div>
<div class="crown">♛</div>
<h1>BIGBANG<br><span class="gold">VIP CHALLENGE</span></h1>
<div class="sub">你是真正的 VIP 吗？<br>ARE YOU A REAL VIP?</div>
<div class="prize-banner">
  <div class="prize-kicker">WINNER PRIZE · 冠军赞助</div>
  <div class="prize-title">Winner gets a free sponsored vivo X500 Pro Max during BIGBANG concerts!</div>
  <div class="prize-sub">冠军可获 vivo X500 Pro Max 演唱会免费赞助机 · Powered by YEW'S SPACE Camera Rental</div>
</div>
</div>`
);

// Result hero with logo + prize
html = html.replace(
  `<div class="result-hero"><div class="crown" id="resultCrown">♛</div><div class="sub">QUIZ COMPLETED</div><h1>YOUR VIP<br><span class="gold">RANK</span></h1></div>
<div class="panel result result-panel" id="resultPanel">
<div class="rank-badge" id="rankBadge">♛</div>`,
  `<div class="result-hero">
<img src="assets/yew-space-logo.png" alt="YEW'S SPACE" class="result-logo">
<div class="crown" id="resultCrown">♛</div>
<div class="sub">QUIZ COMPLETED</div>
<h1>YOUR VIP<br><span class="gold">RANK</span></h1>
</div>
<div class="panel result result-panel" id="resultPanel">
<div class="rank-badge" id="rankBadge">♛</div>`
);

// Insert prize block after message / before breakdown
if (!html.includes('id="prizeBlock"')) {
  html = html.replace(
    `<div class="rank-desc" id="message"></div>
<div class="breakdown">`,
    `<div class="rank-desc" id="message"></div>
<div class="prize-banner" id="prizeBlock">
  <div class="prize-kicker">WINNER PRIZE · 冠军赞助</div>
  <div class="prize-title">Winner gets a free sponsored vivo X500 Pro Max during BIGBANG concerts!</div>
  <div class="prize-sub">YEW'S SPACE Camera Rental · capture more, carry less</div>
</div>
<div class="breakdown">`
  );
}

// Replace drawShareCard with image-aware async version
const oldDrawStart = 'function drawShareCard(){';
const oldDrawEnd = html.indexOf('function wrapText(ctx,text,x,y,maxWidth,lineHeight){');
if (oldDrawEnd < 0 || !html.includes(oldDrawStart)) throw new Error('drawShareCard not found');

const newDraw = `const BRAND={
  logo:"assets/yew-space-logo.png",
  bg:"assets/concert-bg.png",
  prizeEn:"Winner gets a free sponsored vivo X500 Pro Max during BIGBANG concerts!",
  prizeZh:"冠军可获 vivo X500 Pro Max 演唱会免费赞助机"
};
function loadImg(src){
  return new Promise(resolve=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=()=>resolve(null);
    img.src=src;
  });
}
async function drawShareCard(){
  const data=window.__lastResult||{score:score,breakdown:breakdown,tier:getRankInfo(score)};
  const c=$("shareCard");const ctx=c.getContext("2d");
  const W=1080,H=1920;
  const [bgImg,logoImg]=await Promise.all([loadImg(BRAND.bg),loadImg(BRAND.logo)]);
  // concert background
  if(bgImg){
    const scale=Math.max(W/bgImg.width,H/bgImg.height);
    const sw=bgImg.width*scale,sh=bgImg.height*scale;
    ctx.drawImage(bgImg,(W-sw)/2,(H-sh)/2,sw,sh);
  }else{
    const g=ctx.createLinearGradient(0,0,0,H);
    g.addColorStop(0,"#2a2010");g.addColorStop(.45,"#090909");g.addColorStop(1,"#120e08");
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  }
  // dark overlay for readability
  const ov=ctx.createLinearGradient(0,0,0,H);
  ov.addColorStop(0,"#090909dd");ov.addColorStop(.35,"#090909b0");ov.addColorStop(.7,"#090909d0");ov.addColorStop(1,"#090909f0");
  ctx.fillStyle=ov;ctx.fillRect(0,0,W,H);
  // gold frame
  ctx.strokeStyle="#d8b45a";ctx.lineWidth=6;ctx.strokeRect(48,48,W-96,H-96);
  ctx.strokeStyle="#d8b45a55";ctx.lineWidth=2;ctx.strokeRect(68,68,W-136,H-136);
  // logo
  if(logoImg){
    const lw=520,lh=lw*(logoImg.height/logoImg.width);
    ctx.drawImage(logoImg,(W-lw)/2,110,lw,lh);
  }
  ctx.fillStyle="#d8b45a";ctx.font="700 26px sans-serif";ctx.textAlign="center";
  ctx.fillText("YEW'S SPACE  ×  BIGBANG",W/2,360);
  ctx.fillStyle="#f6f2e9";ctx.font="900 58px sans-serif";
  ctx.fillText("VIP CHALLENGE",W/2,430);
  ctx.fillStyle="#b9aa83";ctx.font="600 24px sans-serif";
  ctx.fillText("RESULT CARD",W/2,480);
  // badge
  ctx.beginPath();ctx.arc(W/2,600,78,0,Math.PI*2);
  ctx.fillStyle="#1a1510";ctx.fill();ctx.strokeStyle="#d8b45a";ctx.lineWidth=4;ctx.stroke();
  ctx.fillStyle="#f0d58d";ctx.font="70px serif";ctx.fillText(data.tier.badge||"♛",W/2,625);
  // score
  ctx.fillStyle="#b9aa83";ctx.font="700 22px sans-serif";ctx.fillText("FINAL SCORE",W/2,740);
  ctx.fillStyle="#d8b45a";ctx.font="900 110px sans-serif";
  ctx.fillText(data.score+" / 21",W/2,870);
  // rank
  ctx.fillStyle="#f0d58d";ctx.font="900 64px sans-serif";
  ctx.fillText(data.tier.title,W/2,970);
  ctx.fillStyle="#c2bba9";ctx.font="400 28px sans-serif";
  wrapText(ctx,data.tier.en||"",W/2,1030,820,38);
  // prize box
  const px=120,py=1160,pw=840,ph=180;
  ctx.fillStyle="#3a301dee";ctx.fillRect(px,py,pw,ph);
  ctx.strokeStyle="#d8b45a";ctx.lineWidth=2;ctx.strokeRect(px,py,pw,ph);
  ctx.fillStyle="#f0d58d";ctx.font="800 22px sans-serif";
  ctx.fillText("WINNER PRIZE",W/2,py+48);
  ctx.fillStyle="#fff";ctx.font="700 26px sans-serif";
  wrapText(ctx,BRAND.prizeEn,W/2,py+95,760,34);
  // breakdown
  const bx=140,by=1380,bw=800,bh=280;
  ctx.fillStyle="#17120acc";ctx.fillRect(bx,by,bw,bh);
  ctx.strokeStyle="#5a4925";ctx.lineWidth=2;ctx.strokeRect(bx,by,bw,bh);
  const rows=[
    ["Easy MC", (data.breakdown.easy||0)+" / 10"],
    ["Hell MC", (data.breakdown.hell||0)+" / 5"],
    ["Guess The Song", (data.breakdown.song||0)+" / 6"]
  ];
  rows.forEach((row,i)=>{
    const y=by+60+i*70;
    ctx.fillStyle="#a7a7a7";ctx.font="600 26px sans-serif";ctx.textAlign="left";
    ctx.fillText(row[0],bx+48,y);
    ctx.fillStyle="#d8b45a";ctx.font="800 30px sans-serif";ctx.textAlign="right";
    ctx.fillText(row[1],bx+bw-48,y);
  });
  ctx.textAlign="center";
  ctx.fillStyle="#b9aa83";ctx.font="600 20px sans-serif";
  ctx.fillText("YEW'S SPACE CAMERA RENTAL · capture more, carry less",W/2,H-110);
  return c;
}
`;

html = html.slice(0, html.indexOf(oldDrawStart)) + newDraw + html.slice(oldDrawEnd);

// shareResultCard must await drawShareCard
html = html.replace(
  `function shareResultCard(){
  const c=drawShareCard();
  c.toBlob(blob=>{`,
  `function shareResultCard(){
  drawShareCard().then(c=>{
  c.toBlob(blob=>{`
);
html = html.replace(
  `},"image/png");
}
function downloadShareBlob(blob){`,
  `},"image/png");
  });
}
function downloadShareBlob(blob){`
);

fs.writeFileSync(path, html);
console.log(JSON.stringify({
  bg: html.includes('concert-bg.png'),
  logo: html.includes('yew-space-logo.png'),
  prize: html.includes('vivo X500 Pro Max'),
  pageBg: html.includes('page-bg'),
  asyncShare: html.includes('drawShareCard().then'),
}, null, 2));
