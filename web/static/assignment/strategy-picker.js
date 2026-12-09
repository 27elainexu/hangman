"use strict";

const strategyNames = new Map();
const strategyDialog = document.getElementById("strategy-info");
const picker = document.getElementById("strategy");
for (const [group, strategies] of strategyGroups) {
  const section = document.createElement("div");
  section.className = "strategy-group";
  const heading = document.createElement("h3");
  heading.textContent = group;
  section.append(heading);
  for (const [id, name, steps, source] of strategies) {
    strategyNames.set(id,name);
    const row = document.createElement("div");
    row.className = "strategy-option";
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "strategy";
    input.value = id;
    input.checked = id === "fixed-frequency";
    label.append(input, document.createTextNode(name));
    const info = document.createElement("button");
    info.type = "button";
    info.textContent = "ⓘ";
    info.setAttribute("aria-label","About " + name);
    info.setAttribute("aria-haspopup","dialog");
    info.onclick = () => {
      document.getElementById("strategy-info-title").textContent = name;
      const list = document.getElementById("strategy-info-text");
      list.replaceChildren(...steps.map(step => {
        const item = document.createElement("li");
        item.textContent = step;
        return item;
      }));
      const spec = document.getElementById("strategy-spec");
      spec.innerHTML = policyMethods[id];
      renderMathInElement(spec);
      document.getElementById("strategy-methods").href = "#" + id;
      const link = document.getElementById("strategy-source");
      link.href = "../../../strategies/" + source + ".js";
      link.textContent = "View " + source + ".js";
      strategyDialog.showModal();
    };
    row.append(label,info);
    section.append(row);
  }
  picker.append(section);
}

const selectAllStrategies = document.getElementById("selectAllStrategies");
const strategyInputs = [...picker.querySelectorAll('input[name="strategy"]')];
selectAllStrategies.addEventListener("change", () => {
  for (const input of strategyInputs) input.checked = selectAllStrategies.checked;
});

function selectedStrategies() {
  return strategyInputs.filter(input => input.checked).map(input => input.value);
}

function updateBatchSelection() {
  const ids = selectedStrategies();
  selectAllStrategies.checked = ids.length === strategyInputs.length;
  selectAllStrategies.indeterminate = ids.length > 0 && !selectAllStrategies.checked;
  const names = ids.map(id => strategyNames.get(id));
  document.getElementById("batchSelection").textContent = names.length === 0 ? "No strategies selected" :
    names.length <= 3 ? names.join(" · ") : names.length + " strategies selected";
}

picker.addEventListener("change",updateBatchSelection);
updateBatchSelection();
document.getElementById("editStrategies").onclick = () => {
  picker.closest("details").open = true;
  picker.scrollIntoView({block:"center"});
  (picker.querySelector("input:checked") || picker.querySelector("input")).focus({preventScroll:true});
};
