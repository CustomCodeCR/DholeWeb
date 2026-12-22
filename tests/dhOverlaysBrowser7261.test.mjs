import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('actual DH overlays and update dialog: hit targets, realtime identity, failed preflight recovery', {timeout:120000}, async()=>{
  const server=await createServer({
    plugins:[{name:'test-version-policy-boundary',enforce:'pre',
      resolveId(id){if(id==='@/core/stores/versionUpdateNotificationStore')return '\0dh-test-version-policy'},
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
      try{
        const url='http://127.0.0.1:'+server.httpServer.address().port+'/tests/fixtures/dh-overlays-update.html'
        const output=await new Promise((resolve,reject)=>{
          const chrome=spawn(process.env.DHOLE_CHROME||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-proxy-server','--window-size='+width+',900','--user-data-dir='+profile,'--virtual-time-budget=20000','--dump-dom',url],{stdio:['ignore','pipe','pipe']})
          let stdout='',stderr='';chrome.stdout.on('data',v=>stdout+=v);chrome.stderr.on('data',v=>stderr+=v)
          chrome.on('error',reject);chrome.on('close',code=>code===0?resolve(stdout):reject(Error(stderr.slice(-1000))))
        })
        assert.match(output,/data-result="passed"/,output.match(/data-result="[^"]*"/)?.[0]||output.slice(-3500))
      }finally{rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100})}
    }
  }finally{await server.close()}
})
