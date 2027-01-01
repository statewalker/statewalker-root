import { build } from "esbuild"; import { rmSync, mkdirSync, copyFileSync, writeFileSync } from "node:fs"; import { gzipSync } from "node:zlib"; import { readFileSync } from "node:fs";
rmSync("dist", { recursive: true, force: true }); mkdirSync("dist/app", { recursive: true });
const o = { bundle: true, format: "esm", target: "es2022", minify: true, logLevel: "warning", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' } };
const apart = { name: "apart", setup(b) { b.onResolve({ filter: /three\.js$|paper-core\.js$/ }, (a) => a.kind === "dynamic-import" ? { path: a.path.includes("paper") ? "./paper.js" : "./three.js", external: true } : undefined); } };
await build({ ...o, entryPoints: ["src/main.ts"], outfile: "dist/app/main.js", plugins: [apart] });
await build({ ...o, entryPoints: ["src/three.ts"], outfile: "dist/app/three.js" });
await build({ ...o, entryPoints: ["node_modules/paper/dist/paper-core.js"], outfile: "dist/app/paper.js" });
copyFileSync("index.html", "dist/index.html");
for (const f of ["main", "three", "paper"]) { const b = readFileSync(`dist/app/${f}.js`); console.log(f, (b.length / 1000) | 0, "kB,", (gzipSync(b).length / 1000) | 0, "kB gz"); }
