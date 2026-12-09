"use strict";

const labView = document.getElementById("lab-view");
const algorithmsView = document.getElementById("algorithms-view");
const methodSections = document.getElementById("method-sections");
const modelAnchors = new Set(["model", "inference", "construction", "selection"]);
let labScroll = 0;

function methodLink(title, id) {
  const link = document.createElement("a");
  link.textContent = title;
  link.href = "#" + id;
  return link;
}

function buildMethodReference() {
  const contents = document.getElementById("method-contents");
  const model = document.createElement("section");
  model.innerHTML = '<h3 id="model" tabindex="-1">Shared model</h3>' + sharedModel;
  methodSections.append(model);
  contents.append(methodLink("Shared model", "model"));

  for (const [groupName, strategies] of strategyGroups) {
    const group = document.createElement("section");
    const heading = document.createElement("h3");
    heading.textContent = groupName;
    group.append(heading);

    const links = document.createElement("div");
    const label = document.createElement("strong");
    label.textContent = groupName;
    links.append(label);

    for (const [id, name, , source] of strategies) {
      links.append(methodLink(name, id));
      const entry = document.createElement("section");
      const title = document.createElement("h4");
      title.id = id;
      title.tabIndex = -1;
      title.textContent = name;
      entry.append(title);
      entry.insertAdjacentHTML("beforeend", policyMethods[id]);
      const code = document.createElement("a");
      code.className = "method-source";
      code.href = "../../../strategies/" + source + ".js";
      code.textContent = source + ".js";
      entry.append(code);
      group.append(entry);
    }
    contents.append(links);
    methodSections.append(group);
  }
  renderMathInElement(methodSections);
}

function updateViewFromHash() {
  const anchor = location.hash.slice(1);
  const sectionId = modelAnchors.has(anchor) ? "model" : Object.hasOwn(policyMethods, anchor) ? anchor : null;
  // A bookmark to a retired method opens the reference at its start.
  const showAlgorithms = Boolean(anchor) && anchor !== "lab" && !labView.contains(document.getElementById(anchor));
  const switching = labView.hidden !== showAlgorithms;
  const dialog = document.getElementById("strategy-info");
  if (dialog.open && showAlgorithms) dialog.close();
  if (switching && showAlgorithms) labScroll = window.scrollY;
  labView.hidden = showAlgorithms;
  algorithmsView.hidden = !showAlgorithms;
  const activeTab = showAlgorithms ? "#algorithms" : "#lab";
  for (const link of document.querySelectorAll(".view-tabs a")) {
    if (link.hash === activeTab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  document.title = showAlgorithms ? "Hangman Solver Algorithms · Hangman Lab" : "Hangman Lab · Information Theory";

  if (showAlgorithms) {
    if (!methodSections.childElementCount) buildMethodReference();
    if (sectionId) {
      const heading = document.getElementById(sectionId);
      heading.focus({preventScroll:true});
      heading.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
  } else if (switching) {
    window.scrollTo(0, labScroll);
  }
}

window.addEventListener("hashchange", updateViewFromHash);
updateViewFromHash();
