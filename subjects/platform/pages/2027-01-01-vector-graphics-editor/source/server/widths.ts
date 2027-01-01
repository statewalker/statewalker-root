// pretext without a canvas: the widths of letters, and what their pairs change, recorded once in a browser.
import geist from "./geist-400.json";
const T = geist as { w: Record<string, number>; k: Record<string, number> };
(globalThis as any).OffscreenCanvas = class { getContext() { return { font: "", measureText(text: string) { const size = +/([\d.]+)px/.exec(this.font)![1] / 1000; let w = 0, last = ""; for (const c of text) { w += (T.w[c] ?? 600) + (T.k[last + c] ?? 0); last = c; } return { width: w * size }; } }; } };
