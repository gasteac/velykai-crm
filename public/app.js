import { agents, stages } from './domain.js';
import { icon, emblem } from './icons.js';
import { esc, routes, nav, dashboard, records, agentPage, contactRows, dealRows, supportPage, supportMessages, ticketRows, ticketDetail } from './views.js';
import { iniciarCredito } from './credit.js';
const $=s=>document.querySelector(s);
const dialog=$('#dialog'), box=$('#dialog-content');
let state, view='resumen', months=6, openAgent=null, formRecord=null, timer;
const pending=new Map();
const drafts=new Map();
const chatErrors=new Map();
const support={tickets:null,chat:{messages:[],conversationId:undefined,pending:false,error:'',draft:''}};
const supportSuggestions=['Quiero devolver el látex. juancarlos@ejemplo.com, orden PP-1001','¿Dónde está mi pedido? juancarlos@ejemplo.com, orden PP-1003'];
async function api(path,method='GET',payload) {
  const response=await fetch('/api/'+path,{method,headers:payload?{'Content-Type':'application/json'}:{},body:payload?JSON.stringify(payload):undefined});
  const data=await response.json();
  if(!response.ok) throw new Error(data.error || 'No se pudo completar la operación.');
  return data;
}
function toast(message) {
  $('#toast').textContent=message;
  clearTimeout(timer);
  timer=setTimeout(()=>$('#toast').textContent='',3500);
}
function menu(open) {
  document.body.classList.toggle('menu-open',open);
  $('.scrim').hidden=!open;
  $('.menu').setAttribute('aria-expanded',String(open));
  if(open) $('#nav a').focus();
}
function render() {
  const hash=location.hash.slice(1);
  view=Object.hasOwn(routes,hash)?hash:'resumen';
  $('#nav').innerHTML=nav(view);
  $('#crumb').textContent=routes[view][0];
  document.title=routes[view][0]+' · Velyk CRM';
  if(state) $('#main').innerHTML=view==='resumen'?dashboard(state,months):view==='agentes'?agentPage():view==='soporte'?supportPage(support):records(view,state);
  if(view==='soporte'){ scrollSupport(); if(!support.tickets) loadTickets(); }
}
async function refresh() { state=await api('state'); render(); }
function filter() {
  const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const query=norm($('#search').value.trim());
  const people=state.contacts.filter(c=>norm([c.name,c.company,c.email].join(' ')).includes(query));
  if(view==='contactos') { $('#records').innerHTML=contactRows(people); return; }
  const ids=new Set(people.map(c=>c.id)), stage=$('#stage').value;
  $('#records').innerHTML=dealRows(state.deals.filter(d=>(!stage || d.stage===stage) && (ids.has(d.contactId) || norm(d.title).includes(query))),state.contacts);
}
function scrollSupport() { const box=$('#support-messages'); if(box) box.scrollTop=box.scrollHeight; }
function paintSupportChat() {
  if(!$('#support-messages')) return;
  $('#support-messages').innerHTML=supportMessages(support.chat);
  $('#support-error').textContent=support.chat.error;
  $('#support-form button').disabled=support.chat.pending;
  scrollSupport();
}
async function loadTickets() {
  try { support.tickets=await api('soporte/tickets'); }
  catch(e) { support.tickets=support.tickets||[]; toast(e.message); }
  if($('#ticket-rows')) $('#ticket-rows').innerHTML=ticketRows(support.tickets);
}
async function supportAsk() {
  const chat=support.chat, field=$('#support-question'), message=field.value.trim();
  if(!message || chat.pending) return;
  chat.messages.push({role:'user',text:message}); chat.pending=true; chat.error=''; chat.draft=''; field.value='';
  paintSupportChat();
  try {
    const data=await api('soporte/chat','POST',{message,conversationId:chat.conversationId});
    chat.conversationId=data.conversationId; chat.messages.push({role:'assistant',text:data.reply});
  } catch(e) { chat.messages.pop(); chat.error=e.message; chat.draft=message; if($('#support-question')) $('#support-question').value=message; }
  finally { chat.pending=false; paintSupportChat(); }
  loadTickets();
}
async function openTicket(id) {
  show(`<div class="dialog-head"><h2>Ticket ${esc(id)}</h2><button class="iconbtn" data-action="close" aria-label="Cerrar">${icon('close')}</button></div><p class="empty">Cargando ticket…</p>`,'form-dialog ticket-dialog','Ticket '+id);
  try { const data=await api('soporte/tickets/'+id); if(dialog.open) box.innerHTML=ticketDetail(data); }
  catch(e) { if(dialog.open) box.querySelector('.empty').textContent=e.message; }
}
async function saveTicket(formEl,submitter) {
  const id=formEl.dataset.id, status=submitter?.value||undefined, comment=formEl.comment.value.trim();
  if(!status && !comment) { $('#ticket-error').textContent='Escribí un comentario o elegí un estado.'; return; }
  formEl.querySelectorAll('button').forEach(b=>b.disabled=true);
  try {
    await api('soporte/tickets/'+id,'PUT',{status,comment});
    toast(status?'Ticket actualizado':'Comentario agregado');
    await Promise.all([openTicket(id),loadTickets()]);
  } catch(e) { if(formEl.isConnected){ $('#ticket-error').textContent=e.message; formEl.querySelectorAll('button').forEach(b=>b.disabled=false);} }
}
function show(html,type,title) {
  box.innerHTML=html;
  dialog.className=type;
  dialog.setAttribute('aria-label',title);
  if(!dialog.open)dialog.showModal();
}
const closeButton=`<button class="iconbtn" data-action="close" aria-label="Cerrar">${icon('close')}</button>`;
function form(kind,id) {
  const isDeal=kind==='deals', row=state[kind].find(v=>v.id===id);
  formRecord={kind,id,version:row?.version};
  const title=isDeal?(row?'Editar oportunidad':'Nueva oportunidad'):(row?'Editar contacto':'Nuevo contacto');
  const field=(label,name,max,type='text',required=true)=>`<label>${label}<input name="${name}" type="${type}" maxlength="${max}" value="${esc(row?.[name]??'')}" ${required?'required':''}></label>`;
  const fields=isDeal?`${field('Nombre de la oportunidad','title',120)}<label>Contacto<select name="contactId" required><option value="">Seleccionar contacto</option>${state.contacts.map(c=>`<option value="${c.id}" ${row?.contactId===c.id?'selected':''}>${esc(c.name)} · ${esc(c.company)}</option>`).join('')}</select></label><div class="form-pair"><label>Importe (USD)<input type="number" name="amount" min="0" max="10000000000" step=".01" required value="${row?.amount??''}"></label><label>Etapa<select name="stage">${stages.map(s=>`<option ${row?.stage===s?'selected':''}>${s}</option>`).join('')}</select></label></div>`:
  `${field('Nombre y apellido','name',100)}${field('Empresa','company',120)}${field('Correo electrónico','email',254,'email',false)}<label>Notas<textarea name="notes" maxlength="1200" rows="3">${esc(row?.notes||'')}</textarea></label>`;
  show(`<div class="dialog-head"><h2>${title}</h2>${closeButton}</div><form id="record-form">${fields}<p role="alert" class="error" id="form-error"></p><div class="form-actions"><button class="secondary" type="button" data-action="close">Cancelar</button><button class="primary" type="submit">Guardar</button></div></form>`,'form-dialog',title);
  dialog.querySelector('input').focus();
}
async function save(formEl) {
  const ref=formRecord;
  const data=Object.fromEntries(new FormData(formEl));
  if(ref.kind==='deals') { data.contactId=Number(data.contactId); data.amount=Number(data.amount); }
  if(ref.id) data.version=ref.version;
  const submit=formEl.querySelector('button[type="submit"]');
  submit.disabled=true;
  try {
    await api(ref.kind+(ref.id?'/'+ref.id:''),ref.id?'PUT':'POST',data);
    if(dialog.open && formRecord===ref)dialog.close();
    toast('Cambios guardados');
    await refresh();
  } catch(e) {
    if(formEl.isConnected) $('#form-error').textContent=e.message;
    else toast(e.message);
  } finally {submit.disabled=false;}
}
function chatTemplate(id) {
  const a=agents[id];
  return `<div class="dialog-head chat-head">${emblem(id)}<div><h2>${a.name}</h2><small>${a.role}</small></div>${closeButton}</div><div class="messages" id="messages" role="log" aria-label="Conversación"><p>Cargando conversación…</p></div><div class="composer"><p id="chat-error" class="error" role="alert"></p><form id="chat-form"><label class="sr" for="question">Tu consulta para ${a.name}</label><textarea rows="2" maxlength="1600" id="question" placeholder="Escribí tu consulta…" required></textarea><button class="primary" type="submit" aria-label="Enviar consulta">${icon('send')}</button></form><small>IA local con Ollama · Consultas sobre tu CRM</small></div>`;
}
function message(role,content) {
  return `<div class="bubble ${role==='user'?'user':'assistant'}"><small>${role==='user'?'Vos':agents[openAgent].name}</small><p>${esc(content)}</p></div>`;
}
async function loadChat(id) {
  const container=$('#messages');
  try {
    const history=await api('agents/'+id+'/messages');
    if(!container.isConnected || openAgent!==id)return;
    const wait=pending.get(id);
    container.innerHTML=history.map(m=>message(m.role,m.content)).join('') || `<div class="chat-intro">${emblem(id)}<h3>Consultale a ${agents[id].name}</h3><p>${agents[id].topic}</p>${agents[id].questions.map((q,i)=>`<button data-action="suggest" data-id="${i}">${esc(q)} ${icon('arrow',14)}</button>`).join('')}</div>`;
    if(wait)container.insertAdjacentHTML('beforeend',message('user',wait)+'<p class="working">Preparando respuesta…</p>');
    $('#chat-error').textContent=chatErrors.get(id)||'';
    container.scrollTop=container.scrollHeight;
  }catch(e){if(container.isConnected)container.textContent=e.message;}
}
function chat(id) {
  openAgent=id;
  show(chatTemplate(id),'chat-dialog','Conversación con '+agents[id].name);
  $('#question').value=drafts.get(id)||'';
  $('#chat-form button').disabled=pending.has(id);
  loadChat(id);
}
async function ask() {
  const id=openAgent, q=$('#question').value.trim();
  if(!q || pending.has(id))return;
  pending.set(id,q); drafts.delete(id); chatErrors.delete(id);
  $('#chat-form button').disabled=true; $('#question').value='';
  $('#chat-error').textContent='';
  loadChat(id);
  try { await api('agents/'+id+'/messages','POST',{question:q}); }
  catch(e) { chatErrors.set(id,e.message); if(!drafts.get(id))drafts.set(id,q); }
  finally {
    pending.delete(id);
    if(dialog.open && openAgent===id) {
      $('#chat-form button').disabled=false;
      $('#question').value=drafts.get(id)||'';
      await loadChat(id);
    }
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');
  if(!b)return;
  const a=b.dataset.action,id=b.dataset.id;
  if(a==='menu')menu(!document.body.classList.contains('menu-open'));
  if(a==='close')dialog.close();
  if(a==='new-deal'||a==='edit-deal')form('deals',Number(id)||null);
  if(a==='new-contact'||a==='edit-contact')form('contacts',Number(id)||null);
  if(a==='chat')chat(id);
  if(a==='retry')refresh().catch(e=>toast(e.message));
  if(a==='support-suggest'){ $('#support-question').value=supportSuggestions[Number(id)]; support.chat.draft=$('#support-question').value; $('#support-question').focus(); }
  if(a==='support-reset'&&!support.chat.pending){ Object.assign(support.chat,{messages:[],conversationId:undefined,error:''}); paintSupportChat(); $('#support-question').focus(); }
  if(a==='support-refresh'){ loadTickets(); }
  if(a==='ticket')openTicket(id);
  if(a==='suggest'){ $('#question').value=agents[openAgent].questions[Number(id)]; drafts.set(openAgent,$('#question').value); $('#question').focus(); }
});
document.addEventListener('input',e=>{
  if(e.target.id==='search')filter();
  if(e.target.id==='question')drafts.set(openAgent,e.target.value);
  if(e.target.id==='support-question')support.chat.draft=e.target.value;
});
document.addEventListener('change',e=>{
  if(e.target.id==='stage')filter();
  if(e.target.id==='months'){months=Number(e.target.value); render(); $('#months').focus();}
});
document.addEventListener('submit',e=>{
  e.preventDefault();
  if(e.target.id==='record-form')save(e.target);
  if(e.target.id==='chat-form')ask();
  if(e.target.id==='support-form')supportAsk();
  if(e.target.id==='ticket-form')saveTicket(e.target,e.submitter);
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && document.body.classList.contains('menu-open')){menu(false);$('.menu').focus();}
  if(e.target.id==='question' && e.key==='Enter' && !e.shiftKey && !e.isComposing){e.preventDefault();ask();}
  if(e.target.id==='support-question' && e.key==='Enter' && !e.shiftKey && !e.isComposing){e.preventDefault();supportAsk();}
});
dialog.addEventListener('close',()=>{openAgent=null;formRecord=null;});
window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close();menu(false);render();window.scrollTo(0,0);$('#main').focus();});
$('#nav').addEventListener('click',e=>{if(e.target.closest('a'))menu(false);});
$('.menu').innerHTML=icon('menu');
iniciarCredito();
render();
refresh().catch(e=>{$('#main').innerHTML=`<h1>Velyk CRM</h1><p role="alert">${esc(e.message)}</p><button class="secondary" data-action="retry">Reintentar</button>`;});
