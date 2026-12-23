import { DurableObject } from "cloudflare:workers";
const code = (v) => ({ compatibilityDate: "2026-09-04", mainModule: "m.js", modules: { "m.js": `import { DurableObject } from "cloudflare:workers";
export class App extends DurableObject { put(x) { this.ctx.storage.kv.put("k", x); return "${v} wrote " + x; } get() { return "${v} reads " + this.ctx.storage.kv.get("k"); } }` } });
export class Root extends DurableObject {
  app(v) { return this.ctx.facets.get("app", () => ({ class: this.env.LOADER.get("code-" + v, () => code(v)).getDurableObjectClass("App") })); }
  async run() { const out = [await this.app("v1").put("hello"), await this.app("v1").get()]; this.ctx.facets.abort("app", new Error("new code")); out.push(await this.app("v2").get()); return out; }
}
export default { async fetch(_r, env) { try { return Response.json(await env.ROOT.getByName("a").run()); } catch (e) { return new Response(String(e.stack), { status: 500 }); } } };
