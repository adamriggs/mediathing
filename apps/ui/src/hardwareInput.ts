/** Nocturne hardware uses DOM key and horizontal wheel events. Touch and
 * hardware invoke the same existing UI buttons and command guards. */
export function installHardwareInput(doc: Document = document): () => void {
  const view = doc.defaultView;
  if (!view) return () => {};
  const win = view;
  const held = new Set<string>();
  let wheelWakeUntil = 0;
  let settingsTimer: number | undefined;
  let settingsLong = false;
  let settingsWoke = false;
  let previousScope: Element | null = null;
  let previousChoice: HTMLButtonElement | null = null;
  let lastMediaId: string | undefined;
  const codes = new Set(["Enter", "Escape", "Digit1", "Digit2", "Digit3", "Digit4", "KeyM"]);
  const find = (root: ParentNode, selector: string) => root.querySelector<HTMLButtonElement>(selector);
  const click = (button: HTMLButtonElement | null) => {
    if (button && !button.disabled) button.click();
  };
  const modal = (shell: HTMLElement) => Array.from(shell.querySelectorAll<HTMLElement>(".settings-scrim")).at(-1);
  const focus = (button: HTMLButtonElement) => {
    if (button.disabled || doc.activeElement === button) return;
    button.focus({preventScroll: true});
    button.scrollIntoView({block: "nearest", inline: "nearest", behavior: "instant"});
    previousChoice = button;
    if (button.dataset.mediaId) lastMediaId = button.dataset.mediaId;
  };
  const choices = (root: ParentNode, selector: string) => Array.from(root.querySelectorAll<HTMLButtonElement>(selector)).filter(button => !button.disabled);
  const move = (buttons: HTMLButtonElement[], direction: number) => {
    if (!buttons.length) return;
    const index = buttons.indexOf(doc.activeElement as HTMLButtonElement);
    const next = index < 0 ? (direction > 0 ? 0 : buttons.length - 1) : Math.max(0, Math.min(buttons.length - 1, index + direction));
    focus(buttons[next]!);
  };
  const modalChoices = (root: HTMLElement) => choices(root, "button");
  function initial(root: HTMLElement) {
    // A disabled primary is an in-flight action, not permission to fall back
    // to another action such as Play from beginning or Close.
    const primary = find(root, "[data-hw='primary']");
    if (primary) return primary.disabled ? null : primary;
    return find(root, ".target-option[aria-current='true']:not(:disabled)") ?? find(root, ".target-option:not(:disabled)") ?? modalChoices(root)[0] ?? null;
  }
  function syncFocus() {
    const shell = doc.querySelector<HTMLElement>(".device-shell");
    const overlay = shell && modal(shell);
    const scope = overlay ?? shell?.querySelector<HTMLElement>(".media-strip, .app-grid") ?? null;
    const changed = scope !== previousScope;
    if (changed) { previousScope = scope; previousChoice = null; }
    if (!scope) return;
    const active = doc.activeElement;
    if (scope.contains(active) && active instanceof HTMLButtonElement && !active.disabled) {
      previousChoice = active;
      if (active.dataset.mediaId) lastMediaId = active.dataset.mediaId;
      return;
    }
    // Do not steal a native select or a deliberate focus outside the home row.
    if (scope.contains(active) && active instanceof HTMLSelectElement) return;
    if (!changed && !overlay && active !== doc.body && active !== doc.documentElement) return;
    if (overlay) {
      if (previousChoice && scope.contains(previousChoice)) {
        if (!previousChoice.disabled) focus(previousChoice);
        return;
      }
      const preferred = initial(overlay);
      if (preferred) focus(preferred);
    } else {
      const cards = choices(scope, ".media-card, .app-card");
      const preferred = cards.find(b => b.dataset.mediaId && b.dataset.mediaId === lastMediaId) ?? cards[0];
      if (preferred) focus(preferred);
    }
  }
  function activate(shell: HTMLElement, code: string) {
    // Global shortcuts replace the current overlay via App's shared handlers.
    if (code === "Digit1") { click(find(shell, "[data-hw='home']")); return; }
    if (code === "Digit2") { click(find(shell, "[data-hw='remote']")); return; }
    if (code === "Digit4") { click(find(shell, "[data-hw='apps']")); return; }
    if (code === "Digit3") { click(find(shell, "[data-hw='target']")); return; }
    if (code === "KeyM") { click(find(shell, "[data-hw='settings']")); return; }
    const overlay = modal(shell);
    if (overlay) {
      if (code === "Escape") click(find(overlay, "[data-hw='close']"));
      else if (code === "Enter") {
        const active = modalChoices(overlay).find(button => button === doc.activeElement);
        if (active) click(active);
        else {
          const primary = find(overlay, "[data-hw='primary']");
          if (primary) { focus(primary); click(primary); }
          else { const preferred = initial(overlay); if (preferred) focus(preferred); }
        }
      }
      return;
    }
    const remote = shell.querySelector(".remote-layout");
    if (code === "Escape") {
      if (remote) click(find(remote, "[data-tv-key='BACK']"));
      else click(find(shell, "[data-hw='home']"));
    } else if (code === "Enter") {
      if (remote) click(find(remote, "[data-tv-key='OK']"));
      else {
        const buttons = choices(shell, ".media-card, .app-card");
        const active = buttons.find(button => button === doc.activeElement);
        if (active) click(active);
        else if (buttons[0]) focus(buttons[0]);
        else click(find(shell, "[data-hw='target']"));
      }
    }
  }
  function keydown(event: KeyboardEvent) {
    if (!codes.has(event.code) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const editable = event.target instanceof HTMLElement && event.target.matches("select,input,textarea,[contenteditable=true]");
    if (editable && !["Escape", "Digit1", "Digit2", "Digit3", "KeyM"].includes(event.code)) return;
    event.preventDefault();
    if (event.repeat || held.has(event.code)) return;
    held.add(event.code);
    const sleep = find(doc, ".sleep-screen");
    if (sleep) { if (event.code === "KeyM") settingsWoke = true; click(sleep); return; }
    if (event.code === "KeyM") {
      settingsLong = false; settingsWoke = false;
      settingsTimer = win.setTimeout(() => {
        settingsTimer = undefined; settingsLong = true;
        doc.dispatchEvent(new Event("mediathing:request-sleep"));
      }, 900);
      return;
    }
    const shell = doc.querySelector<HTMLElement>(".device-shell");
    if (shell) activate(shell, event.code);
  }
  function keyup(event: KeyboardEvent) {
    if (!held.delete(event.code)) return;
    event.preventDefault();
    if (event.code !== "KeyM") return;
    if (settingsTimer !== undefined) win.clearTimeout(settingsTimer);
    settingsTimer = undefined;
    if (!settingsLong && !settingsWoke && !find(doc, ".sleep-screen")) {
      const shell = doc.querySelector<HTMLElement>(".device-shell");
      if (shell) activate(shell, "KeyM");
    }
    settingsLong = false; settingsWoke = false;
  }
  function wheel(event: WheelEvent) {
    if (!event.deltaX || event.ctrlKey || event.altKey || event.metaKey) return;
    const sleep = find(doc, ".sleep-screen");
    if (sleep) { event.preventDefault(); wheelWakeUntil = Date.now() + 500; click(sleep); return; }
    if (Date.now() < wheelWakeUntil) { event.preventDefault(); return; }
    const shell = doc.querySelector<HTMLElement>(".device-shell");
    if (!shell) return;
    const overlay = modal(shell);
    if (overlay) { event.preventDefault(); move(modalChoices(overlay), Math.sign(event.deltaX)); return; }
    const remote = shell.querySelector(".remote-layout");
    event.preventDefault();
    if (remote) click(find(remote, `[data-tv-key='${event.deltaX < 0 ? "LEFT" : "RIGHT"}']`));
    else move(choices(shell, ".media-card, .app-card"), Math.sign(event.deltaX));
  }
  const reset = () => {
    held.clear();
    if (settingsTimer !== undefined) win.clearTimeout(settingsTimer);
    settingsTimer = undefined; settingsLong = false; settingsWoke = false;
  };
  const observer = new MutationObserver(syncFocus);
  observer.observe(doc.body, {childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"]});
  syncFocus();
  doc.addEventListener("keydown", keydown, true);
  doc.addEventListener("keyup", keyup, true);
  doc.addEventListener("wheel", wheel, {capture: true, passive: false});
  win.addEventListener("blur", reset);
  return () => {
    observer.disconnect();
    doc.removeEventListener("keydown", keydown, true);
    doc.removeEventListener("keyup", keyup, true);
    doc.removeEventListener("wheel", wheel, true);
    win.removeEventListener("blur", reset);
    reset();
  };
}
