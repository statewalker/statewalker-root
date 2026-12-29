import { files, name } from "val-files";
const types = { html: "text/html", css: "text/css", svg: "image/svg+xml", js: "text/javascript", ts: "text/javascript", tsx: "text/javascript", md: "text/markdown", json: "application/json" };
export const parseVal = () => ({ handle: name.split("/")[0], valName: name.split("/")[1], links: { self: { val: `/source/${name}` } } });
export const readFile = async (p) => files[p.startsWith("/") ? p : "/" + p].text;
export const immutableFileUrl = (p) => `/__immutable/v1${p}`;
export const serveFile = (p) => { const f = files[p]; return f ? new Response(f.js ?? f.text, { headers: { "content-type": types[p.split(".").pop()] ?? "text/plain" } }) : new Response("Not found", { status: 404 }); };
export const serveImmutableFile = (p) => serveFile(p.replace(/^\/__immutable\/[^/]+/, ""));
export const staticHTTPServer = () => (req) => { const p = new URL(req.url).pathname; return serveFile(p === "/" ? "/index.html" : p); };
