// workbench page on :4100; :4101 = camelAI on an origin of its own, its framing headers replaced
import http from 'node:http'
const page = `<!doctype html><title>workbench</title><body style="margin:0"><iframe id=f style="width:1200px;height:800px;border:0" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe><script>f.src=new URLSearchParams(location.search).get('src')</script>`
http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(page) }).listen(4100)
http.createServer((q, s) => {
  const h = { ...q.headers, host: 'localhost:3001' }
  // the application compares Origin with its own URL: name its own origin where the browser named ours
  if (h.origin === 'http://localhost:4101') h.origin = 'http://localhost:3001'
  if (h.referer) h.referer = h.referer.replace('localhost:4101', 'localhost:3001')
  const r = http.request({ host: 'localhost', port: 3001, method: q.method, path: q.url, headers: h }, (a) => {
    const o = { ...a.headers }; delete o['x-frame-options']
    if (o['content-security-policy']) o['content-security-policy'] = String(o['content-security-policy']).replace("frame-ancestors 'self'", 'frame-ancestors http://localhost:4100')
    s.writeHead(a.statusCode, o); a.pipe(s)
  }); r.on('error', (e) => { s.writeHead(502); s.end(String(e)) }); q.pipe(r)
}).listen(4101)
