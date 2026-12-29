// TypeScript must think it is not on Node while it evaluates (as fragments/org.statewalker.typescript/src/not-node.ts)
const p = globalThis.process;
export let restore = () => {};
if (p) {
  try { p.browser = true; } catch {}
  if (p.browser === true) restore = () => { try { delete p.browser; } catch {} };
  else { try { globalThis.process = undefined; } catch {} restore = () => { try { globalThis.process = p; } catch {} }; }
}
