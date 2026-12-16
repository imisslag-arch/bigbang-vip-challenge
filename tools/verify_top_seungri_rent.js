const fs = require("fs");
const path = require("path");
const h = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const m = h.match(/const BANK=(\{.*?\});/);
const B = eval("(" + m[1] + ")");
const re = /胜利|Seungri|T\.O\.P|\bTOP\b|崔胜铉|Choi Seung/i;
const hits = [...B.easy, ...B.hard].filter((q) => re.test(JSON.stringify(q)));
const titles = [...h.matchAll(/prize-title">([^<]+)/g)].map((x) => x[1]);
const share = h.includes("WIN free sponsored rent of a vivo X500 Pro Max");
const prizeEn = h.includes(
  "Winner gets a free sponsored rent vivo X500 Pro Max during BIGBANG concerts!"
);
console.log(
  JSON.stringify(
    {
      easy: B.easy.length,
      hard: B.hard.length,
      leftoverIds: hits.map((q) => q.id),
      titles,
      prizeEn,
      share,
      removedIdsGone: ["e6", "e19", "e21", "e27", "h24", "h25"].every(
        (id) => ![...B.easy, ...B.hard].some((q) => q.id === id)
      ),
    },
    null,
    2
  )
);
