import { host } from "./host-shim.js";
export const blob = {
  async get(k) { const b = await host().api.blobGet(k); if (b === undefined || b === null) throw new Error("ValTownBlobNotFoundError"); return new Response(b); },
  async set(k, v) { await host().api.blobSet(k, new Uint8Array(await new Response(v).arrayBuffer())); },
  async getJSON(k) { const b = await host().api.blobGet(k); return b ? JSON.parse(new TextDecoder().decode(b)) : undefined; },
  setJSON(k, v) { return this.set(k, JSON.stringify(v)); },
  list: (p) => host().api.blobList(p ?? ""), delete: (k) => host().api.blobDelete(k),
};
