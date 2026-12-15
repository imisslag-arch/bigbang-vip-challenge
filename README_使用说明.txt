BIGBANG VIP QUIZ - 使用说明

文件内容：
- index.html：Quiz 网页 App
- audio/5s + audio/3s + audio/2s：已批准猜歌片段
- start_server.bat：Windows 一键启动本地服务器

电脑启动：
1. 将整个文件夹解压。
2. 电脑需要安装 Node.js。
3. 双击 start_server.bat。
4. 电脑浏览器会打开 http://localhost:8000

每局结构（共 21 题）：
- 10 Easy 选择题
- 5 Hell 选择题
- 6 猜歌题（同局不重复歌曲）
  · 猜歌 1–3：5 秒片段，最多播放 3 次，答题限时 30 秒
  · 猜歌 4–5：3 秒片段
  · 猜歌 6：2 秒片段

官方排名（满分 21，仅统计答对题）：
- NEW FAN：0–6
- REAL FAN：7–13
- SENIOR VIP：14–19
- TRUE VIP：20–21

结果页：
- 黑金主题成绩动画
- 分数明细：Easy MC / Hell MC / Guess The Song
- Share Story Card：生成 Instagram Stories 竖版卡片（1080×1920）
