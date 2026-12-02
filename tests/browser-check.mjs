import {spawn} from 'node:child_process';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const work=await mkdtemp(path.join(tmpdir(),'velyk-ui-'));
const binary=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const url=process.env.CRM_TEST_URL||'http://127.0.0.1:4178/';
const chrome=spawn(binary,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--remote-debugging-pipe','--user-data-dir='+work,'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
let next=0,buffer='',sessionId;
const waiting=new Map(),errors=[];
const timeout=setTimeout(()=>{chrome.kill();process.exit(2);},60000);
function send(method,params={}){
  const id=++next;
  chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  return new Promise((resolve,reject)=>waiting.set(id,{resolve,reject}));
}
chrome.stdio[4].setEncoding('utf8').on('data',chunk=>{
  buffer+=chunk;
  let n;
  while((n=buffer.indexOf('\0'))>=0){
    const msg=JSON.parse(buffer.slice(0,n));buffer=buffer.slice(n+1);
    const cb=waiting.get(msg.id);
    if(cb){waiting.delete(msg.id);if(msg.error)cb.reject(msg.error);else cb.resolve(msg.result);}
    if(msg.method==='Runtime.exceptionThrown'||(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error'))errors.push(msg.params);
  }
});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
try{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  sessionId=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
  await send('Runtime.enable');await send('Page.enable');await send('Log.enable');
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  for(const width of [1440,768,375,320]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url});
    for(let i=0;i<100;i++){if(await evaluate("Boolean(document.querySelector('.stat'))"))break;await pause(60);}
    await evaluate('document.fonts.ready.then(()=>true)');
    const stats=await evaluate("({width:innerWidth,page:document.documentElement.scrollWidth,cards:document.querySelectorAll('.stat').length})");
    assert.ok(stats.page<=stats.width);assert.equal(stats.cards,4);
    const {data}=await send('Page.captureScreenshot',{format:'png'});
    await writeFile(path.join(work,width+'.png'),Buffer.from(data,'base64'));
  }
  await evaluate("document.querySelector('[data-action=\"new-deal\"]').click()");
  for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await pause(100);assert.equal(await evaluate("document.querySelector('dialog').open"),false);
  await evaluate("document.querySelector('.menu').click();document.querySelector('a[href=\"#contactos\"]').click()");
  await pause(100);
  assert.equal(await evaluate("const s=document.querySelector('#search');s.value='xyz-inexistente';s.dispatchEvent(new Event('input',{bubbles:true})); document.querySelectorAll('tbody tr').length"),0);
  await evaluate("location.hash='agentes'");await pause(100);
  await evaluate("document.querySelector('[data-action=\"chat\"]').click()");await pause(200);
  assert.ok(await evaluate("Boolean(document.querySelector('.chat-intro,.bubble'))"));
  await evaluate("document.querySelector('dialog').close();location.hash='oportunidades'");await pause(100);
  assert.ok(await evaluate("const select=document.querySelector('#stage');select.value='Ganada';select.dispatchEvent(new Event('change',{bubbles:true}));[...document.querySelectorAll('.stage')].every(e=>e.textContent==='Ganada')"));
  await send('Emulation.setScriptExecutionDisabled',{value:true});
  await send('Page.navigate',{url});await pause(250);
  const doc=await send('DOM.getDocument');const contents=await send('DOM.getOuterHTML',{nodeId:doc.root.nodeId});
  assert.ok(contents.outerHTML.includes('Activá JavaScript'));assert.deepEqual(errors,[]);
  console.info('Verificación visual correcta. Capturas en '+work);
}finally{clearTimeout(timeout);chrome.kill();}
