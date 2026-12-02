#!/usr/bin/env node
// Servidor MCP (stdio) para operadores y agentes internos de Velyk.
// Entra con las credenciales de AWS de quien lo ejecuta: IAM decide quién puede leer y escribir.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import * as crm from './core.mjs';
import { ticketStatuses, ticketTypes } from './rules.mjs';

const allowed = (process.env.VELYK_TENANTS || '').split(',').map(value => value.trim()).filter(Boolean);
const server = new McpServer({ name: 'velyk-crm', version: '0.1.0' });
const tenant = z.string().regex(/^[a-z0-9-]{2,40}$/).describe('ID del tenant, por ejemplo pintureria-prueba.');
const ok = value => ({ content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] });
const problem = message => ({ isError: true, content: [{ type: 'text', text: message }] });

function tool(name, description, shape, run) {
  server.registerTool(name, { description, inputSchema: { tenant_id: tenant, ...shape } }, async input => {
    if (allowed.length && !allowed.includes(input.tenant_id)) return problem('Este servidor no tiene habilitado el tenant ' + input.tenant_id + '.');
    try { return ok(await run(input)); }
    catch (error) { return problem(error.status ? error.message : 'No se pudo consultar el CRM: ' + (error?.name || 'error')); }
  });
}

async function customerOf(tenantId, email, customerId) {
  const customer = await crm.findCustomer(tenantId, { email, customerId });
  if (!customer) throw crm.fail(404, 'No existe un cliente con ese correo o ID en este tenant.');
  return customer;
}

tool('get_customer_context', 'Perfil del cliente, compras recientes y tickets abiertos.',
  { email: z.string().optional(), customer_id: z.string().optional() },
  async ({ tenant_id, email, customer_id }) => crm.customerContext(tenant_id, await customerOf(tenant_id, email, customer_id)));

tool('check_order_status', 'Detalle de una orden: productos, fechas y estado de entrega.',
  { order_id: z.string() },
  async ({ tenant_id, order_id }) => {
    const order = await crm.getOrder(tenant_id, order_id);
    if (!order) throw crm.fail(404, 'No existe esa orden.');
    return order;
  });

tool('verify_return_eligibility', 'Aplica la política de devoluciones del tenant a una orden o a un producto.',
  { order_id: z.string(), sku: z.string().optional() },
  async ({ tenant_id, order_id, sku }) => {
    const order = await crm.getOrder(tenant_id, order_id);
    if (!order) throw crm.fail(404, 'No existe esa orden.');
    return crm.checkReturn(tenant_id, order, sku);
  });

tool('create_ticket', 'Registra un reclamo, devolución, consulta o problema de entrega.',
  { customer_id: z.string(), type: z.enum(ticketTypes), subject: z.string().max(120), description: z.string().max(1500),
    order_id: z.string().optional(), sku: z.string().optional() },
  ({ tenant_id, customer_id, type, subject, description, order_id, sku }) =>
    crm.createTicket(tenant_id, { customerId: customer_id, type, subject, description, orderId: order_id, sku, channel: 'mcp', author: 'operador' }));

tool('update_ticket', 'Cambia el estado de un ticket o le agrega un comentario.',
  { ticket_id: z.string(), status: z.enum(ticketStatuses).optional(), comment: z.string().max(1000).optional() },
  ({ tenant_id, ticket_id, status, comment }) => crm.updateTicket(tenant_id, ticket_id, { status, comment, author: 'operador' }));

tool('list_tickets', 'Lista los tickets del tenant, del más reciente al más viejo.',
  { status: z.enum(ticketStatuses).optional(), limit: z.number().int().min(1).max(100).optional() },
  ({ tenant_id, status, limit }) => crm.listTickets(tenant_id, status, limit));

await server.connect(new StdioServerTransport());
