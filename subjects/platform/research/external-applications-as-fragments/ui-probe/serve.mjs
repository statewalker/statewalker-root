import http from 'node:http'; import { readFileSync, readdirSync } from 'node:fs'; import { extname } from 'node:path'
const css=readdirSync('/tmp/probe/lib').find(f=>f.endsWith('.css'))
http.createServer((q,s)=>{ let p=new URL(q.url,'http://x').pathname; if(p==='/')p='/host/index.html'; if(p==='/lib/style.css')p='/lib/'+css
 try{const b=readFileSync('/tmp/probe'+p);s.setHeader('content-type',{'.js':'text/javascript','.css':'text/css','.html':'text/html'}[extname(p)]??'application/octet-stream');s.end(b)}catch{s.writeHead(404);s.end()} }).listen(4102)
