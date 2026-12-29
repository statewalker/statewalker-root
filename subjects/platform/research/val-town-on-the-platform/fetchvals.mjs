import {mkdirSync,writeFileSync} from "node:fs"; import {dirname} from "node:path";
const names=["templates/react-hono-starter","templates/hono-jsx-starter","templates/basic-html-starter","templates/form-to-sqlite","templates/uptime-monitor-email-alert","examples/cached-api-proxy","templates/rss-to-email-digest"];
await Promise.all(names.map(async n=>{const v=await (await fetch(`https://api.val.town/v2/alias/vals/${n}`)).json();
 const fs=(await (await fetch(`https://api.val.town/v2/vals/${v.id}/files?path=&recursive=true&limit=100&offset=0`)).json()).data;
 writeFile(`vals/${n}/_meta.json`,JSON.stringify({id:v.id,files:fs.map(f=>[f.path,f.type])},null,1));
 for(const f of fs.filter(f=>f.type!=="directory")){const r=await fetch(`https://api.val.town/v2/vals/${v.id}/files/content?path=${encodeURIComponent(f.path)}`); writeFile(`vals/${n}/${f.path}`,await r.text()); if(!r.ok)console.log(n,f.path,r.status)}
 console.log(n,fs.map(f=>f.path+":"+f.type).join(" "))}));
function writeFile(p,t){mkdirSync(dirname(p),{recursive:true});writeFileSync(p,t)}
