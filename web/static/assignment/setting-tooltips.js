"use strict";

(() => {
  let active, closeTimer;
  function hide() {
    clearTimeout(closeTimer);
    if (active) active.tip.hidden = true;
    active = null;
  }
  function position() {
    if (!active) return;
    const {term,tip} = active;
    const box = term.getBoundingClientRect();
    if (!box.width || box.bottom < 0 || box.top > innerHeight) return hide();
    tip.style.left = Math.max(8,Math.min(box.left,innerWidth-tip.offsetWidth-8))+"px";
    const below = box.bottom+5;
    tip.style.top = (below+tip.offsetHeight <= innerHeight-8 ? below : Math.max(8,box.top-tip.offsetHeight-5))+"px";
  }
  document.querySelectorAll(".help-term").forEach((term,i) => {
    const tip = document.createElement("p");
    tip.id = "setting-tip-"+i;
    tip.className = "setting-tip";
    tip.setAttribute("role","tooltip");
    tip.textContent = term.dataset.help;
    tip.hidden = true;
    document.body.append(tip);
    term.setAttribute("aria-describedby",tip.id);
    const control = term.closest("label")?.control;
    if (control) control.setAttribute("aria-describedby",tip.id);
    function show() {
      hide();
      active = {term,tip};
      tip.hidden = false;
      position();
    }
    function leave() {
      if (active?.term === term && document.activeElement !== term) {
        closeTimer = setTimeout(hide,180);
      }
    }
    term.addEventListener("pointerenter",e => { if (e.pointerType !== "touch") show(); });
    term.addEventListener("pointerleave",leave);
    term.addEventListener("focus",show);
    term.addEventListener("blur",hide);
    term.addEventListener("click",e => {
      if (e.pointerType === "touch") e.preventDefault();
      show();
    });
    tip.addEventListener("pointerenter",() => clearTimeout(closeTimer));
    tip.addEventListener("pointerleave",leave);
  });
  document.addEventListener("pointerdown",e => {
    if (active && !active.term.contains(e.target) && !active.tip.contains(e.target)) hide();
  });
  document.addEventListener("keydown",e => { if (e.key === "Escape") hide(); });
  window.addEventListener("resize",position);
  window.addEventListener("scroll",position,true);
})();
