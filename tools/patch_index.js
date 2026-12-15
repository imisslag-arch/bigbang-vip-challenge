const fs = require('fs');
const htmlPath = 'G:/download/bigbnag-vip-main/bigbnag-vip-main/index.html';
let html = fs.readFileSync(htmlPath, 'utf8');
const bank = JSON.parse(fs.readFileSync('G:/download/bigbnag-vip-main/bigbnag-vip-main/audio/song_bank.json', 'utf8'));

html = html.replace(
  '<div class="stats"><div class="stat"><b>10</b><span>EASY · 15 SEC</span></div><div class="stat"><b>5</b><span>HELL · 25 SEC</span></div><div class="stat"><b>5</b><span>GUESS SONG · 5 SEC</span></div></div>',
  '<div class="stats"><div class="stat"><b>10</b><span>EASY MC</span></div><div class="stat"><b>5</b><span>HELL MC</span></div><div class="stat"><b>5</b><span>SONG · E/M/H</span></div></div>'
);
html = html.replace(
  '<p class="note">简单题 10 题、地狱题 5 题、猜歌 5 首。猜歌片段每首播放 5 秒。歌曲音频文件需放入网站 audio 文件夹。</p>',
  '<p class="note">简单题 10 题、地狱题 5 题、猜歌 5 首（每局随机：2 Easy · 2 Medium · 1 Hard，不重复歌曲）。Easy/Medium 播放 5 秒；Hard 播放已批准的 3 秒片段。</p>'
);
html = html.replace(
  '<img src="assets/yew-space-logo.webp" alt="YEW SPACE" class="brandlogo">',
  '<img src="assets/yew-space-logo.webp" alt="YEW SPACE" class="brandlogo" onerror="this.style.display=\'none\'">'
);
html = html.replace(
  '<div id="songArea" class="hidden"><div class="songdisc">♫</div><p class="sub">听清楚了吗？片段只有 5 秒！</p><audio id="songAudio" preload="auto"></audio><button id="playSong" class="btn secondary" type="button">PLAY 5-SECOND CLIP</button><input id="songInput" class="answer" autocomplete="off" placeholder="输入歌名 / Enter song title"><p class="note">每首歌曲只播放 5 秒，之后提交答案。</p></div>',
  '<div id="songArea" class="hidden"><div class="songdisc">♫</div><p class="sub" id="songHint">听清楚了吗？片段时间有限！</p><audio id="songAudio" preload="auto"></audio><button id="playSong" class="btn secondary" type="button">PLAY CLIP</button><input id="songInput" class="answer" autocomplete="off" placeholder="输入歌名 / Enter song title"><p class="note" id="songNote">每首只可播放一次，之后提交答案。</p></div>'
);

const songBankJs = 'const SONG_BANK=' + JSON.stringify(bank) + ';';
const newLogic = `${songBankJs}
function pickSongRound(){
  const buckets={EASY:[],MEDIUM:[],HARD:[]};
  SONG_BANK.forEach(s=>buckets[s.difficulty].push(s));
  const take=(arr,n)=>shuffle(arr).slice(0,n);
  const chosen=[...take(buckets.EASY,2),...take(buckets.MEDIUM,2),...take(buckets.HARD,1)];
  const ids=new Set();
  return shuffle(chosen).map(s=>{
    if(ids.has(s.songId)) throw new Error('Duplicate song in round: '+s.songId);
    ids.add(s.songId);
    const section=Math.random()<0.5?'C1':'C2';
    const files=s.sections[section];
    const playSeconds=s.difficulty==='HARD'?3:5;
    const file=playSeconds===3?files.file3:files.file5;
    return {songId:s.songId,title:s.title,aliases:s.aliases,difficulty:s.difficulty,section,playSeconds,file,phase:'song',type:'song'};
  });
}`;

const oldSongsStart = html.indexOf('const SONGS=[');
const oldSongsEnd = html.indexOf('];', oldSongsStart) + 2;
if (oldSongsStart < 0 || oldSongsEnd < 2) throw new Error('SONGS block not found');
html = html.slice(0, oldSongsStart) + newLogic + html.slice(oldSongsEnd);

html = html.replace(
  ' const songs=SONGS.map(q=>({...q,phase:"song",type:"song"}));\n rounds=[...easy,...hell,...songs];',
  ' const songs=pickSongRound();\n rounds=[...easy,...hell,...songs];'
);

html = html.replace(
  '$("qzh").textContent=current.type==="song"?"听 5 秒片段，猜出歌曲名称！ · "+current.difficulty:current.zh;$("qen").textContent=current.type==="song"?"Listen to the 5-second clip and guess the song.":current.en;',
  '$("qzh").textContent=current.type==="song"?("听 "+current.playSeconds+" 秒片段，猜出歌曲名称！ · "+current.difficulty+" · "+current.section):current.zh;$("qen").textContent=current.type==="song"?("Listen to the "+current.playSeconds+"-second clip and guess the song."):current.en;'
);

const oldElse = `}else{
  $("songInput").value="";$("songInput").oninput=()=>{$("next").disabled=!$("songInput").value.trim()};
  const audio=$("songAudio");audio.pause();audio.src=current.file;audio.currentTime=0;
  $("playSong").disabled=false;$("playSong").textContent="PLAY ONCE · 5 SEC";$("playSong").onclick=()=>playSongClip();
  $("songInput").onkeydown=e=>{if(e.key==="Enter"&&!$("next").disabled)$("next").click()};
  startTimer(15);
 }
}`;
const newElse = `}else{
  $("songInput").value="";$("songInput").oninput=()=>{$("next").disabled=!$("songInput").value.trim()};
  const audio=$("songAudio");audio.pause();audio.removeAttribute("src");audio.src=current.file;audio.load();audio.currentTime=0;
  const sec=current.playSeconds;
  $("songHint").textContent="听清楚了吗？片段只有 "+sec+" 秒！";
  $("songNote").textContent="每首歌曲只播放 "+sec+" 秒（"+current.difficulty+"），之后提交答案。";
  $("playSong").disabled=false;$("playSong").textContent="PLAY ONCE · "+sec+" SEC";$("playSong").onclick=()=>playSongClip();
  $("songInput").onkeydown=e=>{if(e.key==="Enter"&&!$("next").disabled)$("next").click()};
  startTimer(15);
 }
}`;
if (!html.includes(oldElse)) throw new Error('song else-branch not found');
html = html.replace(oldElse, newElse);

const oldPlay = `function playSongClip(){
 const audio=$("songAudio");audio.currentTime=0;audio.play().then(()=>{$("playSong").textContent="PLAYING…";$("playSong").disabled=true;document.querySelector(".songdisc").classList.add("playing");audioTimer=setTimeout(()=>{audio.pause();audio.currentTime=0;$("playSong").textContent="CLIP FINISHED";document.querySelector(".songdisc").classList.remove("playing")},5000)}).catch(()=>{alert("歌曲音频还未放入网站。请把 5 段合法取得的 5 秒音频放入 audio 文件夹，并命名 song1.mp3 至 song5.mp3。")});
}`;
const newPlay = `function playSongClip(){
 const audio=$("songAudio");const sec=current.playSeconds||5;audio.currentTime=0;audio.play().then(()=>{$("playSong").textContent="PLAYING…";$("playSong").disabled=true;document.querySelector(".songdisc").classList.add("playing");if(audioTimer)clearTimeout(audioTimer);audioTimer=setTimeout(()=>{audio.pause();audio.currentTime=0;$("playSong").textContent="CLIP FINISHED";document.querySelector(".songdisc").classList.remove("playing")},sec*1000)}).catch(err=>{console.error(err);alert("无法播放音频："+current.file+"。请确认 audio/5s 与 audio/3s 已生成。")});
}`;
if (!html.includes(oldPlay)) throw new Error('playSongClip not found');
html = html.replace(oldPlay, newPlay);

fs.writeFileSync(htmlPath, html);
console.log('index.html updated');
console.log('SONG_BANK', html.includes('const SONG_BANK='));
console.log('pickSongRound', html.includes('function pickSongRound'));
console.log('old SONGS gone', !html.includes('const SONGS=['));
console.log('songs=', bank.length);
