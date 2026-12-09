/**
 * Route every policy through the same Bayesian phrase belief. Greedy policies
 * use up to 1,024 sampled phrases. Tree searches use smaller samples to bound
 * browser work. Exact search requires a complete candidate pool.
 */
"use strict";

function bayesianQuery(round,index) {
  const policy = round.strategy;
  const large = ["fixed-frequency","better-frequency","entropy","reduction"].includes(policy);
  const limit = policy === "exact" ? 8 : large ? 1024 : 40;
  const s = phraseBelief(round,index,limit);
  if (!s.rows.length) {
    round.notice = "No supported dictionary phrase.";
    if (policy === "exact") return null;
    const retry = alphabetActions.find(c => {
      if (round.board.includes(c)) return false;
      const asked = round.history.filter(h => h.type === "character" && h.query === c).length;
      return asked <= (c !== " " && round.rules.allowLie ? round.rules.maxLies : 0);
    });
    return retry ?? null;
  }
  if (policy === "exact" && (!s.complete || s.rows.length > 8)) { round.notice = exactLimit; return null; }
  round.notice = "";
  let a;
  if (s.complete && s.rows.length === 1 && policy !== "exact") a = likelyPhrase(s);
  else if (policy === "random") {
    const letters = alphabetActions.filter(c => c !== " " && !round.asked.has(c));
    a = randomWord(letters) ?? likelyPhrase(s);
  } else if (policy === "largest-number-of-groups") {
    const ranked = alphabetActions.filter(c => !s.board.includes(c)).map(c => ({c,
      groups:new Set(s.rows.map(r => [...r.text].map(x => x === c ? c : "_").join(""))).size}));
    const best = ranked.sort((a,b) => b.groups-a.groups)[0];
    a = best?.groups > 1 ? best.c : likelyPhrase(s);
  } else if (policy === "fixed-frequency") a = nextFrequencyLetter(alphabetActions.filter(c => !round.asked.has(c))) ?? likelyPhrase(s);
  else if (["better-frequency","entropy","reduction"].includes(policy)) {
    a = greedyAction(s,{"better-frequency":"frequency",reduction:"reduction"}[policy]);
  } else if (["layer-info","layer-cost","pruned","exact"].includes(policy)) {
    try { a = plannedAction(s,policy); }
    catch (error) {
      if (error.message !== exactLimit) throw error;
      round.notice = exactLimit;
      return null;
    }
  } else {
    throw Error("Unknown strategy " + policy);
  }
  return a?.startsWith("!") ? {phrase:a.slice(1)} : a;
}
