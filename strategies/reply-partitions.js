/**
 * Predict the full position reply for each hidden phrase and possible budget.
 * Score letters by occurrence probability, mutual information, or reduction
 * in effective support. All three rankings use the solver’s configured costs.
 */
"use strict";

const alphabetActions = [...LETTER_FREQUENCY_ORDER, " "];
const entropyOf = rows => rows.reduce((h,r) => h-r.w*Math.log2(r.w),0);
const effectiveCount = rows => 1/rows.reduce((s,r) => s+r.w*r.w,0);
const exactLimit = "Exact search exceeds the browser budget. Try a smaller experiment dictionary or choose another strategy.";

function outcomes(state, action) {
  const {rules,board} = state;
  const costs = rules.solverCosts;
  const phrase = action.startsWith("!");
  const price = phrase ? costs.correct : characterCost(action,costs);
  const refusal = rules.allowRefusal && state.refused < rules.maxRefusals ? rules.solverRefusal : 0;
  const branches = new Map();
  function put(key,row,prob,used) {
    if (!prob) return;
    const w = row.w*prob;
    if (!branches.has(key)) branches.set(key,{key,mass:0,rows:[]});
    const b = branches.get(key);
    b.mass += w;
    b.rows.push({...row,w,used});
    if (b.prob === undefined) b.prob = prob;
    else if (b.prob !== prob) b.prob = null;
  }
  for (const row of state.rows) {
    put("refuse",row,refusal,row.used);
    const w = 1-refusal;
    if (phrase) {
      put(row.text === action.slice(1) ? "correct" : "wrong",row,w,row.used);
      continue;
    }
    const pattern = [...row.text].map(c => c === action ? c : "_").join("");
    const lie = rules.allowLie && action !== " " && row.used < rules.maxLies && row.text.includes(action) ? rules.solverLie : 0;
    put("_".repeat(board.length),row,w*lie,row.used+1);
    put(pattern,row,w*(1-lie),row.used);
  }
  for (const b of branches.values()) {
    b.cost = b.key === "wrong" ? costs.wrong*(costs.perBlank ? [...board].filter(c => c === "_").length : 1) : price;
    b.done = b.key === "correct";
    for (const r of b.rows) r.w /= b.mass;
    const reveal = !phrase && b.key !== "refuse";
    const nextBoard = reveal ? [...board].map((c,i) => b.key[i] === "_" ? c : b.key[i]).join("") : board;
    b.state = {...state,rows:b.rows,board:nextBoard,refused:state.refused + Number(b.key === "refuse")};
  }
  return [...branches.values()];
}

function rankedLetters(state, objective="information") {
  const measure = objective === "reduction" ? effectiveCount : entropyOf;
  const before = measure(state.rows);
  const ranked = [];
  for (const a of alphabetActions) {
    // A repeated confirmed hit can still identify a phrase if earlier replies
    // imply different remaining lie budgets. Frequency only seeks new reveals.
    if (state.board.includes(a) && (objective === "frequency" || !state.rules.allowLie ||
        !state.rows.some(r => r.used < state.rules.maxLies) ||
        !state.rows.some(r => r.used >= state.rules.maxLies))) continue;
    const hit = state.rows.reduce((sum,r) => sum+(r.text.includes(a) ? r.w : 0),0);
    if (!hit) continue;
    const cost = characterCost(a,state.rules.solverCosts);
    // Aggregate masses by position mask. H(reply) - E[H(reply|phrase)]
    // equals the reduction in phrase entropy, including false-negative noise.
    const groups = new Map();
    let noise = 0;
    for (const r of state.rows) {
      let mask = "";
      for (let i=r.text.indexOf(a);i>=0;i=r.text.indexOf(a,i+1)) mask += i+",";
      const p = mask && a !== " " && state.rules.allowLie && r.used < state.rules.maxLies ? state.rules.solverLie : 0;
      for (const [key,prob] of [[mask,1-p],["",p]]) {
        if (!prob) continue;
        const w = r.w*prob;
        const g = groups.get(key) ?? {w:0,sq:0};
        g.w += w; g.sq += w*w;
        groups.set(key,g);
        noise -= w*Math.log2(prob);
      }
    }
    const refusal = state.rules.allowRefusal && state.refused < state.rules.maxRefusals ? state.rules.solverRefusal : 0;
    const bins = [...groups.values()];
    const gain = objective === "reduction" ? before-bins.reduce((s,g) => s+g.w**3/g.sq,0) : entropyOf(bins)-noise;
    const score = objective === "frequency" ? hit/cost : (1-refusal)*gain/cost;
    ranked.push({a,score});
  }
  return ranked.sort((a,b) => b.score-a.score);
}

function likelyPhrase(s) {
  return "!"+s.rows.reduce((best,r) => r.w > best.w ? r : best).text;
}
function greedyAction(s,objective) {
  if (s.rows.length === 1) return likelyPhrase(s);
  const best = rankedLetters(s,objective)[0];
  return best?.score > 1e-12 ? best.a : likelyPhrase(s);
}
function promising(s,width) {
  if (!width || s.rows.length === 1) return [likelyPhrase(s)];
  const ranked = rankedLetters(s).filter(x => x.score > 1e-12);
  return [...ranked.slice(0,width).map(x => x.a),likelyPhrase(s)];
}
