// Dragging, declared with Dragology: a gesture is a small state, where that state puts the point
// that was grabbed, which states it can reach, and what a state does to the drawing. Dragology
// finds the state that brings the grabbed point under the pointer; our renderer shows it.
import { createElement, type ReactElement } from "react";
import { dragSpecToBehavior, type DragBehavior, type DragInitContext, type DragSpec, type DragSpecBuilder, getElementPositionCheap, type Svgx, Vec2 } from "dragology";
import type { Point } from "./matrix.js";
import type { Editor } from "./editor.js";
import type { Drag, Press } from "./tools.js";

export type Keys = Pick<Press, "shift" | "alt" | "ctrl">;
export interface Gesture<S extends object> {
  start: S;
  /** Where `s` puts the grabbed point, in the coordinates of the drawing. */
  grab(s: S): Point;
  /** The states that can be reached; asked again when Shift, Alt or Ctrl is pressed or let go. */
  spec(d: DragSpecBuilder<S>, keys: Keys): DragSpec<S>;
  /** Makes the drawing what it is in `s`. The last one shown is what stays. */
  show(s: S): void;
  done?(kept: boolean, s: S): void;
}
export let cost = { frames: 0, ms: 0 };
/** One step to take back, whatever the gesture did on the way. */
export function gesture<S extends object>(e: Editor, a: Press, g: Gesture<S>): Drag {
  const { view } = e, zoom = () => view.zoom; let s = g.start, keys = "", run: DragBehavior<S> | undefined, d: DragSpecBuilder<S> | undefined;
  // What Dragology sees of the drawing: one element, standing where the grabbed point is, in pixels from the first press.
  const draggable = (p: { state: S; d: DragSpecBuilder<S> }): Svgx => { d ??= p.d; const q = g.grab(p.state); return createElement("g", { id: "grabbed", transform: `translate(${(q.x - a.p.x) * zoom()},${(q.y - a.p.y) * zoom()})` }) as ReactElement as Svgx; };
  const ctx: DragInitContext<S> = { draggable, draggedPath: "grabbed/", draggedId: "grabbed", anchorPos: Vec2(0), startState: g.start, debug: { varyVisualizer: false } };
  getElementPositionCheap(ctx, g.start); // gives the builder, which the package exports as a type only
  e.scene.begin();
  const end = (kept: boolean) => { if (kept) e.scene.commit(); else e.scene.cancel(); g.done?.(kept, s); e.guides = []; e.hint = ""; e.target = undefined; e.changed(); };
  return {
    move(b) {
      const now = `${b.shift}${b.alt}${b.ctrl}`, t = performance.now(); if (now !== keys) { keys = now; run = dragSpecToBehavior(g.spec(d!, b), ctx); }
      s = run!({ pointer: Vec2((b.p.x - a.p.x) * zoom(), (b.p.y - a.p.y) * zoom()) }).dropState; cost.frames++; cost.ms += performance.now() - t; g.show(s);
    },
    end(_, far) { end(far); }, cancel() { end(false); },
  };
}
