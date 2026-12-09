(() => {
  const key = "hangman-theme";
  const root = document.documentElement;
  function apply(theme) {
    root.dataset.theme = ["dark", "light", "pink"].includes(theme) ? theme : "pink";
    for (const button of document.querySelectorAll("button[data-theme-choice]")) {
      button.setAttribute("aria-pressed", String(button.dataset.themeChoice === root.dataset.theme));
    }
  }
  let initial = "pink";
  try { initial = localStorage.getItem(key) || initial; } catch {}
  apply(initial);
  document.addEventListener("DOMContentLoaded", () => {
    apply(root.dataset.theme);
    for (const button of document.querySelectorAll("button[data-theme-choice]")) {
      button.addEventListener("click", () => {
        apply(button.dataset.themeChoice);
        try { localStorage.setItem(key, root.dataset.theme); } catch {}
        document.dispatchEvent(new Event("themechange"));
      });
    }
  });
})();
