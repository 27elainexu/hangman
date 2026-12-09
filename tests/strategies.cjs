// Run with node --test tests/strategies.cjs. Tiny dictionaries give exact reference probabilities.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const context = vm.createContext({});
for (const file of ["strategies/fixed-frequency.js","strategies/phrase-belief.js",
  "strategies/reply-partitions.js","strategies/information-search.js","strategies/letter-selection.js",
  "web/static/assignment/hangman-round.js","web/static/assignment/strategy-catalog.js","web/static/assignment/methods-content.js"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),context);
}
const {HangmanRound,indexWords,phraseBelief,rankedLetters,simulateReply,plannedAction,outcomes} =
  vm.runInContext("({HangmanRound,indexWords,phraseBelief,rankedLetters,simulateReply,plannedAction,outcomes})",context);
const index = indexWords(["CAT","BAT"]);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-9,a+" vs "+b);
const policies = Array.from(vm.runInContext("strategyGroups.flatMap(([, entries]) => entries.map(([id]) => id))",context));

test("one-sided lie updates both the posterior and mutual information",() => {
  const g = new HangmanRound(3,"entropy",null,{allowRefusal:false});
  const s = phraseBelief(g,index,20);
  near(rankedLetters(s).find(x => x.a==="C").score,0.7582766571931676);
  g.character("C",[]);
  const after = phraseBelief(g,index,20);
  near(after.rows.find(r => r.text==="CAT").w,1/11);
  g.character("C",[]);
  assert.equal(phraseBelief(g,index,20).rows.length,1);
});

test("a false absence can cover both words, a refusal leaves their weights unchanged",() => {
  const g = new HangmanRound(7,"entropy",null,{solverLie:0.2});
  g.character(" ",[4]); g.character("C",[]); g.refuse("C");
  const s = phraseBelief(g,index,20);
  near(s.rows.find(r => r.text==="CAT CAT").w,0.125);
  assert.equal(s.rows.find(r => r.text==="CAT CAT").used,1);
  assert.equal(s.refused,1);
  g.phrase("BAT BAT",false);
  assert.equal(phraseBelief(g,index,20).rows.length,3);
});

test("unknown boundaries follow length-conditioned independent word priors",() => {
  const g = new HangmanRound(3,"entropy",null,{wordWeights:[1,1],spaceFirst:false});
  const s = phraseBelief(g,indexWords(["A","CAT"]),20);
  near(s.rows.find(r => r.text==="A A").w,1/3);
  near(s.rows.find(r => r.text==="CAT").w,2/3);
});

test("exact search includes wrong-phrase penalty and final confirmation",() => {
  const g = new HangmanRound(3,"exact",null,{allowLie:false,allowRefusal:false});
  assert.ok(["B","C"].includes(g.next(index)));
  g.rules.solverCosts = {...g.rules.solverCosts,wrong:1,perBlank:false};
  assert.ok(g.next(index).phrase);
});

test("all strategies finish single words and phrases",() => {
  for (const policy of policies) {
    for (const target of ["CAT","CAT BAT"]) {
      const g = new HangmanRound(target.length,policy,target,{allowLie:false,allowRefusal:false});
      for (let step=0;g.active && step<45;step++) {
        const q = g.next(index);
        assert.ok(q,policy+" "+target+" "+g.notice);
        simulateReply(g,q);
      }
      assert.equal(g.history.at(-1).reply,"Correct",policy);
    }
  }
});

test("every selectable strategy has a reference and its LaTeX renders", () => {
  const {sharedModel, policyMethods} = vm.runInContext("({sharedModel, policyMethods})", context);
  const katex = require("../web/static/vendor/katex-0.16.22/katex.min.js");
  assert.deepEqual(Object.keys(policyMethods).sort(), [...policies].sort());
  for (const fragment of [sharedModel, ...Object.values(policyMethods)]) {
    for (const [, inline, display] of fragment.matchAll(/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g)) {
      const tex = (inline ?? display).replaceAll("&amp;", "&");
      katex.renderToString(tex, {displayMode: display !== undefined, throwOnError: true});
    }
  }
});

test("simulator consumes independent budgets and final guess remains mandatory",() => {
  const g = new HangmanRound(3,"entropy","CAT",{judgeRefusal:1,judgeLie:1,maxLies:2,maxRefusals:2,solverLie:1});
  for (let i=0;i<5;i++) simulateReply(g,"C");
  assert.equal(g.refusalCount,2);
  assert.equal(g.judgeLies,2);
  assert.equal(g.history.at(-1).reply,"Positions 1");
  const s = phraseBelief(g,index,20);
  assert.equal(s.rows[0].used,2);
  simulateReply(g,"A"); simulateReply(g,"T");
  assert.ok(g.active); simulateReply(g,g.next(index)); assert.ok(!g.active);
});

test("a repeated confirmed hit can reveal whether the lie allowance was spent",() => {
  const g = new HangmanRound(3,"entropy",null,{allowRefusal:false});
  g.character("T",[3]);
  g.character("C",[]);
  const s = phraseBelief(g,index,10);
  const t = rankedLetters(s).find(x => x.a==="T");
  assert.ok(t.score>0);
  const refusalState = {...s,rules:{...s.rules,allowRefusal:true,solverRefusal:0.25}};
  near(rankedLetters(refusalState).find(x => x.a==="T").score,t.score*0.75);
});

test("vowel price changes the greedy ranking on the same truthful partition",() => {
  const g = new HangmanRound(3,"entropy",null,{allowRefusal:false,allowLie:false});
  const s = phraseBelief(g,indexWords(["CAT","COT"]),20);
  near(rankedLetters(s).find(x => x.a==="A").score,0.5);
  s.rules.solverCosts = {...s.rules.solverCosts,vowel:1};
  near(rankedLetters(s).find(x => x.a==="A").score,1);
});

test("exact reports when a full posterior exceeds its limit",() => {
  const g = new HangmanRound(3,"exact");
  assert.equal(g.next(indexWords(["CAT","BAT","RAT","HAT","MAT","PAT","FAT","SAT","VAT"])),null);
  assert.match(g.notice,/budget/);
});

test("factored phrase posterior matches explicit Bayes updates across a noisy game",() => {
  const words = indexWords(["CAT","BAT","TAB"]);
  const g = new HangmanRound(7,"entropy",null,{solverLie:0.3,maxLies:2,solverRefusal:0.2});
  g.trackInsights = true;
  let belief = phraseBelief(g,words,100);
  for (const [action,reply] of [[" ","___ ___"],["C","_______"],["T","__T___T"],["B","refuse"],["B","_______"],["!CAT CAT","wrong"]]) {
    const branch = outcomes(belief,action).find(b => b.key===reply);
    assert.ok(branch,action+" "+reply);
    if (reply==="refuse") g.refuse(action);
    else if (reply==="wrong") g.phrase(action.slice(1),false);
    else g.character(action,[...reply].flatMap((c,i) => c==="_"?[]:[i+1]));
    belief = phraseBelief(g,words,100);
    assert.equal(belief.rows.length,branch.rows.length);
    for (const r of branch.rows) {
      const observed = belief.rows.find(row => row.text===r.text);
      near(r.w,observed.w); assert.equal(r.used,observed.used);
    }
    for (const [i,slot] of g.slotSummary.entries()) {
      const probs = new Map();
      for (const r of branch.rows) {
        const word = r.text.split(" ")[i];
        probs.set(word,(probs.get(word) ?? 0)+r.w);
      }
      assert.equal(slot.count,probs.size);
      near(slot.entropy,[...probs.values()].reduce((h,p)=>h-p*Math.log2(p),0));
    }
  }
});

test("target generators enforce character totals including separators and word-count weights",() => {
  const {phraseGenerator,wordPool} = vm.runInContext("({phraseGenerator,wordPool})",context);
  const words = indexWords(["A","CAT","DOG"]);
  const generate = phraseGenerator(words,[0,1],5);
  for (let i=0;i<100;i++) assert.match(generate(),/^(A (CAT|DOG)|(CAT|DOG) A)$/);
  assert.equal(phraseGenerator(words,[0,0,1],5)(),"A A A");
  assert.throws(() => phraseGenerator(words,[0,1],4),/No target/);
  assert.throws(() => wordPool(words,2),/no word/);
  assert.equal(wordPool(words,3).length,2);
});
