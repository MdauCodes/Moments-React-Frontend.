// One shared tab-title flasher for the loud admin alerts (new order, return request). Several can
// flash at once; the real page title is saved exactly once, when the first flash starts, and put
// back when the last one stops, so a flashing text can never be mistaken for the real title.

let realTitle: string | null = null;
const active = new Map<symbol, string>();
let timer: ReturnType<typeof setInterval> | null = null;
let on = true;

function tick() {
  if (realTitle === null) return;
  const texts = [...active.values()];
  const text = texts[Math.floor(Date.now() / 800) % texts.length] ?? texts[0];
  document.title = on ? text : realTitle;
  on = !on;
}

/** Starts flashing `text` in the tab title. Returns a function that stops this flash. */
export function startTitleFlash(text: string): () => void {
  const id = Symbol("titleFlash");
  if (active.size === 0) {
    realTitle = document.title;
    on = true;
    timer = setInterval(tick, 800);
  }
  active.set(id, text);
  return () => {
    if (!active.delete(id)) return;
    if (active.size === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      if (realTitle !== null) document.title = realTitle;
      realTitle = null;
    }
  };
}
