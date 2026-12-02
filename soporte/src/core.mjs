// Acceso a los datos de soporte. Toda clave empieza con el tenant: T#<tenantId>.
// Ninguna función acepta una clave armada por fuera ni un tenant elegido por el modelo.
import { randomBytes } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { classifyPriority, cleanId, normalizeEmail, returnEligibility, ticketStatuses, ticketTypes } from './rules.mjs';

const table = process.env.TABLE_NAME || 'velyk-crm-soporte';
const db = DynamoDBDocumentClient.from(new DynamoDBClient({ maxAttempts: 2 }), { marshallOptions: { removeUndefinedValues: true } });

export const fail = (status, message) => Object.assign(new Error(message), { status });
const tenantKey = tenantId => {
  if (!/^[a-z0-9-]{2,40}$/.test(tenantId || '')) throw fail(400, 'Tenant inválido.');
  return 'T#' + tenantId;
};
const customerIndex = (tenantId, customerId) => tenantKey(tenantId) + '#CUST#' + customerId;
const newId = prefix => prefix + '-' + randomBytes(4).toString('hex').toUpperCase().slice(0, 7);
const strip = item => {
  if (!item) return null;
  const { pk, sk, gsi1pk, gsi1sk, ...rest } = item;
  return rest;
};

async function get(tenantId, sk) {
  const { Item } = await db.send(new GetCommand({ TableName: table, Key: { pk: tenantKey(tenantId), sk } }));
  return Item ?? null;
}

async function byCustomer(tenantId, customerId, prefix, limit) {
  const { Items = [] } = await db.send(new QueryCommand({
    TableName: table, IndexName: 'gsi1',
    KeyConditionExpression: 'gsi1pk = :c AND begins_with(gsi1sk, :p)',
    ExpressionAttributeValues: { ':c': customerIndex(tenantId, customerId), ':p': prefix },
    ScanIndexForward: false, Limit: limit,
  }));
  return Items.map(strip);
}

export async function getTenant(tenantId) {
  const config = await get(tenantId, 'CONFIG');
  if (!config || config.active === false) throw fail(404, 'Tenant inexistente.');
  return strip(config);
}

export async function findCustomer(tenantId, { email, customerId }) {
  let id = cleanId(customerId);
  if (!id && email) {
    const address = normalizeEmail(email);
    if (!address) return null;
    id = (await get(tenantId, 'EMAIL#' + address))?.customerId;
  }
  return id ? strip(await get(tenantId, 'CUST#' + id)) : null;
}

export async function getOrder(tenantId, orderId) {
  const id = cleanId(orderId);
  return id ? strip(await get(tenantId, 'ORDER#' + id)) : null;
}

export const listOrders = (tenantId, customerId, limit = 5) => byCustomer(tenantId, customerId, 'ORDER#', limit);
export const listCustomerTickets = (tenantId, customerId, limit = 10) => byCustomer(tenantId, customerId, 'TICKET#', limit);

export async function customerContext(tenantId, customer) {
  const [orders, tickets] = await Promise.all([listOrders(tenantId, customer.customerId), listCustomerTickets(tenantId, customer.customerId)]);
  return {
    customer: { customerId: customer.customerId, name: customer.name, email: customer.email, phone: customer.phone, externalId: customer.externalId },
    recentOrders: orders,
    openTickets: tickets.filter(ticket => !['resuelto', 'cerrado'].includes(ticket.status)),
  };
}

// Identidad del visitante del sitio: el correo y el número de orden tienen que coincidir.
export async function verifyBuyer(tenantId, email, orderId) {
  const [customer, order] = await Promise.all([findCustomer(tenantId, { email }), getOrder(tenantId, orderId)]);
  if (!customer || !order || order.customerId !== customer.customerId) return null;
  return { customer, order };
}

export async function checkReturn(tenantId, order, sku) {
  const [tenant, tickets] = await Promise.all([getTenant(tenantId), listCustomerTickets(tenantId, order.customerId, 25)]);
  return returnEligibility({ order, sku: cleanId(sku) ?? undefined, policy: tenant.returnPolicy, openTickets: tickets });
}

export async function createTicket(tenantId, input) {
  const type = ticketTypes.includes(input.type) ? input.type : null;
  if (!type || !input.customerId || !input.subject) throw fail(400, 'Faltan el tipo, el cliente o el asunto del ticket.');
  const now = new Date().toISOString();
  const order = input.orderId ? await getOrder(tenantId, input.orderId) : null;
  if (input.orderId && order?.customerId !== input.customerId) throw fail(400, 'La orden no pertenece a ese cliente.');
  const sku = cleanId(input.sku) ?? undefined;
  const comments = [{ at: now, author: input.author || 'sistema', text: input.description || input.subject }];
  let status = 'abierto';
  // Automatización: una devolución se valida contra la política antes de llegar al operador.
  if (type === 'devolucion' && order) {
    const check = await checkReturn(tenantId, order, sku);
    if (check.reasons.some(reason => reason.startsWith('Ya hay una devolución'))) throw fail(409, check.reasons.join(' '));
    status = check.eligible ? 'pendiente' : 'abierto';
    comments.push({ at: now, author: 'reglas', text: check.eligible
      ? 'Cumple la política de devolución. Falta la aprobación del operador. Plazo hasta ' + check.deadline + '.'
      : 'No cumple la política: ' + check.reasons.join(' ') + ' Revisar antes de responder.' });
  }
  const ticket = {
    ticketId: newId('TK'), customerId: input.customerId, orderId: order?.orderId, sku, type, status,
    priority: classifyPriority(type, input.subject + ' ' + (input.description || '')),
    subject: input.subject, channel: input.channel || 'chat', conversationId: input.conversationId,
    comments, created: now, updated: now, version: 1,
  };
  await db.send(new PutCommand({
    TableName: table,
    Item: { pk: tenantKey(tenantId), sk: 'TICKET#' + ticket.ticketId, gsi1pk: customerIndex(tenantId, ticket.customerId), gsi1sk: 'TICKET#' + now, ...ticket },
    ConditionExpression: 'attribute_not_exists(pk)',
  }));
  return ticket;
}

// onlyCustomerId limita el cambio a los tickets de ese cliente (uso público).
export async function updateTicket(tenantId, ticketId, { status, comment, author }, onlyCustomerId) {
  const id = cleanId(ticketId);
  const current = id ? await get(tenantId, 'TICKET#' + id) : null;
  if (!current || (onlyCustomerId && current.customerId !== onlyCustomerId)) throw fail(404, 'No encontramos ese ticket.');
  if (status !== undefined && !ticketStatuses.includes(status)) throw fail(400, 'Estado inválido.');
  if (!status && !comment) throw fail(400, 'Indicá un estado o un comentario.');
  const now = new Date().toISOString();
  const names = { '#u': 'updated', '#v': 'version', '#c': 'comments' };
  const values = { ':now': now, ':v': current.version, ':one': 1,
    ':c': [{ at: now, author: author || 'sistema', text: comment || 'Estado: ' + current.status + ' → ' + status + '.' }] };
  let update = 'SET #u = :now, #v = #v + :one, #c = list_append(#c, :c)';
  if (status) { names['#s'] = 'status'; values[':s'] = status; update += ', #s = :s'; }
  const { Attributes } = await db.send(new UpdateCommand({
    TableName: table, Key: { pk: tenantKey(tenantId), sk: 'TICKET#' + id },
    UpdateExpression: update, ConditionExpression: '#v = :v',
    ExpressionAttributeNames: names, ExpressionAttributeValues: values, ReturnValues: 'ALL_NEW',
  }));
  return strip(Attributes);
}

export async function getTicket(tenantId, ticketId) {
  const id = cleanId(ticketId);
  return id ? strip(await get(tenantId, 'TICKET#' + id)) : null;
}

export async function listTickets(tenantId, status, limit = 50) {
  const query = { TableName: table, KeyConditionExpression: 'pk = :t AND begins_with(sk, :p)', ExpressionAttributeValues: { ':t': tenantKey(tenantId), ':p': 'TICKET#' } };
  if (status) {
    query.FilterExpression = '#s = :s';
    query.ExpressionAttributeNames = { '#s': 'status' };
    query.ExpressionAttributeValues[':s'] = status;
  }
  const items = [];
  let ExclusiveStartKey;
  do {
    const page = await db.send(new QueryCommand({ ...query, ExclusiveStartKey }));
    items.push(...(page.Items ?? []).map(strip));
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey && items.length < limit);
  return items.sort((a, b) => b.created.localeCompare(a.created)).slice(0, limit);
}

export async function loadConversation(tenantId, conversationId) {
  if (!/^CV-[0-9A-F]{7}$/.test(conversationId || '')) return null;
  return strip(await get(tenantId, 'CONV#' + conversationId));
}

export async function saveConversation(tenantId, conversation) {
  const now = new Date().toISOString();
  const item = { ...conversation, conversationId: conversation.conversationId || newId('CV'), updated: now, created: conversation.created || now };
  await db.send(new PutCommand({
    TableName: table,
    Item: {
      pk: tenantKey(tenantId), sk: 'CONV#' + item.conversationId,
      ...(item.customerId ? { gsi1pk: customerIndex(tenantId, item.customerId), gsi1sk: 'CONV#' + now } : {}),
      ...item, expires: Math.floor(Date.now() / 1000) + 90 * 86400,
    },
  }));
  return item;
}

// Cupo por tenant (día) y por red del visitante (hora). Sin cupo no se llama al modelo.
export async function reserveQuota(tenantId, networkHash, { daily, hourly }) {
  const now = new Date();
  const expires = Math.floor(now.getTime() / 1000) + 2 * 86400;
  const counter = (sk, limit) => ({ Update: {
    TableName: table, Key: { pk: tenantKey(tenantId), sk },
    UpdateExpression: 'SET expires = :e ADD hits :one',
    ConditionExpression: 'attribute_not_exists(hits) OR hits < :limit',
    ExpressionAttributeValues: { ':e': expires, ':one': 1, ':limit': limit },
  } });
  try {
    await db.send(new TransactWriteCommand({ TransactItems: [
      counter('USAGE#day#' + now.toISOString().slice(0, 10), daily),
      counter('USAGE#ip#' + now.toISOString().slice(0, 13) + '#' + networkHash, hourly),
    ] }));
    return true;
  } catch (error) {
    if (error.name === 'TransactionCanceledException') return false;
    throw error;
  }
}

export const tableName = table;
export const client = db;
