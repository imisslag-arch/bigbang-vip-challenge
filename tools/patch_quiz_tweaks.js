/**
 * 1) Crown Bong -> Bang Bong in quiz
 * 2) Last three song questions: 2 plays
 * 3) Prize copy: FOC phone rental
 */
const fs = require("fs");
const path = require("path");
const file = path.join(__dirname, "..", "index.html");
let html = fs.readFileSync(file, "utf8");

// 1) Crown Bong -> Bang Bong
const bankMatch = html.match(/const BANK=(\{.*?\});/);
if (!bankMatch) throw new Error("BANK not found");
const BANK = eval("(" + bankMatch[1] + ")");
const q = BANK.easy.find((x) => x.id === "e11");
if (!q) throw new Error("e11 not found");
q.answerEn = "Bang Bong";
q.answerZh = "Bang Bong";
q.aliases = [
  "bang bong",
  "bangbong",
  "皇冠灯",
  "皇冠棒",
  "crown bong",
  "crown lightstick",
];
q.options[0] = { zh: "Bang Bong", en: "Bang Bong" };
html = html.replace(bankMatch[0], "const BANK=" + JSON.stringify(BANK) + ";");

// 2) last two song questions get +1 listen
const oldPlays =
  "if(i<=2){playSeconds=5;file=files.file5;maxPlays=3}\n" +
  "    else if(i<=4){playSeconds=3;file=files.file3;maxPlays=1}\n" +
  "    else{playSeconds=2;file=files.file2;maxPlays=1}";
const newPlays =
  "if(i<=2){playSeconds=5;file=files.file5;maxPlays=3}\n" +
  "    else if(i<=3){playSeconds=3;file=files.file3;maxPlays=1}\n" +
  "    else if(i===4){playSeconds=3;file=files.file3;maxPlays=2}\n" +
  "    else{playSeconds=2;file=files.file2;maxPlays=2}";
if (!html.includes(oldPlays)) throw new Error("play logic not found");
html = html.split(oldPlays).join(newPlays);

const oldNote =
  "猜歌前三题可重听最多 3 次；之后片段更短。每局歌曲不重复。";
const newNote =
  "猜歌前三题可重听最多 3 次；最后两题可多听 1 次。每局歌曲不重复。";
if (!html.includes(oldNote)) throw new Error("home note not found");
html = html.split(oldNote).join(newNote);

// 3) FOC phone rental
const prizeEnOld =
  "Winner gets a free sponsored rent vivo X500 Pro Max during BIGBANG concerts!";
const prizeEnNew =
  "Winner gets FOC phone rental — vivo X500 Pro Max during BIGBANG concerts!";
const prizeZhOld = "冠军可获演唱会期间 vivo X500 Pro Max 免费赞助租借";
const prizeZhNew =
  "冠军可获演唱会期间 vivo X500 Pro Max FOC phone rental（免费手机租借）";
const prizeSubOld =
  "演唱会期间免费租借 vivo X500 Pro Max · Powered by YEW'S SPACE Camera Rental";
const prizeSubNew =
  "FOC phone rental · 演唱会期间免费手机租借 vivo X500 Pro Max · Powered by YEW'S SPACE Camera Rental";
const shareOld = "WIN free sponsored rent of a vivo X500 Pro Max";
const shareNew = "WIN FOC phone rental of a vivo X500 Pro Max";

if (!html.includes(prizeEnOld)) throw new Error("prizeEn old not found");
html = html.split(prizeEnOld).join(prizeEnNew);
html = html.split(prizeZhOld).join(prizeZhNew);
html = html.split(prizeSubOld).join(prizeSubNew);
html = html.split(shareOld).join(shareNew);

fs.writeFileSync(file, html);

const bankBlob = html.match(/const BANK=\{.*?\}/)[0];
console.log(
  JSON.stringify(
    {
      bangBong: /Bang Bong/.test(bankBlob),
      crownGoneInBank: !/Crown Bong/.test(bankBlob),
      maxPlays2: html.includes("maxPlays=2"),
      focCount: (html.match(/FOC phone rental/g) || []).length,
      note: html.includes("最后两题可多听 1 次"),
    },
    null,
    2
  )
);
