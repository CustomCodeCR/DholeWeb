import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const source = read('src/modules/pricing/components/PricingAlternativeWizardCrystal.vue')
const styles = [...source.matchAll(/<style scoped>([\s\S]*?)<\/style>/g)].map(match => match[1]).join('\n')
const responsive = read('src/assets/responsive-polish.css')
const metrics = source.match(/data-testid="pricing-p7-financial-summary"[^>]*>([\s\S]*?)<\/div>/)[1]
  .replace(/\s+:class="[^"]*"|\s+v-if="[^"]*"/g, '')
  .replace(/\{\{[^}]+\}\}/g, '₡ 1,234,567.89')

test('P7 financial CSS remains sticky and unclipped on desktop and mobile scrollports', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'dhole-p7-sticky-'))
  let browser, ws
  try {
    const page = join(temp, 'index.html')
    const fixture = (nested, dark) => `<!doctype html><html><head><style>
      *{box-sizing:border-box} body{margin:0;font:14px Arial}
      :root{--dh-sticky-header-offset:84px;--dh-card-solid:${dark ? '#181c23' : '#ffffff'};
        --dh-card:var(--dh-card-solid);--dh-text:${dark ? '#fff' : '#111'};--dh-border:#999;
        --dh-border-strong:#777;--dh-primary-rgb:0 120 190;--dh-text-muted:#777;}
      .test-header{position:sticky;top:0;height:76px;background:var(--dh-card-solid);z-index:30}
      .test-scroll{height:480px;overflow-y:auto}.test-row{height:150px}
      ${styles}\n${responsive}
      </style></head><body><div id="app"><header class="test-header">DH</header>
      <div class="${nested ? 'test-scroll overflow-y-auto' : ''}">
      <div class="pricing-crystal-shell"><section class="crystal-panel"><div class="crystal-lines-stage space-y-6">
      <div class="crystal-total-card crystal-total-card--sticky" data-testid="pricing-p7-financial-summary">${metrics}</div>
      ${'<div class="test-row">Editable charge</div>'.repeat(20)}
      </div></section></div></div></div></body></html>`
    const cases = [[320, false, false], [390, false, true], [768, true, false], [1280, false, true]]
    writeFileSync(page, `<!doctype html><body data-result="pending"><script>
      const cases = ${JSON.stringify(cases.map(([width, nested, dark]) => ({width, nested, dark, html:fixture(nested,dark)})))};
      Promise.all(cases.map(item => new Promise((resolve,reject) => {
        const frame = document.createElement('iframe');
        frame.style.cssText='width:'+item.width+'px;height:700px;border:0';
        frame.onload=()=>{try{
          const w=frame.contentWindow,d=frame.contentDocument;
          const card=d.querySelector('[data-testid="pricing-p7-financial-summary"]');
          const scroller=item.nested?d.querySelector('.test-scroll'):d.scrollingElement;
          const bounds=()=>card.getBoundingClientRect();
          const verify=()=>{
            const rect=bounds(), top=item.nested?scroller.getBoundingClientRect().top+8:84;
            if(Math.abs(rect.top-top)>2) throw Error('offset '+item.width+': '+rect.top+' expected '+top);
            if(rect.bottom>w.innerHeight) throw Error('card exceeds viewport '+item.width);
            if(card.scrollWidth>card.clientWidth+1) throw Error('overflow '+item.width);
            for(const metric of card.children){
              const b=metric.getBoundingClientRect();
              if(b.left<rect.left-1||b.right>rect.right+1||metric.scrollWidth>metric.clientWidth+1) throw Error('clipped metric '+item.width);
            }
          };
          scroller.scrollTop=800;verify();scroller.scrollTop=1600;verify();
          resolve();
        }catch(e){reject(e)}};
        frame.srcdoc=item.html;document.body.append(frame);
      }))).then(()=>document.body.dataset.result='passed').catch(e=>document.body.dataset.result=e.message);
      </script>`)
    const chrome = process.env.DHOLE_CHROME || 'google-chrome'
    const profile = join(temp, 'profile')
    browser = spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu',
      '--no-proxy-server', '--disable-dev-shm-usage', '--remote-allow-origins=*',
      '--remote-debugging-port=0', '--user-data-dir=' + profile,
      ...(process.env.DHOLE_CHROME ? ['--single-process', '--no-zygote'] : []), 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] })
    let browserLog = ''
    browser.stderr.on('data', chunk => { browserLog += chunk })
    browser.on('error', error => { browserLog += String(error) })
    let debuggerUrl
    const debuggerDeadline = Date.now() + 30_000
    while (!debuggerUrl && Date.now() < debuggerDeadline && browser.exitCode === null) {
      await delay(100)
      const portFile = join(profile, 'DevToolsActivePort')
      if (!existsSync(portFile)) continue
      const port = readFileSync(portFile, 'utf8').split('\n')[0]
      try {
        const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(2000) })).json()
        debuggerUrl = tabs.find(tab => tab.type === 'page')?.webSocketDebuggerUrl
      } catch {}
    }
    assert.ok(debuggerUrl, 'Chrome debugger unavailable: ' + browserLog.slice(-1200))
    ws = new WebSocket(debuggerUrl)
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
    let seq = 0
    const pending = new Map()
    ws.onmessage = event => {
      const message = JSON.parse(event.data)
      const done = pending.get(message.id)
      if (done) { pending.delete(message.id); done(message.result) }
    }
    const call = (method, params) => new Promise(resolve => {
      const id = ++seq
      pending.set(id, resolve)
      ws.send(JSON.stringify({id, method, params}))
    })
    await call('Page.navigate', { url: pathToFileURL(page).href })
    let result
    for (let i = 0; i < 100; i++) {
      await delay(100)
      result = (await call('Runtime.evaluate', {
        expression: 'document.body?.dataset.result', returnByValue: true,
      }))?.result?.value
      if (result && result !== 'pending') break
    }
    assert.equal(result, 'passed')
  } finally {
    ws?.close()
    browser?.kill('SIGTERM')
    if (browser) await delay(200)
    rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})
