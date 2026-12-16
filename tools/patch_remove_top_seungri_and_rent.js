/**
 * Remove Seungri / T.O.P focused quiz questions and clarify prize = free sponsored RENT.
 */
const fs = require("fs");
const path = require("path");
const file = path.join(__dirname, "..", "index.html");
let html = fs.readFileSync(file, "utf8");

const bankMatch = html.match(/const BANK=(\{.*?\});/);
if (!bankMatch) throw new Error("BANK not found");
const BANK = eval("(" + bankMatch[1] + ")");

const removeIds = new Set(["e6", "e19", "e21", "e27", "h24", "h25"]);
const before = { easy: BANK.easy.length, hard: BANK.hard.length };
BANK.easy = BANK.easy.filter((q) => !removeIds.has(q.id));
BANK.hard = BANK.hard.filter((q) => !removeIds.has(q.id));

const safePool = [
  { zh: "G-Dragon", en: "G-Dragon" },
  { zh: "太阳", en: "Taeyang" },
  { zh: "大声", en: "Daesung" },
  { zh: "VIP", en: "VIP" },
  { zh: "Bang Bong", en: "Bang Bong" },
];
const bad = /胜利|Seungri|seungri|T\.O\.P|\bTOP\b|崔胜铉|Choi Seung/i;

function scrubOptions(q) {
  const used = new Set(
    q.options.map((o) => ((o.en || "") + " " + (o.zh || "")).toLowerCase())
  );
  let changed = false;
  q.options = q.options.map((o, i) => {
    const blob = (o.en || "") + " " + (o.zh || "");
    if (!bad.test(blob) || i === q.correct) return o;
    const alt =
      safePool.find((s) => {
        const key = (s.en + " " + s.zh).toLowerCase();
        return !used.has(key) && !bad.test(key);
      }) || { zh: "BLUE", en: "Blue" };
    used.add((alt.en + " " + alt.zh).toLowerCase());
    changed = true;
    const letterMatch = /^([A-D]\.\s*)/i.exec(o.en || "");
    return {
      zh: alt.zh,
      en: letterMatch ? letterMatch[1] + alt.en : alt.en,
    };
  });
  return changed;
}

let scrubbed = 0;
[...BANK.easy, ...BANK.hard].forEach((q) => {
  if (scrubOptions(q)) scrubbed++;
});

const leftover = [...BANK.easy, ...BANK.hard].filter((q) =>
  /胜利|Seungri|T\.O\.P|\bTOP\b|崔胜铉/i.test(JSON.stringify(q))
);

html = html.replace(bankMatch[0], "const BANK=" + JSON.stringify(BANK) + ";");

const prizeEn =
  "Winner gets a free sponsored rent vivo X500 Pro Max during BIGBANG concerts!";
const prizeZh = "冠军可获演唱会期间 vivo X500 Pro Max 免费赞助租借";
const prizeSubHome =
  "演唱会期间免费租借 vivo X500 Pro Max · Powered by YEW'S SPACE Camera Rental";

html = html.split(
  "Winner gets a free sponsored vivo X500 Pro Max during BIGBANG concerts!"
).join(prizeEn);

html = html.split(
  "冠军可获 vivo X500 Pro Max 演唱会免费赞助机 · Powered by YEW'S SPACE Camera Rental"
).join(prizeSubHome);

html = html.split("冠军可获 vivo X500 Pro Max 演唱会免费赞助机").join(prizeZh);

html = html.replace(/prizeEn:"[^"]*"/, 'prizeEn:"' + prizeEn + '"');
html = html.replace(/prizeZh:"[^"]*"/, 'prizeZh:"' + prizeZh + '"');

html = html.split(
  "Score your way to TRUE VIP status and stand a chance to **WIN a vivo X500 Pro Max** for your next BIGBANG concert! 🎤\\n\\n"
).join(
  "Score your way to TRUE VIP status and stand a chance to **WIN free sponsored rent of a vivo X500 Pro Max** for your next BIGBANG concert! 🎤\\n\\n"
);

fs.writeFileSync(file, html);

console.log(
  JSON.stringify(
    {
      removedEasy: before.easy - BANK.easy.length,
      removedHard: before.hard - BANK.hard.length,
      easyLeft: BANK.easy.length,
      hardLeft: BANK.hard.length,
      scrubbed,
      leftover: leftover.map((q) => q.id),
      prizeEn: html.includes(prizeEn),
      prizeZh: html.includes(prizeZh),
      shareRent: html.includes("WIN free sponsored rent"),
    },
    null,
    2
  )
);
