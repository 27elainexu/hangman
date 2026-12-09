"use strict";

function randomWord(words) {
  return words[Math.floor(Math.random() * words.length)];
}

function randomPhrase(words,weights=[0,1,1,1]) {
  let draw = Math.random()*weights.reduce((a,b) => a+b,0);
  const length = 1+weights.findIndex(w => (draw -= w) < 0);
  return Array.from({length}, () => randomWord(words)).join(" ");
}

function wordPool(index, length) {
  if (length === null) return [...index.values()].flat();
  const pool = index.get(length);
  if (!pool?.length) throw Error("The dictionary has no word with " + length + " characters.");
  return pool;
}

// Condition independent word draws and the configured word-count prior on
// the requested total length. Cache suffix probabilities for the whole batch.
function phraseGenerator(index, weights, length, wordCount = null) {
  if (wordCount !== null) {
    weights = Array.from({length:wordCount},(_,i) => Number(i+1 === wordCount));
  }
  if (length === null) {
    const words = wordPool(index,null);
    return () => randomPhrase(words,weights);
  }
  const size = [...index.values()].reduce((sum,words) => sum+words.length,0);
  const cache = new Map();
  function mass(count, letters) {
    if (count === 0) return Number(letters === 0);
    if (letters < count) return 0;
    const key = count + "/" + letters;
    if (!cache.has(key)) {
      let sum = 0;
      for (const [n,words] of index) sum += words.length/size * mass(count-1,letters-n);
      cache.set(key,sum);
    }
    return cache.get(key);
  }
  function draw(choices) {
    let ticket = Math.random()*choices.reduce((sum,item) => sum+item.weight,0);
    return (choices.find(item => (ticket -= item.weight) < 0) ?? choices.at(-1)).value;
  }
  const counts = weights.map((weight,i) => ({
    value:i+1, weight:weight*mass(i+1,length-i)
  })).filter(item => item.weight>0);
  if (!counts.length) throw Error("No target of " + length + " characters fits this dictionary and the word-count settings.");
  return () => {
    let count = draw(counts);
    let letters = length-count+1;
    const phrase = [];
    while (count>0) {
      const choices = [];
      for (const [n,words] of index) {
        const weight = words.length/size * mass(count-1,letters-n);
        if (weight>0) choices.push({value:n,weight});
      }
      const n = draw(choices);
      phrase.push(randomWord(index.get(n)));
      letters -= n;
      count--;
    }
    return phrase.join(" ");
  };
}

function indexWords(words) {
  const index = new Map();
  for (const entry of words) {
    const word = entry.toUpperCase();
    if (!index.has(word.length)) index.set(word.length, []);
    index.get(word.length).push(word);
  }
  return index;
}

const ASSIGNMENT_COSTS = {consonant:1, vowel:2, space:1, correct:1, wrong:3, perBlank:true};
const FLAT_COSTS = {consonant:1, vowel:1, space:1, correct:1, wrong:1, perBlank:false};

function characterCost(letter, costs) {
  if (letter === " ") return costs.space;
  return "AEIOU".includes(letter) ? costs.vowel : costs.consonant;
}

class HangmanRound {
  constructor(length, strategy, secret = null, rules = {}) {
    this.rules = {solverCosts:ASSIGNMENT_COSTS, judgeCosts:ASSIGNMENT_COSTS, allowLie:true, allowRefusal:true, solverLie:0.1, judgeLie:0.1, solverRefusal:0.1, judgeRefusal:0.1, maxLies:1, maxRefusals:1, depth:2, width:2, spaceFirst:true, wordWeights:[1,1,1,1], ...rules};
    this.board = Array(length).fill(null);
    this.strategy = strategy;
    this.secret = secret;
    this.asked = new Set();
    this.history = [];
    this.cost = 0;
  }

  get blanks() { return this.board.filter(c => c === null).length; }

  get active() {
    return !this.history.some(h => h.type === "phrase" && h.reply === "Correct");
  }

  next(index) {
    if (!this.active) return null;
    if (this.rules.spaceFirst && this.board.length >= 5 && !this.asked.has(" ")) return " ";
    if (!this.blanks && this.strategy !== "exact") {
      if (this.trackInsights) phraseBelief(this,index,1);
      const phrase = this.board.join("");
      if (!this.history.some(h => h.type === "phrase" && h.query === phrase)) return {phrase};
    }
    return bayesianQuery(this, index);
  }

  record(type, query, reply, cost, positions) {
    this.cost += cost;
    this.history.push({type, query, reply, cost, positions, progress:this.board.map(c => c === " " ? "␣" : c?.toLowerCase() ?? "_").join(""), total:this.cost});
  }

  get refusalCount() { return this.history.filter(h => h.type === "refusal").length; }
  get refusalUsed() { return this.refusalCount >= this.rules.maxRefusals; }

  refuse(query) {
    if (!this.rules.allowRefusal) throw Error("Refusals are disabled for this round.");
    if (!this.active || !query || this.refusalUsed) throw Error("The refusal allowance has been used.");
    const phrase = typeof query !== "string";
    const cost = phrase ? this.rules.judgeCosts.correct : characterCost(query, this.rules.judgeCosts);
    this.record("refusal", phrase ? query.phrase : query, "I refuse to answer", cost);
    this.history.at(-1).refusedPhrase = phrase;
  }

  character(c, positions) {
    if (!this.active || !/^[A-Z ]$/.test(c)) throw Error("Choose one character in an active round.");
    const repeated = this.asked.has(c);
    const sorted = [...positions].sort((a,b) => a-b);
    if (new Set(positions).size !== positions.length ||
        positions.some(p => !Number.isInteger(p) || p < 1 || p > this.board.length ||
          (this.board[p-1] !== null && this.board[p-1] !== c))) {
      throw Error("Use distinct positions that agree with letters already revealed.");
    }
    const previous = repeated ? this.history.filter(h => h.type === "character" && h.query === c) : [];
    const hit = previous.find(h => h.positions.length);
    if ((c === " " && previous.length && previous[0].positions.join() !== sorted.join()) ||
        (hit && sorted.length && hit.positions.join() !== sorted.join())) {
      throw Error("Reported positions must include every occurrence. Only an absent reply can be a lie.");
    }
    // An absent report never erases a confirmed hit. Once a letter is known
    // to occur, each absent reply for it accounts for one lie across the phrase.
    const known = new Set(this.board);
    if (sorted.length) known.add(c);
    const previousLies = this.history.filter(h => h.type === "character" &&
      !h.positions.length && known.has(h.query)).length;
    if (previousLies + Number(!sorted.length && known.has(c)) > (this.rules.allowLie ? this.rules.maxLies : 0)) {
      throw Error("These replies exceed the number of lies allowed for this round.");
    }
    for (const p of positions) this.board[p-1] = c;
    this.asked.add(c);
    this.record("character", c, positions.length ? "Positions " + sorted.join(", ") : "Absent", characterCost(c, this.rules.judgeCosts), sorted);
  }

  phrase(query, correct) {
    if (!this.active || !/^[A-Z ]+$/.test(query) || !query.trim()) throw Error("Enter a word or phrase using letters and spaces.");
    if (correct) {
      let lies = 0;
      if (query.length !== this.board.length) throw Error("Check the total character count.");
      for (const h of this.history.filter(turn => turn.type === "character")) {
        const actual = [...query].flatMap((letter,i) => letter === h.query ? [i+1] : []);
        if (actual.join() === h.positions.join()) continue;
        if (h.query === " " || h.positions.length || ++lies > (this.rules.allowLie ? this.rules.maxLies : 0)) {
          throw Error("That answer conflicts with the confirmed positions or the lie allowance.");
        }
      }
    }
    const costs = this.rules.judgeCosts;
    const cost = correct ? costs.correct : costs.wrong * (costs.perBlank ? this.blanks : 1);
    if (correct) this.board = [...query];
    this.record("phrase", query, correct ? "Correct" : "Incorrect", cost);
  }
}

// Refusal is drawn first. An answered query can consume a lie only on a true letter hit.
function simulateReply(round, query) {
  if (round.rules.allowRefusal && !round.refusalUsed && Math.random() < round.rules.judgeRefusal) {
    round.refuse(query);
    return;
  }
  if (query.phrase) {
    round.phrase(query.phrase, query.phrase === round.secret);
    return;
  }
  const positions = [];
  [...round.secret].forEach((letter, i) => { if (letter === query) positions.push(i + 1); });
  if (round.rules.allowLie && query !== " " && positions.length &&
      (round.judgeLies ?? 0) < round.rules.maxLies && Math.random() < round.rules.judgeLie) {
    round.judgeLies = (round.judgeLies ?? 0)+1;
    positions.length = 0;
  }
  round.character(query, positions);
}
