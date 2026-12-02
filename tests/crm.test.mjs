import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {agents,metrics} from '../public/domain.js';
import {stageTotals,exactReport} from '../reports.mjs';
let child,origin,directory;
const entry=fileURLToPath(new URL('../server.mjs',import.meta.url));
async function start() {
  child=spawn(process.execPath,[entry],{env:{...process.env,PORT:'0',CRM_DATA_DIR:directory},stdio:['ignore','pipe','inherit'],windowsHide:true});
  const [chunk]=await Promise.race([once(child.stdout,'data'), once(child,'exit').then(()=>{throw new Error('El servidor terminó antes de iniciar.');})]);
  origin=chunk.toString().trim().split(' ').pop();
}
async function stop() {
  if(!child || child.exitCode!==null || child.signalCode!==null)return;
  const done=once(child,'exit');child.kill();await done;
}
const request=(route,method,data)=>fetch(origin+'/api/'+route,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
before(async()=>{directory=await mkdtemp(path.join(tmpdir(),'velyk-crm-test-'));await start();});
after(async()=>{await stop();await rm(directory,{recursive:true,force:true});});
test('Contactos, etapas e indicadores persisten después de reiniciar',async()=>{
  const old=await (await fetch(origin+'/api/state')).json();
  const initial=metrics(old.contacts,old.deals);
  const contact={name:'Contacto de prueba',company:'Pruebas',email:'prueba@example.com',notes:'Nota local'};
  const res=await request('contacts','POST',contact);assert.equal(res.status,201);
  const {id:contactId}=await res.json();
  const deal={title:'Nuevo proyecto',contactId,amount:1234.50,stage:'Propuesta'};
  const created=await request('deals','POST',deal);assert.equal(created.status,201);
  const {id}=await created.json();
  assert.equal((await request('deals/'+id,'PUT',{...deal,stage:'Ganada',version:1})).status,200);
  assert.equal((await request('deals/'+id,'PUT',{...deal,version:1})).status,409);
  assert.equal((await request('deals','POST',{...deal,amount:-1})).status,400);
  assert.equal((await request('contacts/'+contactId,'PUT',{...contact,notes:'Actualizada',version:1})).status,200);
  await stop();await start();
  const next=await (await fetch(origin+'/api/state')).json();
  const current=metrics(next.contacts,next.deals);
  assert.equal(current.contacts,initial.contacts+1);
  assert.equal(current.won,initial.won+1234.5);
  assert.equal(current.open,initial.open);
  assert.equal(current.pipeline,initial.pipeline);
  assert.equal(next.contacts.find(c=>c.id===contactId).notes,'Actualizada');
});
test('Las conversaciones de los agentes se guardan por separado',{skip:!process.env.CRM_TEST_AI},async()=>{
  for(const [id,agent] of Object.entries(agents)){
    const q=id==='nexo'?'Explicá cómo interpretar los indicadores comerciales.':agent.questions[0];
    const r=await request('agents/'+id+'/messages','POST',{question:q});
    assert.equal(r.status,200);
    const {answer}=await r.json();
    assert.ok(answer.length>10);
    const history=await (await fetch(origin+'/api/agents/'+id+'/messages')).json();
    assert.deepEqual(history,[{role:'user',content:q},{role:'assistant',content:answer}]);
    console.info(agent.name+' · '+answer.slice(0,240));
  }
});
test('Nexo calcula distribución y tasa de cierre con los registros guardados',async()=>{
  const state=await (await fetch(origin+'/api/state')).json();
  const totals=metrics(state.contacts,state.deals), groups=stageTotals(state.deals);
  for(const question of agents.nexo.questions){
    const r=await request('agents/nexo/messages','POST',{question});
    assert.equal(r.status,200);
    const {answer}=await r.json();
    assert.equal(answer,exactReport(question,totals,groups));
    assert.ok(answer.includes(question.includes('distribuido')?'US$ 72.300':'77,78 %'));
  }
});
