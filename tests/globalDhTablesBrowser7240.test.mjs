import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('DH table desktop/mobile: clicks, sorting, inline controls and stable realtime row identity', {timeout:120000}, async()=>{
  const server = await createServer({server:{host:'127.0.0.1',port:0,strictPort:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},logLevel:'warn'})
  await server.listen()
  const address=server.httpServer.address()
  try{
    for(const width of [390,1280]){
      const profile=mkdtempSync(join(tmpdir(),'dh-table-browser-'))
      try{
        const url='http://127.0.0.1:'+address.port+'/tests/fixtures/global-dh-tables.html'
        const output=await new Promise((resolve,reject)=>{
          const chrome=spawn(process.env.DHOLE_CHROME||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-proxy-server','--window-size='+width+',900','--user-data-dir='+profile,'--virtual-time-budget=12000','--dump-dom',url],{stdio:['ignore','pipe','pipe']})
          let stdout='',stderr='';chrome.stdout.on('data',v=>stdout+=v);chrome.stderr.on('data',v=>stderr+=v)
          chrome.on('error',reject);chrome.on('close',code=>code===0?resolve(stdout):reject(Error(stderr.slice(-1000))))
        })
        assert.match(output,/data-result="passed"/,output.match(/data-result="[^"]*"/)?.[0]||output.slice(-1000))
      }finally{rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100})}
    }
  }finally{await server.close()}
})
