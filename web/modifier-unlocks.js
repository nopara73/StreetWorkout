// The instant controls and the loaded app both render the same setup buttons.
(() => {
  const groups = ["context", "movement", "equipment"].map(name =>
    document.getElementById(`modifier-${name}-group`));
  let unlocked = 0;

  function setProgress(state) {
    if (state && state.progressiveModifierUnlocks !== true) {
      unlocked = Infinity; // Existing profile, including pre-history saves.
      return;
    }
    const history = Array.isArray(state?.workoutHistory) ? state.workoutHistory : [];
    unlocked = history.filter(session => session?.status === "Completed").length;
  }

  function apply() {
    let index = 0;
    for (const group of groups) {
      for (const tile of group.children) {
        tile.disabled = index++ >= unlocked;
        if (!tile.disabled) continue;
        tile.removeAttribute("title");
        tile.removeAttribute("aria-pressed");
        tile.setAttribute("aria-label", "Locked");
      }
      group.hidden = false;
    }
  }

  globalThis.streetWorkoutModifierUnlocks = { setProgress, apply };
})();
