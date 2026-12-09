/**
 * Layered information maximizes expected bits per expected point. Layered
 * cost minimizes immediate price plus future points, estimating residual
 * cost at its horizon. Pruned search follows shortlisted actions to the end.
 * Exact search considers all supported phrases and every letter and memoizes
 * the best continuation for each public belief, board and refusal budget.
 */
"use strict";

// Optimize E[bits] / E[points] for the entire adaptive policy. For a trial
// rate, each branch maximizes bits - rate * points. Updating the rate from
// that policy converges to the best ratio on the retained decision tree.
function informationLookahead(root) {
  function expand(s,depth) {
    if (!depth) return [];
    return promising(s,s.rules.width).map(a => {
      const branches = outcomes(s,a);
      return {a, gain:entropyOf(s.rows)-branches.reduce((v,b) => v+b.mass*entropyOf(b.rows),0),
        price:branches.reduce((v,b) => v+b.mass*b.cost,0),
        children:branches.filter(b => !b.done).map(b => ({p:b.mass,actions:expand(b.state,depth-1)}))};
    });
  }
  function best(actions,rate) {
    if (!actions.length) return {bits:0,cost:0};
    let result, max = -Infinity;
    for (const action of actions) {
      let bits = action.gain, cost = action.price;
      for (const child of action.children) {
        const continuation = best(child.actions,rate);
        bits += child.p*continuation.bits;
        cost += child.p*continuation.cost;
      }
      const utility = bits-rate*cost;
      if (utility > max) { result = {a:action.a,bits,cost}; max = utility; }
    }
    return result;
  }
  const tree = expand(root,root.rules.depth);
  let rate = 0, result;
  for (let i=0;i<30;i++) {
    result = best(tree,rate);
    const next = result.bits/result.cost;
    if (Math.abs(rate-next) < 1e-10) break;
    rate = next;
  }
  return result.a;
}

function plannedAction(root,policy) {
  const exact = policy === "exact";
  const deep = policy === "pruned";
  if (policy === "layer-info") return informationLookahead(root);
  const memo = new Map();
  const pending = new Set();
  let nodes = 0;
  function key(s) {
    return JSON.stringify([s.board,s.refused,s.rows.map(r => [r.text,r.used,r.w])]);
  }
  function search(s,d) {
    const id = (deep || exact ? "" : d)+key(s);
    if (memo.has(id)) return memo.get(id);
    if (exact && (++nodes > 7500 || d > 90 || pending.has(id))) throw Error(exactLimit);
    if (s.rows.length === 1 && (!exact || s.refused >= s.rules.maxRefusals || !s.rules.allowRefusal || !s.rules.solverRefusal ||
        s.rules.solverCosts.correct <= Math.min(s.rules.solverCosts.consonant,s.rules.solverCosts.space,s.rules.solverCosts.vowel))) {
      const r = s.rules.allowRefusal && s.refused < s.rules.maxRefusals ? s.rules.solverRefusal : 0;
      return {a:likelyPhrase(s),v:Array.from({length:s.rules.maxRefusals-s.refused+1},(_,i) => r**i).reduce((a,b) => a+b,0)*s.rules.solverCosts.correct};
    }
    if (!exact && !deep && d >= s.rules.depth) {
      return {v:s.rules.solverCosts.correct + entropyOf(s.rows)};
    }
    pending.add(id);
    const actions = exact ? [...s.rows.map(r => "!"+r.text),...alphabetActions] : promising(s,deep && ++nodes > 120 ? 0 : s.rules.width);
    let best = {a:null,v:Infinity};
    for (const a of actions) {
      const bs = outcomes(s,a);
      let immediate = 0, stay = 0;
      for (const b of bs) {
        immediate += b.mass*b.cost;
      }
      if (immediate + bs.reduce((s,b) => s+(b.done ? 0 : b.mass*root.rules.solverCosts.correct),0) >= best.v) continue;
      let value = immediate;
      for (const b of bs) {
        if (b.done) continue;
        // A deterministic re-query can return to precisely the same belief.
        if (exact && b.state.board === s.board && b.state.refused === s.refused &&
            b.rows.length === s.rows.length && b.prob !== null && b.rows.every((r,i) => r.used === s.rows[i].used)) {
          stay += b.mass; continue;
        }
        value += b.mass*search(b.state,d+1).v;
        if (value >= best.v) break;
      }
      if (stay >= 1-Number.EPSILON*4) continue;
      value /= 1-stay;
      if (value < best.v) best = {a,v:value};
    }
    pending.delete(id);
    memo.set(id,best);
    return best;
  }
  return search(root,0).a;
}

