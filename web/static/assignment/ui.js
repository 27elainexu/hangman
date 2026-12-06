"use strict";

const $ = id => document.getElementById(id);
const index = indexWords(dictionaryWords);
let manual = false;
let round, current, timer;
const display = c => c === " " ? "SPACE" : c;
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
function render() {
  const active = Boolean(round?.blanks);
  current = active ? round.next(index) : null;
  $("status").textContent = !round ? "Awaiting length" : active ? round.board.length + " characters" : "Round complete";
  $("tiles").replaceChildren(...(round?.board ?? []).map((c,i) => {
    const tile = document.createElement("span");
    tile.className = "tile" + (c === null ? "" : " shown");
    tile.textContent = c === " " ? "␣" : c ?? "·";
    tile.dataset.position = i + 1;
    tile.setAttribute("aria-label", (i+1) + " " + (display(c) ?? "blank"));
    return tile;
  }));
  if (!round) $("tiles").textContent = "Enter the total character count to begin.";
  $("query").textContent = current ? display(current) : active ? "—" : round ? "Solved" : "—";
  $("play").hidden = manual;
  $("step").disabled = $("auto").disabled = !active;
  $("response").hidden = !manual || !active;
  $("phraseBox").hidden = !active;
  $("count").textContent = round?.history.length ?? 0;
  $("cost").textContent = round?.cost ?? 0;
  $("covered").textContent = round ? round.blanks + " covered" : "";
  const history = round?.history ?? [];
  $("empty").hidden = !!history.length;
  $("table").hidden = !history.length;
  $("rows").replaceChildren(...history.map((h,i) => {
    const tr = document.createElement("tr");
    for (const text of [i+1, h.type === "phrase" ? "Guess “" + h.query + "”" : display(h.query), h.reply, "+" + h.cost, h.total]) {
      tr.insertCell().textContent = text;
    }
    return tr;
  }).reverse());
  $("positions").value = "";
  if (!active) stop();
}
function start() {
  let secret = null, length;
  if (manual) {
    length = Number($("target").value);
    if (!Number.isSafeInteger(length) || length < 1) throw Error("Enter a positive whole character count.");
  } else {
    const input = $("target").value;
    if (input && (!/^[a-zA-Z ]+$/.test(input) || !input.trim())) throw Error("Use letters and spaces for the simulation target.");
    secret = input ? input.toUpperCase() : dictionaryWords[Math.floor(Math.random()*dictionaryWords.length)].toUpperCase();
    length = secret.length;
  }
  stop();
  round = new AssignmentRound(length, $("strategy").value, secret);
  $("phraseBox").open = false;
  $("phrase").value = "";
  if (!manual) $("target").value = "";
  render();
}
function mode(value) {
  stop();
  manual = value;
  round = null;
  $("error").hidden = true;
  $("sim").setAttribute("aria-pressed", !manual);
  $("manual").setAttribute("aria-pressed", manual);
  $("targetLabel").textContent = manual ? "Total characters, including spaces" : "Simulation target";
  $("target").type = manual ? "number" : "text";
  $("target").min = 1;
  $("target").placeholder = manual ? "Character count" : "Random dictionary word";
  $("target").value = "";
  $("wrong").hidden = !manual;
  $("submitPhrase").textContent = manual ? "Correct" : "Submit";
  $("phraseBox").open = false;
  if (manual) { render(); $("target").focus(); } else start();
}
function step() {
  const positions = [];
  [...round.secret].forEach((c,i) => { if (c === current) positions.push(i+1); });
  round.character(current, positions);
  render();
}
function phrase(correct) {
  stop();
  const input = $("phrase").value;
  if (!/^[a-zA-Z ]+$/.test(input)) throw Error("Use letters and spaces for the full guess.");
  const query = input.toUpperCase();
  round.phrase(query, manual ? correct : query === round.secret);
  $("phrase").value = "";
  $("phraseBox").open = false;
  render();
}
$("sim").onclick = () => { if (manual) mode(false); };
$("manual").onclick = () => { if (!manual) mode(true); };
$("setup").onsubmit = event => { event.preventDefault(); act(start); };
$("strategy").onchange = () => {
  stop();
  if (round && !round.history.length) { round.strategy = $("strategy").value; render(); }
  else if (round) { round = null; if (manual) render(); else act(start); }
};
$("step").onclick = () => act(() => { stop(); step(); });
$("auto").onclick = () => {
  if (timer) return stop();
  timer = setInterval(() => act(step), 650);
  $("auto").textContent = "Pause";
  act(step);
};
$("response").onsubmit = event => {
  event.preventDefault();
  act(() => {
    const input = $("positions").value.trim();
    if (!/^\d+(?:(?:\s*,\s*|\s+)\d+)*$/.test(input)) throw Error("Enter position numbers separated by spaces or commas, or select Absent.");
    round.character(current, input.split(/[\s,]+/).map(Number));
    render();
  });
};
$("absent").onclick = () => act(() => { round.character(current, []); render(); });
$("phraseBox").ontoggle = () => { if ($("phraseBox").open) stop(); };
$("phraseForm").onsubmit = event => { event.preventDefault(); act(() => phrase(true)); };
$("wrong").onclick = () => act(() => phrase(false));
if (location.search === "?python") {
  const link = document.createElement("a");
  link.href = "../";
  link.textContent = "Open Python simulator →";
  $("pythonLink").replaceChildren(link);
}
mode(false);
