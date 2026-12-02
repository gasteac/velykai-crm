// Carga dos tenants de demostración. Datos ficticios: la política de Arandú es de ejemplo hasta que la confirme el cliente.
import { BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import { client, tableName } from '../src/core.mjs';

const daysAgo = days => new Date(Date.now() - days * 86400000).toISOString();
const items = [];
const put = item => items.push(item);

function tenant(tenantId, config, customers, orders) {
  const pk = 'T#' + tenantId;
  put({ pk, sk: 'CONFIG', tenantId, active: true, ...config });
  for (const customer of customers) {
    put({ pk, sk: 'CUST#' + customer.customerId, ...customer });
    put({ pk, sk: 'EMAIL#' + customer.email, customerId: customer.customerId });
  }
  for (const order of orders) {
    put({ pk, sk: 'ORDER#' + order.orderId, gsi1pk: pk + '#CUST#' + order.customerId, gsi1sk: 'ORDER#' + order.created, ...order });
  }
}

tenant('arandu-pinturas', {
  name: 'Arandú Pinturas', agentName: 'Aran',
  humanContact: 'WhatsApp +54 9 379 429-9292',
  origins: ['https://main.d174upz5869t4p.amplifyapp.com'],
  limits: { daily: 300, hourly: 20 },
  returnPolicy: { returnDays: 30, excludedCategories: ['color-a-medida'], conditions: 'Envase cerrado y sin uso, con la factura de compra.' },
}, [
  { customerId: 'C-0001', externalId: 'arandu-web-118', name: 'Juan Carlos Gómez', email: 'juancarlos@ejemplo.com', phone: '+54 9 379 400-0001' },
  { customerId: 'C-0002', externalId: 'arandu-web-207', name: 'Marta Benítez', email: 'marta@ejemplo.com', phone: '+54 9 379 400-0002' },
], [
  { orderId: 'AR-1001', customerId: 'C-0001', created: daysAgo(14), status: 'entregado', deliveredAt: daysAgo(10), total: 98400,
    items: [{ sku: 'LAT-INT-20', name: 'Látex interior mate blanco 20 L', category: 'latex', qty: 1, price: 86900 }, { sku: 'ROD-23', name: 'Rodillo lana 23 cm', category: 'herramientas', qty: 1, price: 11500 }] },
  { orderId: 'AR-1002', customerId: 'C-0001', created: daysAgo(70), status: 'entregado', deliveredAt: daysAgo(66), total: 54000,
    items: [{ sku: 'ESM-SAT-4', name: 'Esmalte sintético satinado 4 L', category: 'esmaltes', qty: 1, price: 54000 }] },
  { orderId: 'AR-1003', customerId: 'C-0001', created: daysAgo(2), status: 'en camino', total: 71200,
    items: [{ sku: 'TIN-MED-10', name: 'Látex preparado a color 10 L', category: 'color-a-medida', qty: 1, price: 71200 }] },
  { orderId: 'AR-1004', customerId: 'C-0002', created: daysAgo(5), status: 'entregado', deliveredAt: daysAgo(3), total: 62500,
    items: [{ sku: 'TIN-MED-4', name: 'Esmalte preparado a color 4 L', category: 'color-a-medida', qty: 1, price: 62500 }] },
]);

tenant('demo-tienda', {
  name: 'Tienda Demo', agentName: 'Nico', humanContact: 'soporte@tienda-demo.ejemplo',
  origins: ['http://localhost:4180'], limits: { daily: 100, hourly: 10 },
  returnPolicy: { returnDays: 10, excludedCategories: [], conditions: 'Producto sin uso.' },
}, [
  { customerId: 'C-0001', externalId: 'demo-1', name: 'Ana Ruiz', email: 'juancarlos@ejemplo.com', phone: '' },
], [
  { orderId: 'AR-1001', customerId: 'C-0001', created: daysAgo(3), status: 'entregado', deliveredAt: daysAgo(1), total: 1000,
    items: [{ sku: 'X-1', name: 'Producto de otra tienda', category: 'general', qty: 1, price: 1000 }] },
]);

for (let i = 0; i < items.length; i += 25) {
  await client.send(new BatchWriteCommand({ RequestItems: { [tableName]: items.slice(i, i + 25).map(Item => ({ PutRequest: { Item } })) } }));
}
console.log('Cargados ' + items.length + ' registros en ' + tableName);
