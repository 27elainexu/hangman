"use strict";

function candidateSummary(round) {
  if (round.active) {
    if (round.slotSummary === undefined) return [];
    if (round.slotSummary.length) return round.slotSummary.map(x => ({...x}));
    const layout = round.board.map(c => c ?? "_").join("");
    return [...layout.matchAll(/[^ ]+/g)].map(match => ({
      start:match.index,pattern:match[0],count:0,examples:[],entropy:null
    }));
  }
  return [...round.board.join("").matchAll(/[^ ]+/g)].map(match => ({
    start:match.index,pattern:match[0],count:1,examples:[match[0]],entropy:0
  }));
}

function formatWordValues(items, format) {
  return (items ?? []).map(format).join(" / ") || "—";
}

function renderInsights(round) {
  const items = round?.lastSummary;
  const box = document.getElementById("insights");
  box.replaceChildren();
  if (!items?.length) {
    box.textContent = round ? "Word lengths and candidate counts appear after SPACE." : "Start a round to inspect the candidates.";
    return;
  }
  items.forEach((slot, i) => {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Word " + (i+1) + " · " + slot.pattern + " · " + slot.count.toLocaleString() +
      " possible" + (!Number.isFinite(slot.bits) ? "" : " · " + slot.bits.toFixed(2) + " bits gained");
    const examples = slot.examples.join(", ") + (slot.count > slot.examples.length ? " …" : "");
    details.append(summary, document.createTextNode(examples || "No dictionary matches."));
    box.append(details);
  });
}
