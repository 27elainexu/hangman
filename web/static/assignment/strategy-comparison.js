"use strict";

let batchRunning = false;
const pauseForPaint = () => new Promise(resolve => setTimeout(resolve, 0));

function generateBatch(makeTargets) {
  try {
    const targets = makeTargets(selectedRules(),generationNumber("batchLength"),generationNumber("batchWords"),generationNumber("batchSize"));
    $("targets").value = targets.join("\n");
    $("progress").textContent = targets.length + " targets generated.";
  } catch (error) {
    $("progress").textContent = error.message;
  }
}
$("sample").onclick = () => generateBatch((rules,length,words,size) => {
  if (words > 1) throw Error("Use Generate phrases for targets with more than one word.");
  const pool = wordPool(rules.index,length).slice();
  const targets = [];
  // Shuffle without replacement, starting a new pass only after exhausting the pool.
  for (let i=0; i<size; i++) {
    const offset = i % pool.length;
    const j = offset + Math.floor(Math.random()*(pool.length-offset));
    [pool[offset],pool[j]] = [pool[j],pool[offset]];
    targets.push(pool[offset]);
  }
  return targets;
});
$("samplePhrases").onclick = () => generateBatch((rules,length,words,size) => {
  const generate = phraseGenerator(rules.index,rules.wordWeights,length,words);
  return Array.from({length:size},generate);
});
$("targetFile").onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  try { $("targets").value = await file.text(); }
  catch { $("progress").textContent = "Could not read the target list."; }
};
$("cancelBatch").onclick = () => { batchRunning = false; };

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

// Start at zero and share at most twelve equal-width buckets across solvers.
function distributionRanges(ticks) {
  if (!ticks.length) return [];
  const max = ticks.reduce((largest,tick) => Math.max(largest,tick),0);
  const width = Math.ceil((max+1)/12);
  return Array.from({length:Math.floor(max/width)+1},(_,i) => ({
    low:i*width, high:(i+1)*width-1
  }));
}

const chartNumber = new Intl.NumberFormat(undefined,{maximumFractionDigits:1});

function plotDistributions(results, policies, metric, title) {
  const figure = document.createElement("section");
  figure.append(element("h3", title));
  const solved = results.filter(row => row.solved);
  if (!solved.length) {
    figure.append(element("p","No solved rounds."));
    return figure;
  }
  const scale = metric === "elapsed" ? 10 : 1;
  const tick = value => Math.round(value*scale);
  const ranges = distributionRanges(solved.map(row => tick(row[metric])));
  figure.append(element("small", "Shared ranges · bars show the share of solved rounds" +
    (metric === "elapsed" ? " · grouped to 0.1 ms" : "")));
  for (const policy of policies) {
    const values = solved.filter(row => row.policy === policy).map(row => row[metric]).sort((a,b) => a-b);
    const name = strategyNames.get(policy);
    if (!values.length) {
      figure.append(element("p",name + " · 0 solved"));
      continue;
    }
    const mean = values.reduce((sum,value) => sum+value,0)/values.length;
    const median = (values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2;
    figure.append(element("p",name + " · mean " + chartNumber.format(mean) + " · median " +
      chartNumber.format(median) + " · " + values.length + " solved"));
    const list = document.createElement("ul");
    list.className = "distribution";
    list.setAttribute("aria-label",name+" · "+title+" · round counts by range");
    let cursor = 0;
    for (const {low,high} of ranges) {
      const start = cursor;
      while (cursor < values.length && tick(values[cursor]) <= high) cursor++;
      const count = cursor-start;
      const label = low === high ? chartNumber.format(low/scale) :
        chartNumber.format(low/scale)+"–"+chartNumber.format(high/scale);
      const bin = document.createElement("li");
      const track = document.createElement("span");
      track.className = "distribution-track";
      const bar = document.createElement("i");
      bar.style.width = (100*count/values.length)+"%";
      track.append(bar);
      bin.append(element("small",label),track,element("small",count));
      list.append(bin);
    }
    figure.append(list);
  }
  return figure;
}

function showPodium(results, policies, targetCount) {
  const podium = $("podium");
  podium.replaceChildren();
  const leaders = [];
  for (const policy of policies) {
    const rows = results.filter(row => row.policy === policy && row.solved);
    if (rows.length === targetCount) {
      leaders.push({policy,points:rows.reduce((sum,row) => sum+row.points,0)});
    }
  }
  leaders.sort((a,b) => a.points-b.points);
  podium.hidden = !leaders.length;
  if (!leaders.length) return;
  podium.append(element("h3","Average points per target"),
    element("small","Lower is better. Includes strategies that solved all " + targetCount + (targetCount === 1 ? " target." : " targets.")));
  const list = document.createElement("ul");
  const highestTotal = leaders.at(-1).points;
  const format = new Intl.NumberFormat(undefined,{maximumFractionDigits:Math.ceil(Math.log10(targetCount))});
  let place = 0;
  for (const [i,entry] of leaders.entries()) {
    if (!i || entry.points !== leaders[i-1].points) place = i+1;
    const item = document.createElement("li");
    const name = element("span",place + ". " + strategyNames.get(entry.policy));
    if (place <= 3) {
      const award = element("span",["👑","🥈","🥉"][place-1]+" ");
      award.setAttribute("aria-hidden","true");
      name.prepend(award);
    }
    const track = document.createElement("span");
    track.className = "average-track";
    track.setAttribute("aria-hidden","true");
    const bar = document.createElement("i");
    bar.style.width = (highestTotal ? 100*entry.points/highestTotal : 0) + "%";
    track.append(bar);
    item.append(name,track,element("strong",format.format(entry.points/targetCount)));
    list.append(item);
  }
  podium.append(list);
}

function showResults(results, policies) {
  $("charts").replaceChildren(...[["guesses","Guesses"],["points","Points"],["elapsed","Solver time (ms)"]].map(
    ([key, title]) => plotDistributions(results, policies, key, title)));
  const box = $("results");
  let offset = 0;
  function page() {
    box.replaceChildren(element("h3", "Individual rounds"));
    const table = document.createElement("table");
    const head = table.createTHead().insertRow();
    for (const name of ["Target","Strategy","Guesses","Points","Solver ms","Tab heap (MiB)","Outcome"]) head.append(element("th", name));
    const body = table.createTBody();
    for (const row of results.slice(offset, offset + 30)) {
      const tr = body.insertRow();
      for (const text of [row.target, strategyNames.get(row.policy), row.guesses, row.points,row.elapsed.toFixed(1),row.peakHeap ? (row.peakHeap/1048576).toFixed(1) : "Unavailable", row.solved ? "Solved" : row.reason || "Unresolved"]) tr.insertCell().textContent = text;
    }
    box.append(table);
    for (const [name, delta] of [["Previous", -30], ["Next", 30]]) {
      const btn = element("button", name);
      btn.disabled = offset + delta < 0 || offset + delta >= results.length;
      btn.onclick = () => { offset += delta; page(); };
      box.append(btn);
    }
  }
  page();
}

$("runBatch").onclick = async () => {
  const targets = $("targets").value.split(/\r?\n/).filter(line => line.trim());
  const policies = selectedStrategies();
  const invalid = targets.find(line => !/^[a-zA-Z ]+$/.test(line));
  if (!targets.length || !policies.length || invalid) {
    $("progress").textContent = invalid ? "Use letters and spaces only: " + invalid : "Add targets and select at least one strategy.";
    return;
  }
  let rules;
  try { rules = selectedRules(); }
  catch (error) { $("progress").textContent = error.message; return; }
  stop();
  batchRunning = true;
  $("runBatch").disabled = true;
  $("cancelBatch").disabled = false;
  $("results").replaceChildren();
  $("podium").hidden = true;
  $("charts").replaceChildren();
  const results = [];
  const total = targets.length * policies.length;
  let lastPaint = 0;
  try {
    outer: for (const target of targets) {
      for (const policy of policies) {
        const secret = target.toUpperCase();
        let elapsed = 0, peakHeap = 0;
        const game = new HangmanRound(secret.length, policy, secret, rules);
        while (game.active) {
          if (performance.now() - lastPaint > 35) {
            $("progress").textContent = results.length + " / " + total + " rounds";
            await pauseForPaint();
            lastPaint = performance.now();
          }
          if (!batchRunning) break outer;
          const started = performance.now();
          const query = game.next(rules.index);
          elapsed += performance.now()-started;
          peakHeap = Math.max(peakHeap,performance.memory?.usedJSHeapSize ?? 0);
          if (!query) break;
          simulateReply(game, query);
        }
        results.push({target, policy,elapsed,peakHeap,reason:game.notice, guesses:game.history.length, points:game.cost, solved:!game.active && game.board.join("") === secret});
      }
    }
    if (results.length === total) showPodium(results,policies,targets.length);
    showResults(results, policies);
    $("progress").textContent = (batchRunning ? "Finished" : "Stopped") + " · " + results.length + " / " + total +
      " rounds. Charts include solved rounds.";
  } catch (error) {
    $("progress").textContent = error.message;
    showResults(results, policies);
  } finally {
    batchRunning = false;
    $("runBatch").disabled = false;
    $("cancelBatch").disabled = true;
  }
};
