import { DurableObject } from "cloudflare:workers";
import { serve } from "./volar.js";
export class Lsp extends DurableObject {
  async fetch() {
    const [page, own] = Object.values(new WebSocketPair());
    own.accept();
    serve(own);
    return new Response(null, { status: 101, webSocket: page });
  }
}
export default { fetch: (r, env) => env.LSP.get(env.LSP.idFromName("a")).fetch(r) };
