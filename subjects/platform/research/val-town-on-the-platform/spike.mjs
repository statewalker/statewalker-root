import { bundleVal } from "./bundle.mjs"; import { writeFileSync } from "node:fs"; import { build } from "esbuild";
const names=["templates/react-hono-starter","templates/hono-jsx-starter","templates/basic-html-starter","templates/form-to-sqlite","templates/uptime-monitor-email-alert","examples/cached-api-proxy","templates/rss-to-email-digest"];
const vals={}; for(const n of names){ const r=await bundleVal(n); vals[n]={version:1,...r}; console.log("bundle",n,r.ms+"ms",(r.code.length/1024|0)+"KB"); }
writeFileSync("town/vals.json",JSON.stringify(vals));
writeFileSync("town/wrangler.json",JSON.stringify({name:"town",main:"worker.js",compatibility_date:"2026-11-01",compatibility_flags:["nodejs_compat"],worker_loaders:[{binding:"LOADER"}],durable_objects:{bindings:[{name:"VAL",class_name:"ValDO"}]},migrations:[{tag:"v1",new_sqlite_classes:["ValDO"]}]}));
const hosts={ async cellb(){ const {loadProject}=await import("@statewalker/cellb/node"); const p=await loadProject("./town"); return {fetch:(u,i)=>p.fetch(new Request("http://x"+u,{redirect:"manual",...i})),close:()=>p.close()}; },
 async workerd(){ const {Miniflare,convertV4MiniflareOptions:cv}=await import("miniflare"); const o=await build({entryPoints:["town/worker.js"],bundle:true,write:false,format:"esm",external:["cloudflare:*","node:*"]});
  const m=new Miniflare(cv({modules:true,script:o.outputFiles[0].text,compatibilityDate:"2026-11-01",compatibilityFlags:["nodejs_compat"],workerLoaders:{LOADER:{}},durableObjects:{VAL:{className:"ValDO",useSQLite:true}}})); return {fetch:(u,i)=>m.dispatchFetch("http://x"+u,{redirect:"manual",...i}),close:()=>m.dispose()}; } };
for(const h of process.argv.slice(2)){ console.log("\n=====",h); const p=await hosts[h]();
 const go=async(l,u,i)=>{const t=performance.now(); try{const r=await p.fetch(u,i); const x=await r.text(); console.log(l,r.status,Math.round(performance.now()-t)+"ms",x.replace(/\s+/g," ").slice(0,150)); return x}catch(e){console.log(l,"THREW",String(e).slice(0,200))}};
 await go("html","/templates/basic-html-starter/"); await go("html css","/templates/basic-html-starter/style.css");
 await go("react page","/templates/react-hono-starter/"); await go("react client","/templates/react-hono-starter/__immutable/v1/frontend/index.tsx");
 await go("hono","/templates/hono-jsx-starter/"); await go("hono inc","/templates/hono-jsx-starter/api/increment",{method:"POST"}); await go("hono inc warm","/templates/hono-jsx-starter/api/increment",{method:"POST"});
 await go("form","/templates/form-to-sqlite/"); await go("submit","/templates/form-to-sqlite/submit",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:"name=Ada&email=a@example.org&message=hi"});
 const s=await go("submissions","/templates/form-to-sqlite/submissions"); console.log("  row stored:",/Ada/.test(s??""),/Submissions \(1\)/.test(s??""));
 await go("cached (empty: 503)","/examples/cached-api-proxy/");
 for(const n of ["templates/uptime-monitor-email-alert","templates/rss-to-email-digest","examples/cached-api-proxy"]) await go("cron "+n,`/${n}/_cron`);
 await new Promise(r=>setTimeout(r,6000));
 for(const n of ["templates/uptime-monitor-email-alert","templates/rss-to-email-digest","examples/cached-api-proxy"]) await go("log "+n,`/${n}/_logs`);
 await p.close(); }
process.exit(0);
