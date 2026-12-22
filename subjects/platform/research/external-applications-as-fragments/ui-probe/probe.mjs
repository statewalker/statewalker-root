import { createRequire } from 'node:module'
import { readdirSync } from 'node:fs'
const store='/home/user/cloudflare/cloudflare-os/node_modules/.pnpm/'
const d=readdirSync(store).find(n=>/^playwright-core@/.test(n))
const { chromium } = createRequire(import.meta.url)(store+d+'/node_modules/playwright-core')
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
async function run(name, src, act) {
  const c = await b.newContext({ viewport: { width: 1200, height: 800 } }); const p = await c.newPage()
  const log = []; p.on('console', m => m.type()==='error' && log.push(m.text().slice(0,220)))
  p.on('websocket', w => log.push('ws '+w.url()))
  await p.goto('http://localhost:4100/?src=' + encodeURIComponent(src))
  await p.waitForTimeout(6000)
  const f = p.frames()[1]
  console.log('##', name, f?.url(), JSON.stringify((await f?.evaluate(()=>document.body?.innerText?.slice(0,300)).catch(e=>'ERR '+e.message))))
  if (act) await act(p, f).catch(e => console.log('act failed', e.message.slice(0,600)))
  await p.screenshot({ path: `/tmp/probe/${name}.png` }); console.log([...new Set(log)].slice(0,8)); await c.close()
}
const which = process.argv[2]
if (which==='camel') {
  await run('camel-direct', 'http://localhost:3001/chat')
  await run('camel-proxied', 'http://localhost:4101/chat', async (p, f) => {
    const r = await f.evaluate(async () => { const r = await fetch('/api/chat-groups/move-thread',{method:'POST',headers:{'content-type':'application/json'},body:'{}'}); return r.status+' '+(await r.text()).slice(0,200) }); console.log('POST', r)
  })
}
if (which==='cfos') await run('cfos-direct', 'http://localhost:8787/signup', async (p, f) => {
  for (const i of await f.locator('input').all()) console.log(await i.getAttribute('type'), await i.getAttribute('name'), await i.getAttribute('id'))
  const u=f.locator('input:not([type=password])').first(); await u.fill('alice'+Date.now()%1e5)
  for (const i of await f.locator('input[type=password]').all()) await i.fill('correct-horse-battery')
  await f.locator('button[type=submit]').click(); await p.waitForTimeout(6000)
  console.log('after', f.url(), JSON.stringify((await f.evaluate(()=>document.body.innerText.slice(0,500)))), await f.evaluate(()=>!!localStorage.getItem('authToken')))
})
await b.close()
