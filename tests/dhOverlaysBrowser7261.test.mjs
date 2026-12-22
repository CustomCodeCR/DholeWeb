import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

async function until(fn, timeout=30000){
  const end=Date.now()+timeout
  let last
  while(Date.now()<end){
    try{const value=await fn();if(value)return value}catch(error){last=error}
    await delay(100)
  }
  throw Error('Timed out waiting for browser'+(last?': '+last.message:''))
}
async function inspectPage(port,url){
  const target=await until(async()=>{const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();return tabs.find(t=>t.type==='page'&&t.url.includes('/tests/fixtures/dh-overlays-update.html'))})
  const socket=new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})})
  let sequence=0;const pending=new Map();const exceptions=[]
  socket.addEventListener('message',event=>{
    const msg=JSON.parse(event.data)
    if(msg.method==='Runtime.exceptionThrown')exceptions.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text)
    if(msg.id&&pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id)}
  })
  const call=(method,params={})=>new Promise(resolve=>{const id=++sequence;pending.set(id,resolve);socket.send(JSON.stringify({id,method,params}))})
  try{
    await call('Runtime.enable')
    let state
    try{
      await until(async()=>{
        const res=await call('Runtime.evaluate',{expression:'JSON.stringify({result:document.body?.dataset.result,body:document.body?.innerText.slice(-400),ready:document.readyState})',returnByValue:true})
        state=JSON.parse(res.result.result.value)
        return state.result&&state.result!=='pending'
      },45000)
    }catch(error){throw Error(JSON.stringify({state,exceptions})+' '+error.message)}
    assert.equal(state.result,'passed',JSON.stringify({state,exceptions}))
  }finally{socket.close()}
}

test('actual DH overlays and update dialog: hit targets, realtime identity, failed preflight recovery', {timeout:150000}, async()=>{
  const server=await createServer({
    plugins:[{name:'test-version-policy-boundary',enforce:'pre',
      resolveId(id){if(id==='@/core/stores/versionUpdateNotificationStore'||/\/src\/core\/stores\/versionUpdateNotificationStore(?:\.ts)?$/.test(id))return '\0dh-test-version-policy'},
      load(id){if(id==='\0dh-test-version-policy')return 'export const useVersionUpdateNotificationStore=()=>({effectiveEnabled:true,refresh:async()=>{}})'},
      configureServer(server){server.middlewares.use((req,res,next)=>{if(req.url?.split('?')[0]!=='/version.json')return next();res.setHeader('Content-Type','application/json');res.end(JSON.stringify({version:'99.0.0',commit:'next'}))})}
    }],
    server:{host:'127.0.0.1',port:0,strictPort:true,hmr:false},
    optimizeDeps:{noDiscovery:true,include:[]},logLevel:'warn'
  })
  await server.listen()
  try{
    for(const width of [390,1280]){
      const profile=mkdtempSync(join(tmpdir(),'dh-overlays-browser-'))
      let chrome
      try{
        const url='http://127.0.0.1:'+server.httpServer.address().port+'/tests/fixtures/dh-overlays-update.html'
        chrome=spawn(process.env.DHOLE_CHROME||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-proxy-server','--window-size='+width+',900','--user-data-dir='+profile,'--remote-debugging-port=0',url],{stdio:['ignore','ignore','ignore']})
        chrome.on('error',()=>{})
        const port=await until(()=>Number(readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]))
        await inspectPage(port,url)
      }finally{
        if(chrome&&chrome.exitCode===null){const closed=new Promise(resolve=>chrome.once('close',resolve));chrome.kill();await Promise.race([closed,delay(3000)])}
        rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100})
      }
    }
  }finally{await server.close()}
})
