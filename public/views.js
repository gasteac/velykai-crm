import {agents, stages, metrics} from './domain.js';
import {icon, emblem} from './icons.js';
const esc = value => String(value).replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = n => n.toLocaleString('es-AR',{maximumFractionDigits:2});
const money = n => 'US$ ' + number(n);
const routes = { resumen:['Resumen','grid'], oportunidades:['Oportunidades','deals'], contactos:['Contactos','people'], agentes:['Agentes de IA','spark'], soporte:['Soporte','message'] };
function nav(current) {
  return Object.entries(routes).map(([key,[label,symbol]], i) => `${i===0?'<p class="navlabel">Principal</p>':i===3?'<p class="navlabel">Inteligencia</p>':i===4?'<p class="navlabel">Atención</p>':''}<a href="#${key}" ${current===key?'aria-current="page"':''}>${icon(symbol)}${label}${i===3?'<span class="navcount">3</span>':''}</a>`).join('');
}
function heading(title,sub,action='',label='') {
  return `<div class="heading"><div><h1>${title}</h1><p>${sub}</p></div>${action?`<button class="primary" data-action="${action}">${icon('plus',17)}${label}</button>`:''}</div>`;
}
function stageLabel(stage) { return `<span class="stage s${stages.indexOf(stage)}"><i></i>${esc(stage)}</span>`; }
function initials(name) { return esc(name.trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join('').toUpperCase()); }
function dealRows(list,contacts) {
  if (!list.length) return '<p class="empty">No hay oportunidades que coincidan.</p>';
  return `<div class="tablewrap"><table><thead><tr><th>Oportunidad</th><th>Contacto</th><th>Etapa</th><th class="amount">Importe</th></tr></thead><tbody>${list.map(d=>{
    const c = contacts.find(c=>c.id===d.contactId);
    return `<tr><td><button class="record" data-action="edit-deal" data-id="${d.id}"><span class="company tile${c.id%5}">${initials(c.company)}</span><span><b>${esc(d.title)}</b><small>${esc(c.company)}</small></span></button></td><td>${esc(c.name)}</td><td>${stageLabel(d.stage)}</td><td class="amount">${money(d.amount)}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}
function contactRows(list) {
  if (!list.length) return '<p class="empty">No hay contactos que coincidan.</p>';
  return `<div class="tablewrap"><table><thead><tr><th>Nombre</th><th>Empresa</th><th>Correo</th></tr></thead><tbody>${list.map(c => `<tr><td><button class="record" data-action="edit-contact" data-id="${c.id}"><span class="company tile${c.id%5}">${initials(c.name)}</span><b>${esc(c.name)}</b></button></td><td>${esc(c.company)}</td><td>${esc(c.email || 'Sin correo')}</td></tr>`).join('')}</tbody></table></div>`;
}
function chart(deals,months) {
  const today = new Date();
  const points = Array.from({length:months},(_,i) => {
    const end = new Date(today.getFullYear(),today.getMonth()-months+2+i,1);
    const month = new Date(end.getFullYear(),end.getMonth()-1,1);
    const data = deals.filter(d=>new Date(d.created)<end);
    return { label:month.toLocaleString('es-AR',{month:'short'}).replace('.',''), all:data.reduce((s,d)=>s+d.amount,0), won:data.filter(d=>d.stage==='Ganada').reduce((s,d)=>s+d.amount,0) };
  });
  const max = Math.max(1000,...points.map(p=>p.all));
  const unit = 10**Math.floor(Math.log10(max/4));
  const step = Math.ceil(max / (4*unit)) * unit;
  const ceiling = step*4;
  const width=600, height=155;
  const x=i=>i*(width-12)/(months-1)+6;
  const y=n=>height-4-n/ceiling*(height-12);
  function curve(key) {
    return points.map((p,i)=>{
      if (!i) return `M${x(i)} ${y(p[key])}`;
      const mid=(x(i-1)+x(i))/2;
      return `C${mid} ${y(points[i-1][key])},${mid} ${y(p[key])},${x(i)} ${y(p[key])}`;
    }).join(' ');
  }
  const all=curve('all'), won=curve('won');
  const ticks=Array.from({length:5},(_,i)=>step*(4-i));
  return `<div class="graph"><div class="y-axis">${ticks.map(v=>`<span>${number(v/1000)} k</span>`).join('')}</div><div class="plot"><svg role="img" aria-label="Importe acumulado de oportunidades según mes de alta, en USD" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ff6a32" stop-opacity=".22"/><stop offset="1" stop-color="#ff6a32" stop-opacity=".015"/></linearGradient></defs>${ticks.map(v=>`<path d="M0 ${y(v)}H600" stroke="#e8e8e6" stroke-dasharray="3 4"/>`).join('')}<path fill="url(#area)" d="${all} L${x(months-1)} ${height} L6 ${height}Z"/><path d="${won}" class="won-line"/><path d="${all}" class="all-line"/>${points.map((p,i)=>`<circle cx="${x(i)}" cy="${y(p.all)}" r="3.2" fill="white" stroke="#eb551d" stroke-width="2"><title>${p.label}: ${money(p.all)}</title></circle>`).join('')}</svg><div class="x-axis">${points.map(p=>`<span>${p.label}</span>`).join('')}</div></div></div><details class="chart-data"><summary>Ver valores del gráfico</summary>${points.map(p=>`<p>${p.label} · ${money(p.all)} en total · ${money(p.won)} ganados</p>`).join('')}</details>`;
}
function agentRows() { return Object.entries(agents).map(([id,a])=>`<button class="agent-row" data-action="chat" data-id="${id}">${emblem(id)}<span><b>${a.name}</b><small>${a.role}</small></span>${icon('right',15)}</button>`).join(''); }
function dashboard(state,months) {
  const m=metrics(state.contacts,state.deals);
  const cards = [
    ['Valor del pipeline',money(m.pipeline),'layers','En oportunidades abiertas','coral'],
    ['Oportunidades abiertas',m.open,'deals','En proceso de venta','purple'],
    ['Contactos',m.contacts,'people','En la base de contactos','teal'],
    ['Ventas ganadas',money(m.won),'target',m.wonCount+' oportunidades ganadas','sand']
  ];
  return heading('Resumen comercial','Una vista de tus ventas, oportunidades y agentes.','new-deal','Nueva oportunidad')+
  `<div class="metrics">${cards.map(([label,value,symbol,caption,color])=>`<article class="stat"><div class="stat-label"><span class="stat-icon ${color}">${icon(symbol,17)}</span>${label}</div><strong>${String(value).replace('US$ ', '<span class="currency">US$</span> ')}</strong><small>${caption}</small></article>`).join('')}</div>
  <div class="middle"><section class="panel chart-panel"><div class="panel-head"><div><h2>Evolución comercial</h2><p>Valor acumulado por mes de alta</p></div><label class="period">${icon('calendar',14)}<select id="months" aria-label="Período del gráfico">${[3,6].map(n=>`<option value="${n}" ${months===n?'selected':''}>${n} meses</option>`).join('')}</select></label></div>
  <div class="legend"><span><i></i>Todas las oportunidades</span><span><i></i>Ganadas</span></div>${chart(state.deals,months)}</section>
  <section class="agents-panel"><div class="orbit" aria-hidden="true"><svg viewBox="0 0 200 140">${Array.from({length:14},(_,i)=>`<ellipse cx="137" cy="26" rx="${28+i*5}" ry="${6+i*2.7}" transform="rotate(${-48+i*2} 137 26)"/>`).join('')}</svg></div><div class="agent-head"><span class="ai-symbol">${icon('spark',20)}</span><h2>Equipo de IA</h2></div><p>Consultá a tus especialistas.</p><div class="agent-list">${agentRows()}</div></section></div>
  <section class="panel recent"><div class="panel-head"><div><h2>Oportunidades recientes</h2><p>Últimas incorporaciones al pipeline</p></div><a class="see-all" href="#oportunidades">Ver todas ${icon('arrow',15)}</a></div>${dealRows(state.deals.slice(0,5),state.contacts)}</section>`;
}
function records(view,state) {
  const deals=view==='oportunidades';
  return heading(deals?'Oportunidades':'Contactos',deals?'Gestioná los negocios y su etapa comercial.':'Consultá y actualizá las fichas de tu cartera.',deals?'new-deal':'new-contact',deals?'Nueva oportunidad':'Nuevo contacto')+
   `<section class="panel listpanel"><div class="filters"><label class="search">${icon('search')}<input id="search" type="search" placeholder="${deals?'Buscar oportunidad o empresa':'Buscar nombre, empresa o correo'}" aria-label="Buscar registros"></label>${deals?`<select id="stage" aria-label="Filtrar por etapa"><option value="">Todas las etapas</option>${stages.map(s=>`<option>${s}</option>`).join('')}</select>`:''}</div><div id="records">${deals?dealRows(state.deals,state.contacts):contactRows(state.contacts)}</div></section>`;
}
function agentPage() {
  return heading('Agentes de IA','Elegí un especialista para conversar sobre los datos de tu CRM.')+`<div class="agent-cards">${Object.entries(agents).map(([id,a])=>`<article class="panel agent-card">${emblem(id)}<h2>${a.name}</h2><b>${a.role}</b><p>${a.topic}</p><button class="secondary" data-action="chat" data-id="${id}">Conversar ${icon('arrow',16)}</button></article>`).join('')}</div>`;
}
const ticketStates = { abierto:'Abierto', pendiente:'Pendiente', resuelto:'Resuelto', cerrado:'Cerrado' };
const ticketTypes = { devolucion:'Devolución', reclamo:'Reclamo', consulta:'Consulta', entrega:'Entrega' };
const when = iso => new Date(iso).toLocaleString('es-AR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const testData = [
  ['juancarlos@ejemplo.com','PP-1001','Látex entregado hace 10 días: se puede devolver'],
  ['juancarlos@ejemplo.com','PP-1002','Esmalte de hace 66 días: fuera de plazo'],
  ['juancarlos@ejemplo.com','PP-1003','Pedido en camino'],
  ['marta@ejemplo.com','PP-1004','Preparado a color: no admite devolución'],
];
function ticketState(status) { return `<span class="stage t-${esc(status)}"><i></i>${ticketStates[status]??esc(status)}</span>`; }
function supportBubble(m) { return `<div class="bubble ${m.role==='user'?'user':'assistant'}"><small>${m.role==='user'?'Cliente':'Agente de soporte'}</small><p>${esc(m.text)}</p></div>`; }
function supportMessages(chat) {
  const intro = `<div class="chat-intro"><h3>Probá el chat como un cliente</h3><p>Es el mismo agente de Bedrock que iría en el sitio de un comercio. Pedí una devolución con un correo y una orden de prueba.</p><button data-action="support-suggest" data-id="0">Quiero devolver el látex. juancarlos@ejemplo.com, orden PP-1001 ${icon('arrow',14)}</button><button data-action="support-suggest" data-id="1">¿Dónde está mi pedido? juancarlos@ejemplo.com, orden PP-1003 ${icon('arrow',14)}</button></div>`;
  return (chat.messages.length ? chat.messages.map(supportBubble).join('') : intro) + (chat.pending ? '<p class="working">El agente está consultando el CRM…</p>' : '');
}
function ticketRows(tickets) {
  if (!tickets) return '<p class="empty">Cargando tickets…</p>';
  if (!tickets.length) return '<p class="empty">Todavía no hay tickets. Pedí una devolución en el chat y va a aparecer acá.</p>';
  return `<ul class="ticket-list">${tickets.map(t=>`<li><button class="ticket" data-action="ticket" data-id="${esc(t.ticketId)}"><span class="ticket-main"><b>${esc(t.subject)}</b><small>${esc(t.ticketId)} · ${ticketTypes[t.type]??esc(t.type)}${t.orderId?' · '+esc(t.orderId):''} · ${when(t.created)}</small></span><span class="ticket-tags">${ticketState(t.status)}<span class="priority p-${esc(t.priority)}">${esc(t.priority)}</span></span></button></li>`).join('')}</ul>`;
}
function supportPage(support) {
  return heading('Soporte al cliente','Probá el agente de atención y gestioná los tickets que genera. Comercio de prueba: Pinturería Prueba.')+
  `<div class="support-grid"><section class="panel support-chat" aria-labelledby="support-chat-title"><div class="panel-head"><div><h2 id="support-chat-title">Chat del sitio</h2><p>Lo que ve el cliente en la web del comercio</p></div><button class="secondary" data-action="support-reset">Nueva conversación</button></div>
  <div class="messages" id="support-messages" role="log" aria-label="Conversación de prueba">${supportMessages(support.chat)}</div>
  <div class="composer"><p id="support-error" class="error" role="alert">${esc(support.chat.error||'')}</p><form id="support-form"><label class="sr" for="support-question">Mensaje del cliente</label><textarea rows="2" maxlength="800" id="support-question" placeholder="Escribí como si fueras el cliente…" required>${esc(support.chat.draft||'')}</textarea><button class="primary" type="submit" aria-label="Enviar mensaje" ${support.chat.pending?'disabled':''}>${icon('send')}</button></form><small>Amazon Bedrock · Nova 2 Lite · datos en DynamoDB</small></div></section>
  <section class="panel support-tickets" aria-labelledby="tickets-title"><div class="panel-head"><div><h2 id="tickets-title">Tickets</h2><p>Lo que ve el operador del comercio</p></div><button class="secondary" data-action="support-refresh">Actualizar</button></div><div id="ticket-rows">${ticketRows(support.tickets)}</div>
  <details class="chart-data test-data"><summary>Datos de prueba (ficticios)</summary><div class="tablewrap"><table><thead><tr><th>Correo</th><th>Orden</th><th>Qué debería pasar</th></tr></thead><tbody>${testData.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details></section></div>`;
}
function ticketDetail({ticket,customer,messages}) {
  const actions = [['pendiente','Pendiente'],['resuelto','Aprobar y resolver'],['cerrado','Cerrar']].filter(([s])=>s!==ticket.status);
  return `<div class="dialog-head"><div><h2>${esc(ticket.subject)}</h2><small class="ticket-sub">${esc(ticket.ticketId)} · ${ticketTypes[ticket.type]??esc(ticket.type)} · prioridad ${esc(ticket.priority)}</small></div><button class="iconbtn" data-action="close" aria-label="Cerrar">${icon('close')}</button></div>
  <div class="ticket-body"><dl class="ticket-facts"><div><dt>Estado</dt><dd>${ticketState(ticket.status)}</dd></div><div><dt>Cliente</dt><dd>${esc(customer?.name??ticket.customerId)}${customer?.email?'<br><small>'+esc(customer.email)+'</small>':''}</dd></div><div><dt>Orden</dt><dd>${esc(ticket.orderId??'Sin orden')}${ticket.sku?'<br><small>'+esc(ticket.sku)+'</small>':''}</dd></div></dl>
  <h3>Historial</h3><ol class="timeline">${ticket.comments.map(c=>`<li><small>${esc(c.author)} · ${when(c.at)}</small><p>${esc(c.text)}</p></li>`).join('')}</ol>
  ${messages.length?`<details class="chart-data"><summary>Ver la conversación del chat (${messages.length} mensajes)</summary><div class="messages transcript">${messages.map(supportBubble).join('')}</div></details>`:''}
  <form id="ticket-form" data-id="${esc(ticket.ticketId)}"><label for="ticket-comment">Comentario del operador</label><textarea id="ticket-comment" name="comment" rows="2" maxlength="1000" placeholder="Opcional"></textarea><p role="alert" class="error" id="ticket-error"></p>
  <div class="form-actions">${actions.map(([s,l])=>`<button type="submit" name="status" value="${s}" class="${s==='resuelto'?'primary':'secondary'}">${l}</button>`).join('')}<button type="submit" name="status" value="" class="secondary">Solo comentar</button></div></form></div>`;
}
export {esc, routes, nav, dashboard, records, agentPage, contactRows, dealRows, supportPage, supportMessages, ticketRows, ticketDetail};
