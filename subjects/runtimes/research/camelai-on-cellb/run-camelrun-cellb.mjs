import { loadProject } from "@statewalker/cellb/node"; import { serveNode } from "./serve-node.ts";
const [dir = "cr", port = "8788", data = "data-camelrun"] = process.argv.slice(2);
let h = async () => new Response("starting", { status: 503 }); const s = await serveNode((r) => h(r), { port: +port });
const t = Date.now(); const p = await loadProject(dir, { data }); h = (r) => p.fetch(r);
process.on("SIGTERM", async () => { await p.close(); process.exit(0); });
console.log("loaded in", Date.now() - t, "ms; unsupported:", p.unsupported, s.url, "rss", Math.round(process.memoryUsage().rss / 1e6), "MB");
