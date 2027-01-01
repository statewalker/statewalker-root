// A drag: a small state, where that state puts the point that was grabbed, which states can be
// reached, and what a state does to the drawing. What can be reached is plain data (reach.ts), worked
// out once; the same gesture gives it here and in the Durable Object that holds the drawing.
import { follow, type Reach, Reaches } from "./reach.js";
import type { Point } from "./matrix.js";
import type { Editor } from "./editor.js";
import type { Drag, Press } from "./tools.js";

export type Keys = Pick<Press, "shift" | "alt" | "ctrl">;
export interface Gesture<S extends object> {
  start: S;
  /** Where `s` puts the grabbed point, in the coordinates of the drawing. */
  grab(s: S): Point;
  /** The states that can be reached; asked again when Shift, Alt or Ctrl is pressed or let go. */
  reach(d: Reaches<S>, keys: Keys): Reach;
  /** Something else that changes what can be reached. */
  also?(): string | undefined;
  /** Makes the drawing what it is in `s`. The last one shown is what stays. */
  show(s: S): void;
  done?(kept: boolean, s: S): void;
}
export let cost = { frames: 0, ms: 0, asked: 0, bytes: 0 };
/** One step to take back, whatever the gesture did on the way. */
export function gesture<S extends object>(e: Editor, a: Press, g: Gesture<S>): Drag {
  const d = new Reaches(g.grab, 0.1 / e.view.zoom); let s = g.start, keys = "", now: Reach, way = "";
  e.scene.begin();
  const end = (kept: boolean) => { if (kept) e.scene.commit(); else e.scene.cancel(); g.done?.(kept, s); e.guides = []; e.hint = ""; e.target = undefined; e.changed(); };
  return {
    reach: (k) => g.reach(d, k),
    move(b) {
      const k = `${b.shift}${b.alt}${b.ctrl}${g.also?.()}`, t = performance.now(); if (k !== keys && !e.given) { keys = k; way = ""; const text = JSON.stringify(g.reach(d, b)); now = JSON.parse(text); cost.asked++; cost.bytes += text.length; }
      if (e.given) now = e.given; const f = follow<S>(now, b.p, way); s = f.s; way = f.way; cost.frames++; cost.ms += performance.now() - t; g.show(s);
    },
    end(_, far) { end(far); }, cancel() { end(false); },
  };
}
