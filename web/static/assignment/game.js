"use strict";

const ORDER = "ETAOINSHRDLCUMWFGYPBVKJXQZ";
function indexWords(words) {
  const index = new Map();
  for (const entry of words) {
    const word = entry.toUpperCase();
    if (!index.has(word.length)) index.set(word.length, []);
    index.get(word.length).push(word);
  }
  return index;
}

class AssignmentRound {
  constructor(length, strategy, secret = null) {
    this.board = Array(length).fill(null);
    this.strategy = strategy;
    this.secret = secret;
    this.asked = new Set();
    this.history = [];
    this.cost = 0;
  }

  get blanks() { return this.board.filter(c => c === null).length; }

  next(index) {
    if (!this.blanks) return null;
    if (!this.asked.has(" ")) return " ";
    const available = [...ORDER].filter(c => !this.asked.has(c));
    if (this.strategy === "dummy") return available[0];

    // Once spaces are known, each unfinished word has its own positional constraints.
    const patterns = this.board.map(c => c ?? "_").join("").split(" ").filter(p => p.includes("_"));
    const candidates = new Set();
    const rejected = new Set(this.history.filter(h => h.type === "phrase").map(h => h.query));
    for (const pattern of new Set(patterns)) {
      for (const word of index.get(pattern.length) ?? []) {
        if (pattern.length === this.board.length && rejected.has(word)) continue;
        if ([...word].every((c, i) => pattern[i] === c || (pattern[i] === "_" && !this.asked.has(c)))) {
          candidates.add(word);
        }
      }
    }
    const votes = new Map(available.map(c => [c, 0]));
    for (const word of candidates) {
      for (const c of new Set(word)) {
        if (votes.has(c)) votes.set(c, votes.get(c) + 1);
      }
    }
    return available.reduce((best, c) => votes.get(c) > votes.get(best) ? c : best);
  }

  record(type, query, reply, cost) {
    this.cost += cost;
    this.history.push({type, query, reply, cost, total:this.cost});
  }

  character(c, positions) {
    if (!this.blanks || this.asked.has(c) || !/^[A-Z ]$/.test(c)) throw Error("Choose a fresh character.");
    if (new Set(positions).size !== positions.length ||
        positions.some(p => !Number.isInteger(p) || p < 1 || p > this.board.length || this.board[p-1] !== null))
      throw Error("Use each covered position once, counting from 1.");
    if (this.asked.size === 26 && positions.length !== this.blanks)
      throw Error("This is the last character. Check the positions or start a new round.");
    for (const p of positions) this.board[p-1] = c;
    this.asked.add(c);
    this.record("character", c, positions.length ? "Positions " + [...positions].sort((a,b)=>a-b).join(", ") : "Absent", "AEIOU".includes(c) ? 2 : 1);
  }

  phrase(query, correct) {
    if (!this.blanks || !/^[A-Z ]+$/.test(query) || !query.trim()) throw Error("Enter a word or phrase using letters and spaces.");
    if (correct && (query.length !== this.board.length || [...query].some((c,i) =>
      this.board[i] !== null ? this.board[i] !== c : this.asked.has(c))))
      throw Error("That answer conflicts with the board or a previous reply.");
    const cost = correct ? 1 : 3 * this.blanks;
    if (correct) this.board = [...query];
    this.record("phrase", query, correct ? "Correct" : "Incorrect", cost);
  }
}
