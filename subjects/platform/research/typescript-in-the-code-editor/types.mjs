// Two ways to give TypeScript's language service a package's types: `npm` (the registry's tarballs,
// their declarations unpacked at /node_modules) and `esm` (esm.sh's X-TypeScript-Types header, then
// what each declaration imports). Usage: node --expose-gc types.mjs npm|esm|none <package>|all
import ts from "typescript-js";
import fs from "node:fs";
import zlib from "node:zlib";
const LIB = "/@lib/",
  libdir = "node_modules/typescript-js/lib/";
const files = new Map();
const ext = new Map(); // url path -> text
const opts = {
  target: 9,
  module: 99,
  moduleResolution: 100,
  jsx: 4,
  strict: true,
  skipLibCheck: true,
  noEmit: true,
  allowImportingTsExtensions: true,
  types: [],
  lib: undefined,
};
let stat = { requests: 0, bytes: 0, files: 0 };
const f = async (u) => {
  stat.requests++;
  const r = await fetch(u);
  if (!r.ok) throw Error(r.status + " " + u);
  return r;
};
// npm tarballs, only declarations and package.json, unpacked at /node_modules
function untar(buf) {
  const out = [];
  let o = 0,
    long;
  while (o < buf.length - 512) {
    const h = buf.subarray(o, o + 512);
    const s = (a, b) => h.subarray(a, b).toString().replace(/\0.*$/s, "");
    let name = s(0, 100);
    if (!name) break;
    const size = parseInt(s(124, 136), 8) || 0,
      type = s(156, 157),
      pre = s(345, 500);
    const d = buf.subarray(o + 512, o + 512 + size);
    if (type === "L") long = d.toString().replace(/\0.*$/s, "");
    else if (type === "x") {
      const m = / path=([^\n]+)/.exec(d.toString());
      if (m) long = m[1];
    } else {
      if (long) name = long;
      else if (pre) name = pre + "/" + name;
      long = undefined;
      if (type === "0" || type === "") out.push([name.replace(/^[^/]+\//, ""), d.toString()]);
    }
    o += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}
async function tarball(name, range = "latest", seen = new Set()) {
  if (seen.has(name)) return;
  seen.add(name);
  let v;
  try {
    v = await (
      await f(`https://registry.npmjs.org/${name.replace("/", "%2f")}/${encodeURIComponent(range)}`)
    ).json();
  } catch (e) {
    v = await (await f(`https://registry.npmjs.org/${name.replace("/", "%2f")}/latest`)).json();
  }
  const gz = Buffer.from(await (await f(v.dist.tarball)).arrayBuffer());
  stat.bytes += gz.length;
  let any = false;
  for (const [p, t] of untar(zlib.gunzipSync(gz)))
    if (p === "package.json" || /\.d\.[cm]?ts$/.test(p)) {
      if (p !== "package.json") any = true;
      files.set(`/node_modules/${name}/${p}`, t);
      stat.files++;
      stat.text = (stat.text || 0) + t.length;
    }
  if (!any && !name.startsWith("@types/"))
    await tarball("@types/" + name.replace(/^@/, "").replace("/", "__"), "latest", seen).catch(
      () => {},
    );
  if (any) for (const [d, r] of Object.entries(v.dependencies ?? {})) await tarball(d, r, seen);
}
// esm.sh: X-TypeScript-Types, then what it imports
const map = new Map();
async function esm(spec) {
  const r = await f("https://esm.sh/" + spec);
  await r.arrayBuffer();
  const t = r.headers.get("x-typescript-types");
  if (!t) return;
  map.set(spec, t);
  await grab(t);
}
const got = new Set();
async function grab(u) {
  if (got.has(u)) return;
  got.add(u);
  let r;
  try {
    r = await f(u);
  } catch (e) {
    stat.missing = (stat.missing || 0) + 1;
    return;
  }
  const t = await r.text();
  ext.set(u, t);
  stat.files++;
  stat.bytes += t.length;
  const i = ts.preProcessFile(t, true, false);
  await Promise.all(
    [...i.importedFiles, ...i.referencedFiles].map(async ({ fileName: s }) => {
      let n;
      if (/^https:/.test(s)) n = s;
      else if (/^[./]/.test(s) || i.referencedFiles.some((x) => x.fileName === s))
        n = new URL(s, u).href;
      else return;
      n = n.replace(/\.(m|c)?js$/, ".d.$1ts");
      await grab(n);
    }),
  );
}
const read = (p) =>
  p.startsWith(LIB)
    ? fs.existsSync(libdir + p.slice(LIB.length))
      ? fs.readFileSync(libdir + p.slice(LIB.length), "utf8")
      : undefined
    : (files.get(p) ?? ext.get(p));
const host = {
  getCompilationSettings: () => opts,
  getScriptFileNames: () => ["/main.tsx"],
  getScriptVersion: () => "1",
  getScriptSnapshot: (p) => {
    const t = read(p);
    return t === undefined ? undefined : ts.ScriptSnapshot.fromString(t);
  },
  getCurrentDirectory: () => "/",
  getDefaultLibFileName: () => LIB + "lib.es2022.full.d.ts",
  fileExists: (p) => read(p) !== undefined,
  readFile: read,
  directoryExists: (d) =>
    d === "/" || [...files.keys()].some((k) => k.startsWith(d.replace(/\/?$/, "/"))),
  getDirectories: () => [],
};
const [, , mode, pkg = "none"] = process.argv;
const cases = {
  none: ["const c = [1];\nc.", "map"],
  all: [
    'import { useState } from "react";\nimport { Hono } from "hono";\nimport { z } from "zod";\nimport { h } from "preact";\nimport ValTown from "@valtown/sdk";\nconst c = new ValTown();\nc.',
    "emails",
  ],
  "@valtown/sdk": [
    'import ValTown from "@valtown/sdk";\nconst c = new ValTown({ bearerToken: "x" });\nconst n: number = "s";\nc.',
    "emails",
  ],
  preact: [
    'import { h, render } from "preact";\nimport { useState } from "preact/hooks";\nconst [n] = useState(1);\nexport const V = () => h("p", null, n);\nn.',
    "toFixed",
  ],
  react: [
    'import { useState } from "react";\nconst [n] = useState(1);\nexport const V = () => <p>{n}</p>;\nn.',
    "toFixed",
  ],
  hono: [
    'import { Hono } from "hono";\nconst c = new Hono();\nc.get("/", (x) => x.text("a"));\nc.',
    "route",
  ],
  zod: ['import { z } from "zod";\nconst c = z.object({ a: z.string() });\nc.', "parse"],
};
const [src, want] = cases[pkg];
files.set("/main.tsx", src);
const t0 = performance.now();
if (mode === "npm")
  await Promise.all(
    (pkg === "all" ? ["react", "hono", "zod", "preact", "@valtown/sdk"] : [pkg]).map((p) =>
      tarball(p),
    ),
  );
else if (mode === "esm") {
  for (const s of new Set([...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]))) await esm(s);
  if (pkg === "react") await esm("react/jsx-runtime");
  host.resolveModuleNameLiterals = (ls, from) =>
    ls.map((l) => {
      const s = l.text;
      let u = map.get(s);
      if (!u && /^https:/.test(s)) u = s;
      if (!u && /^[./]/.test(s) && /^https:/.test(from)) u = new URL(s, from).href;
      u = u?.replace(/\.(m|c)?js$/, ".d.$1ts");
      return {
        resolvedModule:
          u && ext.has(u)
            ? {
                resolvedFileName: u,
                extension: /\.d\.mts$/.test(u)
                  ? ".d.mts"
                  : /\.d\.cts$/.test(u)
                    ? ".d.cts"
                    : ".d.ts",
                isExternalLibraryImport: true,
              }
            : undefined,
      };
    });
}
const t1 = performance.now();
global.gc?.();
const m0 = process.memoryUsage().heapUsed;
const s = ts.createLanguageService(host, ts.createDocumentRegistry(true, "/"));
const c = s.getCompletionsAtPosition("/main.tsx", src.length, {});
const t2 = performance.now();
const d = [...s.getSemanticDiagnostics("/main.tsx")].map(
  (x) => x.code + " " + ts.flattenDiagnosticMessageText(x.messageText, " ").slice(0, 90),
);
const t3 = performance.now();
s.getCompletionsAtPosition("/main.tsx", src.length, {});
global.gc?.();
console.log(
  JSON.stringify({
    mode,
    pkg,
    ...stat,
    fetchMs: (t1 - t0) | 0,
    firstMs: (t2 - t1) | 0,
    diagMs: (t3 - t2) | 0,
    heapMB: ((process.memoryUsage().heapUsed - m0) / 1e6) | 0,
    programFiles: s.getProgram().getSourceFiles().length,
    found: !!c?.entries.some((e) => e.name === want),
    entries: c?.entries.length,
    d,
  }),
);
