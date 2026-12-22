// CamelRun's self-host bundle as a CellB project. make-camelrun.mjs <out> <issuer> [camelfs-url]
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
const [out, issuer, fs = "", backend = fs ? "http" : "cloudflare"] = process.argv.slice(2), R = "/home/user/qaml-ai/run/v2";
const strip = (s) => new Function(`return (${s.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n")})`)();
const c = strip(readFileSync(R + "/self-host/wrangler.celld.jsonc", "utf8")); delete c.$schema; delete c.containers; c.main = "index.js";
Object.assign(c.vars, JSON.parse(readFileSync("env.json", "utf8")).camelrun, { TOOL_IDENTITY_ISSUER: issuer, CAMELFS_BACKEND: backend }); if (!fs) delete c.vars.CAMELFS_BACKEND; // unset: Durable Object storage, and http://127.0.0.1 callbacks stay allowed
if (fs) Object.assign(c.vars, { CAMELFS_URL: fs, CAMELFS_SIGNING_KEY: process.env.CAMELFS_SIGNING_KEY });
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
for (const f of ["index.js", "b81beaa4c576b0984f43343a078b1d9d2b870a1c-quickjs.wasm"]) cpSync(R + "/dist/self-host/" + f, out + "/" + f);
writeFileSync(out + "/wrangler.json", JSON.stringify(c, null, 1), { mode: 0o600 });
