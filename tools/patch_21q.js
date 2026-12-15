/**
 * Patch index.html for FINAL APPROVED STRUCTURE — 21 QUESTIONS.
 *
 * Ranking review (20Q → 21Q, keep similar % cutoffs):
 *   20Q: LEGENDARY≥18 (~90%) | SUPER≥15 (~75%) | TRUE≥11 (~55%) | RISING≥7 (~35%)
 *   21Q: LEGENDARY≥19 (~90%) | SUPER≥16 (~76%) | TRUE≥12 (~57%) | RISING≥8 (~38%)
 */
const fs = require('fs');
const root = 'G:/download/bigbnag-vip-main/bigbnag-vip-main';
const htmlPath = root + '/index.html';
let html = fs.readFileSync(htmlPath, 'utf8');
const bank = JSON.parse(fs.readFileSync(root + '/audio/song_bank.json', 'utf8'));

html = html.replace(
  '<div class="stats"><div class="stat"><b>10</b><span>EASY MC</span></div><div class="stat"><b>5</b><span>HELL MC</span></div><div class="stat"><b>5</b><span>SONG · E/M/H</span></div></div>',
  '<div class="stats"><div class="stat"><b>10</b><span>EASY</span></div><div class="stat"><b>5</b><span>HELL</span></div><div class="stat"><b>6</b><span>GUESS SONG</span></div></div>'
);
html = html.replace(
  '<p class="sub">20 题终极 VIP 挑战 · 每局随机抽题</p>',
  '<p class="sub">21 题终极 VIP 挑战 · 每局随机抽题</p>'
);
html = html.replace(
  /<p class="note">简单题 10 题[\s\S]*?<\/p>/,
  '<p class="note">简单题 10 题、地狱题 5 题、猜歌 6 首。猜歌前三题可重听最多 3 次；之后片段更短。每局歌曲不重复。</p>'
);
html = html.replace('id="counter">01 / 20</span>', 'id="counter">01 / 21</span>');
html = html.replace('id="score">0 / 20</div>', 'id="score">0 / 21</div>');
html = html.replace(
  '<div class="stats"><div class="stat"><b id="easyScore">0/10</b><span>EASY</span></div><div class="stat"><b id="hardScore">0/5</b><span>HELL MODE</span></div><div class="stat"><b id="songScore">0/5</b><span>GUESS SONG</span></div></div>',
  '<div class="stats"><div class="stat"><b id="easyScore">0/10</b><span>EASY</span></div><div class="stat"><b id="hardScore">0/5</b><span>HELL</span></div><div class="stat"><b id="songScore">0/6</b><span>GUESS SONG</span></div></div>'
);
html = html.replace(
  '<div id="songArea" class="hidden"><div class="songdisc">♫</div><p class="sub" id="songHint">听清楚了吗？片段时间有限！</p><audio id="songAudio" preload="auto"></audio><button id="playSong" class="btn secondary" type="button">PLAY CLIP</button><input id="songInput" class="answer" autocomplete="off" placeholder="输入歌名 / Enter song title"><p class="note" id="songNote">每首只可播放一次，之后提交答案。</p></div>',
  '<div id="songArea" class="hidden"><div class="songdisc">♫</div><p class="sub" id="songHint">听清楚了吗？猜出歌名！</p><audio id="songAudio" preload="auto"></audio><button id="playSong" class="btn secondary" type="button">PLAY CLIP</button><input id="songInput" class="answer" autocomplete="off" placeholder="输入歌名 / Enter song title"><p class="note" id="songNote">听完片段后输入歌名并提交。</p></div>'
);

const logicStart = html.indexOf('const SONG_BANK=');
const scriptEnd = html.indexOf('</script>', logicStart);
if (logicStart < 0 || scriptEnd < 0) throw new Error('SONG_BANK / script end not found');

const newLogic = [
  'const SONG_BANK=' + JSON.stringify(bank) + ';',
  'const TOTAL_Q=21;',
  'const RANK_THRESHOLDS={legendary:19,super:16,trueVip:12,rising:8};',
  'function pickSongRound(){',
  '  const chosen=shuffle(SONG_BANK).slice(0,6);',
  '  const ids=new Set();',
  '  return chosen.map((s,i)=>{',
  '    if(ids.has(s.songId)) throw new Error("Duplicate song");',
  '    ids.add(s.songId);',
  '    const section=Math.random()<0.5?"C1":"C2";',
  '    const files=s.sections[section];',
  '    let playSeconds,file,maxPlays;',
  '    if(i<=2){playSeconds=5;file=files.file5;maxPlays=3}',
  '    else if(i<=4){playSeconds=3;file=files.file3;maxPlays=1}',
  '    else{playSeconds=2;file=files.file2;maxPlays=1}',
  '    return {songId:s.songId,title:s.title,aliases:s.aliases,section,playSeconds,file,maxPlays,songSlot:i+1,phase:"song",type:"song"};',
  '  });',
  '}',
  'function shuffle(a){let x=[...a];for(let i=x.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]]}return x}',
  'function stopTimer(){if(timerId){clearInterval(timerId);timerId=null}if(audioTimer){clearTimeout(audioTimer);audioTimer=null}}',
  'function startTimer(seconds){stopTimer();timeLeft=seconds; $("timer").textContent=timeLeft;timerId=setInterval(()=>{timeLeft--; $("timer").textContent=timeLeft;if(timeLeft<=0){stopTimer();if(!answered){submit(true)}}},1000)}',
  'function updatePlayButton(){',
  '  if(!current||current.type!=="song")return;',
  '  const left=current.maxPlays-current.playsUsed;',
  '  if(left<=0){$("playSong").disabled=true;$("playSong").textContent="NO PLAYS LEFT";return}',
  '  $("playSong").disabled=false;',
  '  $("playSong").textContent=current.maxPlays>1?("PLAY · "+left+" LEFT"):"PLAY CLIP";',
  '}',
  'function startGame(){',
  ' const easy=shuffle(BANK.easy).slice(0,10).map(q=>({...q,phase:"easy",type:"mc"}));',
  ' const hell=shuffle(BANK.hard).slice(0,5).map(q=>({...q,phase:"hell",type:"mc"}));',
  ' const songs=pickSongRound();',
  ' rounds=[...easy,...hell,...songs];idx=0;score=0;breakdown={easy:0,hell:0,song:0};',
  ' $("home").classList.add("hidden");$("result").classList.add("hidden");$("game").classList.remove("hidden");render();',
  '}',
  'function render(){',
  ' stopTimer();current=rounds[idx];answered=false;selected=null;',
  ' $("phase").textContent=current.phase==="easy"?"EASY ROUND · 简单":current.phase==="hell"?"HELL MODE · 地狱难度":"GUESS THE SONG · 猜歌";',
  ' $("counter").textContent=String(idx+1).padStart(2,"0")+" / "+TOTAL_Q;',
  ' $("bar").style.width=(idx/TOTAL_Q*100)+"%";',
  ' if(current.type==="song"){',
  '  $("qzh").textContent="听片段，猜出歌曲名称！";',
  '  $("qen").textContent="Listen to the clip and guess the song title.";',
  ' }else{',
  '  $("qzh").textContent=current.zh;$("qen").textContent=current.en;',
  ' }',
  ' $("feedback").classList.add("hidden");$("next").disabled=true;$("next").textContent="SUBMIT / 确认答案";',
  ' $("choices").innerHTML="";$("typed").classList.toggle("hidden",current.type!=="typed");$("songArea").classList.toggle("hidden",current.type!=="song");',
  ' if(current.type==="mc"){',
  '  current.options.forEach((o,i)=>{let b=document.createElement("button");b.className="option";b.innerHTML=\'<span class="letter">\'+String.fromCharCode(65+i)+\'</span>\'+o.zh+\' <span style="color:#aaa">/ \'+o.en+\'</span>\';b.onclick=()=>choose(i,b);$("choices").appendChild(b)});',
  '  startTimer(current.phase==="easy"?10:15);',
  ' }else if(current.type==="typed"){',
  '  $("answerInput").value="";$("answerInput").oninput=()=>{$("next").disabled=!$("answerInput").value.trim()};$("answerInput").onkeydown=e=>{if(e.key==="Enter"&&!$("next").disabled)$("next").click()};startTimer(15);',
  ' }else{',
  '  current.playsUsed=0;',
  '  $("songInput").value="";$("songInput").oninput=()=>{$("next").disabled=!$("songInput").value.trim()};',
  '  const audio=$("songAudio");audio.pause();audio.removeAttribute("src");audio.src=current.file;audio.load();audio.currentTime=0;',
  '  $("songHint").textContent="听清楚了吗？猜出歌名！";',
  '  $("songNote").textContent=current.maxPlays>1?("本题最多可播放 "+current.maxPlays+" 次，限时 30 秒。"):"本题片段较短，限时 30 秒。";',
  '  updatePlayButton();',
  '  $("playSong").onclick=()=>playSongClip();',
  '  $("songInput").onkeydown=e=>{if(e.key==="Enter"&&!$("next").disabled)$("next").click()};',
  '  startTimer(30);',
  ' }',
  '}',
  'function playSongClip(){',
  ' if(!current||current.type!=="song"||answered)return;',
  ' if(current.playsUsed>=current.maxPlays){updatePlayButton();return}',
  ' const audio=$("songAudio");const sec=current.playSeconds||5;',
  ' $("playSong").disabled=true;$("playSong").textContent="PLAYING…";',
  ' current.playsUsed++;',
  ' audio.currentTime=0;',
  ' audio.play().then(()=>{',
  '  document.querySelector(".songdisc").classList.add("playing");',
  '  if(audioTimer)clearTimeout(audioTimer);',
  '  audioTimer=setTimeout(()=>{',
  '   audio.pause();audio.currentTime=0;',
  '   document.querySelector(".songdisc").classList.remove("playing");',
  '   updatePlayButton();',
  '  },sec*1000);',
  ' }).catch(err=>{',
  '  console.error(err);',
  '  current.playsUsed=Math.max(0,current.playsUsed-1);',
  '  alert("无法播放音频。请确认 audio 文件夹完整。");',
  '  updatePlayButton();',
  ' });',
  '}',
  'function choose(i,b){if(answered)return;selected=i;document.querySelectorAll(".option").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");$("next").disabled=false}',
  'function norm(s){return String(s||"").toLowerCase().normalize("NFKC").replace(/[\\s\\p{P}\\p{S}]/gu,"").replace(/[\\u200b-\\u200f]/g,"")}',
  'function submit(timedOut=false){',
  ' if(answered)return;let ok=false;',
  ' if(current.type==="mc"){ok=selected===current.correct;document.querySelectorAll(".option").forEach((b,i)=>{if(i===current.correct)b.classList.add("correct");else if(i===selected)b.classList.add("wrong")})}',
  ' else if(current.type==="typed"){let val=norm($("answerInput").value);ok=[current.answerZh,current.answerEn,...current.aliases].some(a=>norm(a)===val)}',
  ' else{let val=norm($("songInput").value);ok=[current.title,...current.aliases].some(a=>norm(a)===val);$("playSong").disabled=true}',
  ' stopTimer();answered=true;if(ok){score++;breakdown[current.phase]++}',
  ' $("feedback").classList.remove("hidden");',
  ' $("feedback").innerHTML=ok?\'<b style="color:#72d69a">✓ CORRECT / 答对了！</b>\':\'<b style="color:#ef8585">✕ \'+(timedOut?\'TIME UP / 时间到\':\'NOT QUITE / 答错了\')+\'</b><br>\';',
  ' const answer=current.type==="song"?current.title:current.answerZh+" / "+current.answerEn;',
  ' $("feedback").innerHTML+="正确答案 / Correct answer: <b>"+answer+"</b>";',
  ' $("next").disabled=false;$("next").textContent=idx===TOTAL_Q-1?"SEE MY RESULT / 查看成绩":"NEXT / 下一题";',
  '}',
  'function nextQuestion(){if(!answered){submit();return}idx++;if(idx>=TOTAL_Q){showResult();return}render()}',
  'function showResult(){',
  ' stopTimer();$("game").classList.add("hidden");$("result").classList.remove("hidden");$("score").textContent=score+" / "+TOTAL_Q;',
  ' $("easyScore").textContent=breakdown.easy+"/10";$("hardScore").textContent=breakdown.hell+"/5";$("songScore").textContent=breakdown.song+"/6";',
  ' let r,m;if(score>=RANK_THRESHOLDS.legendary){r="LEGENDARY VIP";m="你是真正的 BIGBANG 行走百科！"}else if(score>=RANK_THRESHOLDS.super){r="SUPER VIP";m="资深 VIP，实力非常强！"}else if(score>=RANK_THRESHOLDS.trueVip){r="TRUE VIP";m="你对 BIGBANG 很熟悉！"}else if(score>=RANK_THRESHOLDS.rising){r="RISING VIP";m="不错哦，再挑战一次！"}else{r="BABY VIP";m="继续补课，下次成为真正 VIP！"}',
  ' $("rank").textContent=r;$("message").textContent=m;',
  '}',
  '$("next").addEventListener("click",()=>{if(!answered)submit();else nextQuestion()});',
  ''
].join('\n');

html = html.slice(0, logicStart) + newLogic + html.slice(scriptEnd);
fs.writeFileSync(htmlPath, html);

const leaks = [];
if (/ · \$\{?current\.difficulty|current\.difficulty|" \+ current\.difficulty/.test(html)) leaks.push('difficulty in UI concat');
if (html.includes('current.section):') || html.includes('+current.section')) leaks.push('section shown');
if ((html.match(/ \/ 20/g) || []).length) leaks.push('remaining / 20');
console.log(JSON.stringify({
  ok: true,
  totalQ: html.includes('TOTAL_Q=21'),
  ranks: html.includes('legendary:19'),
  maxPlays: html.includes('maxPlays=3'),
  file2: JSON.stringify(bank[0].sections).includes('file2'),
  leaks,
  count21: (html.match(/ \/ 21|TOTAL_Q/g) || []).length
}, null, 2));
