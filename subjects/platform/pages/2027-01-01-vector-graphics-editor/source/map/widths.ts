// pretext and the words of a tile without a canvas: widths of letters and pairs, recorded once in a browser.
import all from "./out/geist.json";
const T = all as Record<string, { w: Record<string, number>; k: Record<string, number> }>;
(globalThis as any).OffscreenCanvas = class { getContext() { return { font: "", measureText(text: string) { const t = T[parseInt(this.font) >= 600 ? "600" : "400"], size = +/([\d.]+)px/.exec(this.font)![1] / 1000; let w = 0, last = ""; for (const c of text) { w += (t.w[c] ?? 600) + (t.k[last + c] ?? 0); last = c; } return { width: w * size }; } }; } };
