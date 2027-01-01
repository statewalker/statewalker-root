// MapLibre draws all areas of a layer, then all lines, then all words. A drawing has one order from
// the bottom to the top. So objects are dealt into slots, each with a layer for areas, for lines and
// for words: an object goes into the slot of what it lies on where that keeps the order, else into the next.
import RBush from "rbush";
import type { Box } from "../src/matrix.js";
import type { Node, Scene } from "../src/scene.js";
import { drawnBox, passes } from "./parts.js";
import { kindOf } from "../src/kinds.js";

export interface Placed { id: string; node: Node; box: Box; i: number; slot: number; last: number; minX: number; minY: number; maxX: number; maxY: number }
export function deal(scene: Scene) {
  const tree = new RBush<Placed>(), all: Placed[] = []; let count = 0;
  const visit = (parent: string | null) => {
    for (const n of scene.children(parent)) {
      if (n.hidden) continue; if (kindOf(n).holds) { visit(n.id); continue; }
      const box = drawnBox(n, scene); if (!box) continue; const [first, last] = passes(n, scene), q = { minX: box.x, minY: box.y, maxX: box.x + box.w, maxY: box.y + box.h }; let slot = 0;
      for (const e of tree.search(q)) slot = Math.max(slot, e.last <= first ? e.slot : e.slot + 1);
      const p = { id: n.id, node: n, box, i: all.length, slot, last, ...q }; all.push(p); tree.insert(p); count = Math.max(count, slot + 1);
    }
  };
  visit(null); return { tree, all, count };
}
