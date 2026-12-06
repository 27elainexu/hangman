const el = id => document.getElementById(id);
const names = {random:"Random", simple:"Simple", frequency:"Frequency", betterfrequency:"Better frequency", largestnumgroups:"Largest number of groups", entropy:"Entropy"};
let roundId, state, busy = false, running = false, timer;

function draw(misses) {
  const ctx = el("figure").getContext("2d");
  ctx.clearRect(0, 0, 640, 460);
  ctx.strokeStyle = "#33382e";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  function line(points) {
    ctx.beginPath();
    points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.stroke();
  }
  line([[135,408],[354,408]]);
  line([[202,407],[202,54],[415,54],[415,101]]);
  line([[202,126],[274,54]]);
  if (misses > 0) {
    ctx.beginPath(); ctx.arc(415,134,31,0,Math.PI*2); ctx.stroke();
  }
  const strokes = [[[415,165],[415,263]],[[415,185],[368,228]],[[415,185],[462,228]],[[415,263],[374,329]],[[415,263],[456,329]]];
  strokes.slice(0,Math.max(0,misses-1)).forEach(line);
}

function controls() {
  const finished = state?.status !== "playing";
  el("step").disabled = busy || running || finished;
  el("auto").disabled = finished || (busy && !running);
  el("auto").textContent = running ? "Pause" : "Auto-play";
  el("fresh").disabled = el("strategy").disabled = busy;
}

function render() {
  const {pattern, guessed, status, misses, answer} = state;
  el("status").textContent = {playing:"In progress",won:"Solved",lost:"Out of guesses"}[status];
  el("wordLabel").textContent = answer ? "Answer" : "Hidden word";
  el("count").textContent = guessed.length;
  el("misses").textContent = misses;
  el("pattern").replaceChildren(...Array.from(answer || pattern, c => {
    const tile = document.createElement("span");
    tile.className = "tile";
    tile.textContent = c === "_" ? "" : c.toUpperCase();
    return tile;
  }));
  el("pattern").setAttribute("aria-label", Array.from(answer || pattern, c => c === "_" ? "blank" : c).join(" "));
  el("history").replaceChildren(...guessed.map(c => {
    const chip = document.createElement("span");
    const hit = pattern.includes(c);
    chip.className = hit ? "chip" : "chip miss";
    chip.textContent = c.toUpperCase();
    chip.setAttribute("aria-label", c + (hit ? " hit" : " miss"));
    return chip;
  }));
  if (!guessed.length) el("history").textContent = "Waiting for the first guess.";
  draw(misses);
}

async function request(path, method) {
  const response = await fetch("/api/" + path, {method});
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}

function pause() {
  running = false;
  clearTimeout(timer);
  controls();
}

async function update(fresh) {
  if (busy) return;
  busy = true;
  controls();
  el("error").hidden = true;
  try {
    state = await request(fresh ? "new/" + el("strategy").value : "step/" + roundId, "POST");
    if (fresh) roundId = state.id;
    render();
    if (state.status !== "playing") pause();
    if (running) timer = setTimeout(() => update(false), 650);
  } catch (err) {
    pause();
    el("error").textContent = err.message;
    el("error").hidden = false;
  } finally {
    busy = false;
    controls();
  }
}

el("fresh").onclick = el("strategy").onchange = () => { pause(); update(true); };
el("step").onclick = () => update(false);
el("auto").onclick = () => {
  if (running) return pause();
  running = true;
  update(false);
};
async function init() {
  busy = true;
  controls();
  try {
    const strategies = await request("strategies","GET");
    for (const [name, ready] of Object.entries(strategies)) {
      const option = new Option(names[name] + (ready ? "" : " (unimplemented)"), name);
      option.disabled = !ready;
      el("strategy").add(option);
    }
    busy = false;
    await update(true);
  } catch (err) {
    el("error").textContent = err.message;
    el("error").hidden = false;
  }
}
init();
