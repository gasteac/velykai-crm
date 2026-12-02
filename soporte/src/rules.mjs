// Reglas de negocio puras: sin AWS, para poder probarlas sin red.
// El modelo nunca decide si algo se puede devolver: lo decide este archivo.

const DAY = 86400000;

export const ticketTypes = ['devolucion', 'reclamo', 'consulta', 'entrega'];
export const ticketStatuses = ['abierto', 'pendiente', 'resuelto', 'cerrado'];

export function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function cleanId(value, max = 40) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const id = String(value).trim().toUpperCase().replace(/^#/, '');
  return id.length && id.length <= max && /^[A-Z0-9-]+$/.test(id) ? id : null;
}

export function cleanText(value, max) {
  if (typeof value !== 'string') return null;
  const text = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
  return text && text.length <= max ? text : null;
}

// Decide si un producto de una orden se puede devolver según la política del tenant.
export function returnEligibility({ order, sku, policy, openTickets = [], now = Date.now() }) {
  const reasons = [];
  if (!order) return { eligible: false, reasons: ['No encontramos esa orden.'] };
  const items = sku ? order.items.filter(item => item.sku === sku) : order.items;
  if (!items.length) return { eligible: false, reasons: ['Ese producto no figura en la orden.'] };
  if (order.status !== 'entregado' || !order.deliveredAt) {
    reasons.push('La orden todavía no figura como entregada (estado: ' + order.status + ').');
  } else {
    const days = Math.floor((now - Date.parse(order.deliveredAt)) / DAY);
    if (days > policy.returnDays) reasons.push('Pasaron ' + days + ' días desde la entrega y el plazo es de ' + policy.returnDays + ' días.');
  }
  const excluded = items.filter(item => policy.excludedCategories.includes(item.category));
  if (excluded.length) reasons.push('No admite devolución: ' + excluded.map(item => item.name + ' (' + item.category + ')').join(', ') + '.');
  const duplicate = openTickets.find(ticket => ticket.type === 'devolucion' && ticket.orderId === order.orderId &&
    !['resuelto', 'cerrado'].includes(ticket.status) && (!sku || !ticket.sku || ticket.sku === sku));
  if (duplicate) reasons.push('Ya hay una devolución abierta para esta orden: ' + duplicate.ticketId + '.');
  return {
    eligible: reasons.length === 0,
    reasons,
    conditions: policy.conditions,
    deadline: order.deliveredAt ? new Date(Date.parse(order.deliveredAt) + policy.returnDays * DAY).toISOString().slice(0, 10) : null,
  };
}

// Clasificación determinística de prioridad: las palabras de riesgo suben el ticket.
export function classifyPriority(type, text) {
  const value = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/intoxic|alergi|quemadura|herid|incendio|denuncia|defensa del consumidor|abogad/.test(value)) return 'urgente';
  if (type === 'reclamo' || /roto|danad|vencid|equivocad|no llego|cobr\w* de mas|doble cobro/.test(value)) return 'alta';
  return type === 'consulta' ? 'baja' : 'normal';
}
