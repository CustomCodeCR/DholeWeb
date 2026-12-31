import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { createServer as tcpServer } from 'node:net'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('real routing panel: repeated HUBs, transfer, command versions, stale preview, desktop/mobile, themes and operation toasts', {timeout:120000}, async()=>{
  const view=readFileSync('src/modules/operations/views/OperationsCaseDetailView.vue','utf8')
  const from=view.indexOf('      <DhCard v-if="routingViewAllowed &&')
  const to=view.indexOf('      <DhTabs :model-value="selectedRoutingId || selectedTab"',from)
  assert.ok(from>=0 && to>from)
  const navigationClose='</DhTabs>'
  const navigationEnd=view.indexOf(navigationClose,to)+navigationClose.length
  const executionFrom=view.indexOf('<div v-if="selectedRoutingStage"')
  const executionEnd=view.indexOf('<DhCard v-if="internalLogVisible"',executionFrom)
  assert.ok(navigationEnd>to && executionFrom>navigationEnd && executionEnd>executionFrom)
  const summaryStart=view.indexOf('<h2 class="mb-2 text-xs font-bold uppercase')
  const timelineEnd=view.indexOf('</ol>',summaryStart)+5
  assert.match(view.slice(summaryStart,timelineEnd),/Progreso del trámite/)
  const panel=view.slice(from,navigationEnd)+view.slice(executionFrom,executionEnd)+view.slice(summaryStart,timelineEnd)
  const filename = `routing7380-generated-${process.pid}`
  const base = `tests/fixtures/${filename}`
  const fixtureScript=readFileSync('tests/fixtures/routing7380-script.txt','utf8')
  writeFileSync(base+'.vue','<script setup lang="ts">\n'+fixtureScript+'\n</script>\n<template><DhToastContainer /><DhModalContainer /><main class="p-3">'+panel+'</main></template>')
  writeFileSync(base+'.html',`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body data-result="pending"><div id="app"></div><script type="module">import {createApp} from "vue"; import {createPinia} from "pinia"; import {createI18n} from "vue-i18n"; import App from "./${filename}.vue"; import "../../src/assets/main.css"; import "../../src/assets/responsive-polish.css"; createApp(App).use(createPinia()).use(createI18n({legacy:false,locale:"es",messages:{es:{toast:{close:"Cerrar notificación"},common:{select:"Seleccionar",search:"Buscar",loading:"Cargando",close:"Cerrar"}}}})).mount("#app")</script></body></html>`)
  let server
  try{
    const probe = tcpServer()
    await new Promise((resolve, reject) => probe.once('error', reject).listen(0, '127.0.0.1', resolve))
    const port = probe.address().port
    await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()))
    server=await createServer({server:{host:'127.0.0.1',port,strictPort:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},logLevel:'warn'})
    await server.listen()
    const address=server.httpServer.address()
    for (const [width,theme] of [[390,'dark'],[1280,'light']]) {
      const profile=mkdtempSync(join(tmpdir(),'dh-routing-browser-'))
      try{
        const url='http://127.0.0.1:'+address.port+'/'+base+'.html?theme='+theme
        const output=await new Promise((resolve,reject)=>{
          const chrome=spawn(process.env.DHOLE_CHROME||'google-chrome',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-proxy-server','--window-size='+width+',900','--user-data-dir='+profile,'--timeout=15000','--virtual-time-budget=20000','--dump-dom',url],{timeout:30000,stdio:['ignore','pipe','pipe']})
          let stdout='',stderr='';chrome.stdout.on('data',v=>stdout+=v);chrome.stderr.on('data',v=>stderr+=v)
          chrome.on('error',reject);chrome.on('close',code=>code===0?resolve(stdout):reject(Error(stderr.slice(-1000))))
        })
        assert.match(output,/data-result="passed"/,String(output).match(/data-result="[^"]*"/)?.[0] || String(output).slice(-1000))
      }finally{rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100})}
    }
  }finally{
    if(server) await server.close()
    rmSync(base+'.vue',{force:true});rmSync(base+'.html',{force:true})
  }
})
