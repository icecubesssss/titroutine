// Runs on the app's own pages: tells the extension when the app's focus timer runs, so that
// sites are blocked then too. It reads only the timer (lib/focus_session.ts in the app).
(() => {
  if (window.titroutineBridge) return;
  window.titroutineBridge = true;
  let last;
  const report = () => {
    // The extension was reloaded or removed: this copy is on its own now.
    if (!chrome.runtime?.id) return clearInterval(timer);
    let endsAt = null;
    try {
      const session = JSON.parse(localStorage.getItem("titroutine:focusSession"));
      if (session?.mode === "focus" && session.endsAt > Date.now()) endsAt = session.endsAt;
    } catch {}
    if (endsAt === last) return;
    last = endsAt;
    chrome.storage.local.set({ appFocus: endsAt ? { endsAt } : null }).catch(() => {});
  };
  const timer = setInterval(report, 2000);
  report();
})();
