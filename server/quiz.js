"use strict";

const fs = require("fs");
const path = require("path");
const { easy, hard } = require("./mc-bank");
const SONG_BANK = require("../audio/song_bank.json");

const TOTAL_Q = 10;
const BANK = { easy, hard };
const RANK_NAMES = ["NEW FAN", "REAL FAN", "SENIOR VIP", "TRUE VIP"];

function shuffle(list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function norm(value) {
  return String(value || "").toLowerCase().normalize("NFKC").replace(/[\s\p{P}\p{S}]/gu, "").replace(/[\u200b-\u200f]/g, "");
}

function rankFor(score) {
  const n = Math.max(0, Math.min(TOTAL_Q, Number(score) || 0));
  if (n >= 9) return { id: "true", title: "TRUE VIP", score: n };
  if (n >= 7) return { id: "senior", title: "SENIOR VIP", score: n };
  if (n >= 4) return { id: "real", title: "REAL FAN", score: n };
  return { id: "new", title: "NEW FAN", score: n };
}

function buildWarmup() {
  const ids = ["E01", "E02", "E03", "E04", "E05"];
  const questions = ids.map((id) => {
    const question = BANK.easy.find((item) => item.id === id);
    if (!question) throw new Error("Missing warm-up question " + id);
    return Object.assign({}, question, { phase: "easy", type: "mc" });
  });
  const song = SONG_BANK.find((item) => item.songId === "bang_bang_bang" && item.difficulty === "EASY");
  if (!song) throw new Error("Missing warm-up song bang_bang_bang");
  const file = song.sections && song.sections.C1 && song.sections.C1.file3;
  if (!file || !fs.existsSync(path.join(__dirname, "..", file))) throw new Error("Missing warm-up audio " + file);
  questions.push({
    id: song.songId,
    songId: song.songId,
    title: song.title,
    aliases: song.aliases || [],
    difficulty: song.difficulty,
    section: "C1",
    playSeconds: 3,
    file,
    maxPlays: 3,
    playsUsed: 0,
    phase: "song",
    type: "song",
    songLevel: "easy"
  });
  return questions;
}

function formatElapsed(totalSeconds) {
  const total = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
}

function takeSongs(difficulty, count) {
  const pool = SONG_BANK.filter((song) => song.difficulty === difficulty);
  if (pool.length < count) {
    throw new Error("Not enough " + difficulty + " songs with approved clips. Need " + count + ", found " + pool.length + ".");
  }
  return shuffle(pool).slice(0, count);
}

function songQuestion(song, rules) {
  const section = Math.random() < 0.5 ? "C1" : "C2";
  const files = song.sections && song.sections[section];
  const file = files && files[rules.fileKey];
  if (!file) throw new Error("Missing " + rules.fileKey + " for " + song.songId + " " + section);
  const full = path.join(__dirname, "..", file);
  if (!fs.existsSync(full)) throw new Error("Missing audio file " + file);
  return {
    id: song.songId,
    songId: song.songId,
    title: song.title,
    aliases: song.aliases || [],
    difficulty: song.difficulty,
    section,
    playSeconds: rules.playSeconds,
    file,
    maxPlays: rules.maxPlays,
    playsUsed: 0,
    phase: "song",
    type: "song",
    songLevel: rules.level
  };
}

function buildRound() {
  if (BANK.easy.length < 15 || BANK.hard.length < 15) throw new Error("The MC bank must contain 15 easy and 15 hard questions.");
  const easyQuestions = shuffle(BANK.easy).slice(0, 2).map((question) => Object.assign({}, question, { phase: "easy", type: "mc" }));
  const hardQuestions = shuffle(BANK.hard).slice(0, 3).map((question) => Object.assign({}, question, { phase: "hard", type: "mc" }));
  const easySongs = takeSongs("EASY", 3).map((song) => songQuestion(song, { fileKey: "file3", playSeconds: 3, maxPlays: 3, level: "easy" }));
  const hardSongs = takeSongs("HARD", 2).map((song) => songQuestion(song, { fileKey: "file2", playSeconds: 2, maxPlays: 2, level: "hard" }));
  const round = easyQuestions.concat(hardQuestions, easySongs, hardSongs);
  const mcIds = round.filter((question) => question.type === "mc").map((question) => question.id);
  const songIds = round.filter((question) => question.type === "song").map((question) => question.songId);
  if (round.length !== TOTAL_Q || new Set(mcIds).size !== 5 || new Set(songIds).size !== 5) {
    throw new Error("A game selected a duplicate question or song.");
  }
  return round;
}

function selectionOf(round) {
  return {
    mcIds: round.filter((question) => question.type === "mc").map((question) => question.id),
    songIds: round.filter((question) => question.type === "song").map((question) => question.songId)
  };
}

function toPublicQuestion(question) {
  if (question.type === "song") {
    return {
      phase: "song",
      type: "song",
      file: question.file,
      playSeconds: question.playSeconds,
      maxPlays: question.maxPlays,
      playsUsed: question.playsUsed || 0
    };
  }
  return {
    id: question.id,
    phase: question.phase,
    type: "mc",
    zh: question.zh,
    en: question.en,
    options: (question.options || []).map((option) => ({ zh: option.zh, en: option.en }))
  };
}

function gradeAnswer(question, payload) {
  if (!question) return { ok: false, correctText: "" };
  if (question.type === "mc") {
    const choice = Number(payload && payload.choice);
    const option = question.options[question.correct] || {};
    return {
      ok: choice === question.correct,
      correctIndex: question.correct,
      correctText: (option.zh || "") + " / " + (option.en || "")
    };
  }
  const value = norm(payload && payload.text);
  const accepted = [question.title].concat(question.aliases || []);
  return {
    ok: accepted.some((item) => norm(item) === value && value.length > 0),
    correctText: question.title
  };
}

function scoreRound(round, answers) {
  const breakdown = { easy: 0, hard: 0, song: 0 };
  round.forEach((question, index) => {
    const saved = answers[index];
    if (saved && saved.ok) breakdown[question.phase] += 1;
  });
  const score = breakdown.easy + breakdown.hard + breakdown.song;
  return { score, breakdown, rank: rankFor(score) };
}

module.exports = {
  TOTAL_Q,
  BANK,
  SONG_BANK,
  RANK_NAMES,
  buildRound,
  buildWarmup,
  selectionOf,
  toPublicQuestion,
  gradeAnswer,
  scoreRound,
  rankFor,
  formatElapsed
};
