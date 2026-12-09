"use strict";

const $ = id => document.getElementById(id);
const bundledIndex = indexWords(dictionaryWords);

let manual = false;
let round, current, timer, roundNumber = 0;
let lanes = [];
const display = c => c === " " ? "SPACE" : c;
const selectedValue = id => $(id).querySelector("input:checked").value;
function selectedRules() {
  const rules = {allowLie:$("allowLie").checked, allowRefusal:$("allowRefusal").checked};
  rules.spaceFirst = $("spaceFirst").checked;
  for (const k of ["solverLie","judgeLie","solverRefusal","judgeRefusal","maxLies","maxRefusals","depth","width"]) {
    const input = $(k), value = input.valueAsNumber;
    if (!Number.isInteger(value) || !input.checkValidity()) throw Error("Check " + (input.getAttribute("aria-label") || input.labels[0].textContent.trim()) + ".");
    rules[k] = k.endsWith("Lie") || k.endsWith("Refusal") ? value/100 : value;
  }
  rules.wordWeights = $("wordWeights").value.split(",").map(x => Number(x.trim()));
  if (rules.wordWeights.length > 6 || !rules.wordWeights.some(x => x>0) ||
      rules.wordWeights.some(x => !Number.isFinite(x) || x<0)) throw Error("Enter up to six nonnegative word-count weights with a positive total.");
  const custom = $("experimentWords").value.trim().toUpperCase();
  if (custom && !/^[A-Z]+(?:\s+[A-Z]+)*$/.test(custom)) throw Error("Use alphabetic words in the experiment dictionary.");
  rules.index = custom ? indexWords(new Set(custom.split(/\s+/))) : bundledIndex;
  for (const side of ["solver", "judge"]) {
    const mode = selectedValue(side + "Scoring");
    let costs = mode === "flat" ? FLAT_COSTS : ASSIGNMENT_COSTS;
    if (mode === "custom") {
      costs = {perBlank:true};
      for (const key of ["Consonant", "Vowel", "Space", "Correct", "Wrong"]) {
        const value = $(side + key).valueAsNumber;
        if (!Number.isSafeInteger(value) || value < 1) throw Error("Use positive whole numbers for custom " + side + " costs.");
        costs[key.toLowerCase()] = value;
      }
    }
    rules[side + "Costs"] = costs;
  }
  return rules;
}
for (const side of ["solver", "judge"]) {
  $(side + "Scoring").onchange = () => {
    $(side + "Costs").hidden = selectedValue(side + "Scoring") !== "custom";
  };
}
function stop() {
  clearInterval(timer);
  timer = null;
  $("auto").textContent = "Auto-play";
}
function act(task) {
  $("error").hidden = true;
  try { task(); }
  catch (error) {
    stop();
    $("error").textContent = error.message;
    $("error").hidden = false;
  }
}
function refreshLane(lane) {
  lane.query = lane.game.active ? lane.game.next(lane.game.rules.index) : null;
  const turn = lane.game.history.at(-1);
  if (turn) {
    const items = candidateSummary(lane.game);
    items.forEach(slot => {
      const prev = lane.game.lastSummary?.find(x => x.start === slot.start && x.pattern.length === slot.pattern.length);
      slot.bits = Number.isFinite(prev?.entropy) && Number.isFinite(slot.entropy) ? prev.entropy-slot.entropy : null;
    });
    turn.insights = items;
    lane.game.lastSummary = items;
  } else lane.game.lastSummary = candidateSummary(lane.game);
}

function renderLive() {
  $("livePanel").hidden = lanes.length < 2;
  const focusedSolver = document.activeElement?.dataset.inspectSolver;
  $("liveRows").replaceChildren(...lanes.map(lane => {
    const tr = document.createElement("tr");
    const select = document.createElement("button");
    select.type = "button";
    select.dataset.inspectSolver = lane.game.strategy;
    select.setAttribute("aria-controls","solverDetail");
    tr.classList.toggle("inspected", lane.game === round);
    select.textContent = strategyNames.get(lane.game.strategy);
    select.setAttribute("aria-pressed", String(lane.game === round));
    select.onclick = () => { round = lane.game; render(); };
    tr.insertCell().append(select);
    for (const value of [
      lane.game.board.map(c => c === " " ? "␣" : c ?? "_").join(""),
      lane.query?.phrase ?? display(lane.query) ?? (lane.game.active ? lane.game.notice || "Enter a guess" : "Solved"),
      lane.game.history.length, lane.game.cost
    ]) tr.insertCell().textContent = value;
    return tr;
  }));
  if (focusedSolver) $("liveRows").querySelector('[data-inspect-solver="' + focusedSolver + '"]')?.focus({preventScroll:true});
}

function render() {
  const active = Boolean(round?.active);
  current = lanes.find(lane => lane.game === round)?.query ?? null;
  renderLive();
  const name = round ? strategyNames.get(round.strategy) : "";
  $("roundLabel").textContent = round ? "Round " + roundNumber + " · " + (manual ? "Manual" : "Simulation") : "Manual round";
  $("step").textContent = lanes.length > 1 ? "Step all solvers" : "Step";
  $("boardTitle").textContent = name ? name + " board" : "Word board";
  $("historyTitle").textContent = name ? "Query history · " + name : "Query history";
  $("candidatesTitle").textContent = name ? "Possible words · " + name : "Possible words";
  $("status").textContent = !round ? "Awaiting length" : active ? round.board.length + " characters" : "Complete";
  $("tiles").replaceChildren(...(round?.board ?? []).map((c,i) => {
    const tile = document.createElement("span");
    tile.className = "tile" + (c === null ? "" : " shown");
    tile.textContent = c === " " ? "␣" : c ?? "_";
    tile.dataset.position = i + 1;
    tile.setAttribute("aria-label", (i+1) + " " + (display(c) ?? "blank"));
    return tile;
  }));
  if (!round) $("tiles").textContent = "Enter the total character count to begin.";
  const proposal = current?.phrase;
  $("query").textContent = proposal ? "Guess “" + proposal + "”" : current ? display(current) : active ? round.notice || "Enter a full guess" : round ? "Solved" : "—";
  $("play").hidden = manual;
  const runnable = lanes.some(lane => lane.query);
  $("step").disabled = $("auto").disabled = !runnable;
  $("shareSetting").hidden = !manual || lanes.length < 2;
  $("followSetting").hidden = $("shareSetting").hidden;
  const canRefuse = manual && current && round.rules.allowRefusal && matchingLanes().every(lane => !lane.game.refusalUsed);
  $("refuse").hidden = !canRefuse;
  $("positions").placeholder = canRefuse ? "2, 5 or blank to refuse" : "e.g. 2, 5";
  $("response").hidden = !manual || !current || Boolean(proposal);
  $("judge").hidden = !manual || !proposal;
  $("phraseBox").hidden = !active;
  $("count").textContent = round?.history.length ?? 0;
  $("cost").textContent = round?.cost ?? 0;
  $("covered").textContent = round ? round.blanks + " covered" : "";
  const history = round?.history ?? [];
  $("empty").hidden = !!history.length;
  $("table").hidden = !history.length;
  renderInsights(round);
  $("rows").replaceChildren(...history.map((h,i) => {
    const tr = document.createElement("tr");
    for (const text of [i+1, h.type === "phrase" ? "Guess “" + h.query + "”" : display(h.query), h.reply.replace(/^Positions /, ""), h.progress, formatWordValues(h.insights, x => x.count.toLocaleString()), formatWordValues(h.insights, x => x.bits === null ? "—" : x.bits.toFixed(2)), "+" + h.cost, h.total]) {
      tr.insertCell().textContent = text;
    }
    return tr;
  }).reverse());
  $("positions").value = "";
  if (!runnable) stop();
}
function generationNumber(id) {
  const input = $(id);
  if (!input.checkValidity() || input.value && !Number.isSafeInteger(input.valueAsNumber)) {
    const range = input.max ? " from 1 to " + input.max : " greater than zero";
    throw Error(input.labels[0].textContent.trim() + " must be a whole number" + range + ".");
  }
  return input.value ? input.valueAsNumber : null;
}

function generatedRoundTarget(rules, randomPhrase) {
  const words = generationNumber("roundWords");
  const length = generationNumber("roundLength");
  if (randomPhrase || words !== null) return phraseGenerator(rules.index,rules.wordWeights,length,words)();
  return randomWord(wordPool(rules.index,length));
}

function start(generatedTarget) {
  const rules = selectedRules();
  let secret = null, length;
  if (manual) {
    length = Number($("target").value);
    if (!Number.isSafeInteger(length) || length < 1) throw Error("Enter a positive whole character count.");
  } else {
    const input = generatedTarget ?? $("target").value;
    if (input && (!/^[a-zA-Z ]+$/.test(input) || !input.trim())) throw Error("Use letters and spaces for the simulation target.");
    secret = input ? input.toUpperCase() : generatedRoundTarget(rules,false);
    length = secret.length;
  }
  const policies = selectedStrategies();
  if (!policies.length) throw Error("Select at least one solver.");
  stop();
  roundNumber++;
  lanes = policies.map(policy => ({game:new HangmanRound(length, policy, secret, rules)}));
  lanes.forEach(lane => { lane.game.trackInsights = true; refreshLane(lane); });
  round = lanes[0].game;
  $("phraseBox").open = false;
  $("phrase").value = "";

  render();
}
function mode(value) {
  stop();
  manual = value;
  lanes = [];
  round = null;
  $("error").hidden = true;
  $("sim").setAttribute("aria-pressed", !manual);
  $("manual").setAttribute("aria-pressed", manual);
  $("targetLabel").textContent = manual ? "Total characters, including spaces" : "Simulation target";
  $("target").type = manual ? "number" : "text";
  $("target").min = 1;
  $("target").placeholder = manual ? "Character count" : "Random dictionary word";
  $("target").value = "";
  $("randomPhrase").hidden = manual;
  for (const id of ["roundLength","roundWords"]) {
    $(id).parentElement.hidden = manual;
    $(id).disabled = manual;
  }
  $("wrong").hidden = !manual;
  $("submitPhrase").textContent = manual ? "Correct" : "Submit";
  $("phraseBox").open = false;
  if (manual) { render(); $("target").focus(); } else act(start);
}
function step() {
  for (const lane of lanes) {
    if (!lane.query) continue;
    simulateReply(lane.game, lane.query);
    refreshLane(lane);
  }
  render();
}
function phrase(correct) {
  stop();
  const input = $("phrase").value;
  if (!/^[a-zA-Z ]+$/.test(input)) throw Error("Use letters and spaces for the full guess.");
  const query = input.toUpperCase();
  if (manual) round.phrase(query, correct);
  else simulateReply(round,{phrase:query});
  refreshLane(lanes.find(lane => lane.game === round));
  $("phrase").value = "";
  $("phraseBox").open = false;
  render();
}
$("sim").onclick = () => { if (manual) mode(false); };
$("manual").onclick = () => { if (!manual) mode(true); };
$("randomPhrase").onclick = () => act(() => { const rules = selectedRules(); start(generatedRoundTarget(rules,true)); });
$("setup").onsubmit = event => { event.preventDefault(); act(start); };
$("strategy").onchange = stop;
$("step").onclick = () => act(() => { stop(); step(); });
$("auto").onclick = () => {
  if (timer) return stop();
  timer = setInterval(() => act(step), 650);
  $("auto").textContent = "Pause";
  act(step);
};
function matchingLanes() {
  const selected = lanes.find(lane => lane.game === round);
  if (!selected || !manual || !$("shareReplies").checked) return selected ? [selected] : [];
  return lanes.filter(lane => lane.game.history.length === round.history.length &&
    (typeof current === "string" ? lane.query === current : current?.phrase && lane.query?.phrase === current.phrase));
}

function judgeReply(apply) {
  const laneBeforeReply = lanes.find(lane => lane.game === round);
  const matching = matchingLanes();
  // Validate on copies so a conflicting teacher reply cannot partially advance the group.
  const updates = matching.map(lane => {
    const game = Object.assign(Object.create(HangmanRound.prototype), lane.game);
    game.board = lane.game.board.slice();
    game.history = lane.game.history.slice();
    game.asked = new Set(lane.game.asked);
    apply(game, lane.query);
    return game;
  });
  matching.forEach((lane, i) => { lane.game = updates[i]; refreshLane(lane); });
  round = updates[matching.indexOf(laneBeforeReply)];
  // Give the next pending solver a turn while keeping every board visible.
  const pending = lanes.filter(item => item.query).sort((a,b) => a.game.history.length - b.game.history.length);
  if (pending.length && $("followSolver").checked) round = pending[0].game;
  render();
}
$("shareReplies").onchange = render;
$("refuse").onclick = () => act(() => judgeReply((game, query) => game.refuse(query)));
$("response").onsubmit = event => {
  event.preventDefault();
  act(() => {
    const input = $("positions").value.trim();
    if (!input || /^i refuse to answer[.!]?$/i.test(input)) { judgeReply((game, query) => game.refuse(query)); return; }
    if (!/^\d+(?:(?:\s*,\s*|\s+)\d+)*$/.test(input)) throw Error("Enter position numbers separated by spaces or commas, or select Absent.");
    judgeReply((game, query) => game.character(query, input.split(/[\s,]+/).map(Number)));
  });
};
for (const [id, correct] of [["accept", true], ["reject", false]]) {
  $(id).onclick = () => act(() => { judgeReply((game, query) => game.phrase(query.phrase, correct)); });
}
$("absent").onclick = () => act(() => { judgeReply((game, query) => game.character(query, [])); });
$("phraseBox").ontoggle = () => { if ($("phraseBox").open) stop(); };
$("phraseForm").onsubmit = event => { event.preventDefault(); act(() => phrase(true)); };
$("wrong").onclick = () => act(() => phrase(false));
mode(false);
