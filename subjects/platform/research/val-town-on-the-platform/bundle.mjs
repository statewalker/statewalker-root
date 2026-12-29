// A val's folder -> modules for a Worker Loader. No change to the val's sources.
import { build, transform } from "esbuild";
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, posix } from "node:path";
const walk=(d,p="")=>readdirSync(join(d,p)).flatMap(n=>statSync(join(d,p,n)).isDirectory()?walk(d,posix.join(p,n)):[posix.join(p,n)]);
const std={ "sqlite":"std-sqlite.js","blob":"std-blob.js","email":"std-email.js","utils":"std-utils.js" };
export async function bundleVal(name){
  const dir=`vals/${name}`, t=performance.now();
  const meta=JSON.parse(readFileSync(`${dir}/_meta.json`,"utf8")).files;
  const paths=walk(dir).filter(p=>p!=="_meta.json");
  const entries=meta.filter(([,t])=>t==="http"||t==="interval"||t==="email");
  const files={};
  for(const p of paths){ const src=readFileSync(join(dir,p),"utf8"); let js;
    if(/\.(tsx?|jsx|js)$/.test(p)) js=(await transform(src.replace(/(["'])npm:/g,"$1https://esm.sh/"),{loader:p.split(".").pop(),jsx:"automatic"})).code.replace(/(["'])react\/jsx-/g,"$1https://esm.sh/react/jsx-");
    files["/"+p]={text:src,js}; }
  const entry=`import {serve} from "host-shim"; import "std-utils.js?init";
${process.env.STATIC?entries.map(([p])=>`import * as m_${p.replace(/\W/g,"_")} from ${JSON.stringify("./"+p)};`).join("\n"):""}
export default serve({${entries.map(([p,t])=>`${JSON.stringify(p)}:{type:${JSON.stringify(t)},load:${process.env.STATIC?`async()=>m_${p.replace(/\W/g,"_")}`:`()=>import(${JSON.stringify("./"+p)})`}}`).join(",")}});`;
  const r=await build({ stdin:{contents:entry,resolveDir:join(process.cwd(),dir),sourcefile:"_entry.js"}, bundle:true, write:false, format:"esm", platform:"node", target:"es2022", jsx:"automatic", minify:false, banner:{js:`import {createRequire as __cr} from "node:module"; const require=__cr("file:///val.js");`},
    external:["cloudflare:*","node:*"],
    plugins:[{name:"val-town",setup(b){
      b.onResolve({filter:/^host-shim$/},()=>({path:join(process.cwd(),"town/host-shim.js")}));
      b.onResolve({filter:/^std-utils\.js\?init$/},()=>({path:join(process.cwd(),"town/std-utils.js")}));
      b.onResolve({filter:/^val-files$/},()=>({path:"files",namespace:"val"}));
      b.onLoad({filter:/.*/,namespace:"val"},()=>({contents:JSON.stringify({name,files}),loader:"json"}));
      b.onResolve({filter:/^https:\/\/esm\.town\/v\/std\/(\w+)/},a=>{const m=/std\/(\w+)/.exec(a.path)[1]; if(!std[m])return{errors:[{text:`std/${m} has no stand-in`}]}; return{path:join(process.cwd(),"town",std[m])}});
      b.onResolve({filter:/^npm:/},a=>{const m=/^npm:((?:@[^/]+\/)?[^@/]+)(?:@[^/]+)?(\/.*)?$/.exec(a.path); return b.resolve(m[1]+(m[2]??""),{kind:a.kind,resolveDir:process.cwd()})});
    }}]});
  return { ms:Math.round(performance.now()-t), code:r.outputFiles[0].text, entries };
}
