import { joinProjectShards } from "@statewalker/cellb/tabs";
import { installPageWebSocket } from "@statewalker/cellb/page";
import { runChecks } from "./checks.ts";
const W = window as any; const q = new URLSearchParams(location.search); const app = `/__cellb/${q.get("app") ?? "app"}/`;
async function sw() { await navigator.serviceWorker.register("/cellb-sw.js", { type: "module", scope: "/" }); const r = await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise((k) => navigator.serviceWorker.addEventListener("controllerchange", k, { once: true })); return r.active!; }
W.ready = (async () => {
  const t = performance.now(); await sw(); installPageWebSocket({ passthrough: ["/__cellb/"] } as any);
  const config = await (await fetch(app + "wrangler.json")).json(); config.vars.PUBLIC_BASE_URL = location.origin;
  const manifest = await (await fetch(app + "cellb.json")).json(); const bundle = await (await fetch(app + "worker.js")).text();
  const assetFiles = new Map<string, Uint8Array>(await Promise.all(manifest.assets.map(async (p: string) => [p, new Uint8Array(await (await fetch(app + "assets" + p)).arrayBuffer())])) as any);
  const loaded = performance.now();
  await joinProjectShards({ name: "cfos", shards: Number(q.get("shards") ?? 1), spawn: () => new Worker("/__cellb/shard-worker.js", { type: "module" }), config, code: { bundle }, assetFiles, serviceWorker: sw, ...(q.get("bucket") ? { bucket: { idb: "cfos-cells", node: "tab" } as any } : {}) });
  for (;;) { const r = await fetch("/").catch(() => undefined); if (r?.ok) break; await new Promise((k) => setTimeout(k, 100)); }
  return `files ${Math.round(loaded - t)} ms, started ${Math.round(performance.now() - loaded)} ms`;
})();
W.check = async (o: any) => { await W.ready; return runChecks({ ...o, modelUrl: location.origin + "/__cellb/model/v1", socket: () => new WebSocket(location.origin.replace("http", "ws") + "/api"), log: (s) => console.log("LAB " + s) }); };
