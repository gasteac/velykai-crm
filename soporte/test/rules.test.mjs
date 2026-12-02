import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyPriority, cleanId, normalizeEmail, returnEligibility } from '../src/rules.mjs';

const policy = { returnDays: 30, excludedCategories: ['color-a-medida'], conditions: 'Envase cerrado.' };
const now = Date.parse('2026-12-02T12:00:00Z');
const order = (extra = {}) => ({ orderId: 'AR-1', customerId: 'C-1', status: 'entregado', deliveredAt: '2026-11-22T12:00:00Z',
  items: [{ sku: 'LAT', name: 'Látex', category: 'latex' }, { sku: 'TIN', name: 'A color', category: 'color-a-medida' }], ...extra });

test('devuelve un producto dentro del plazo', () => {
  const result = returnEligibility({ order: order(), sku: 'LAT', policy, now });
  assert.equal(result.eligible, true);
  assert.equal(result.deadline, '2026-12-22');
});

test('rechaza fuera de plazo, categoría excluida, sin entregar y duplicados', () => {
  assert.match(returnEligibility({ order: order({ deliveredAt: '2026-10-01T00:00:00Z' }), sku: 'LAT', policy, now }).reasons[0], /plazo es de 30/);
  assert.match(returnEligibility({ order: order(), sku: 'TIN', policy, now }).reasons[0], /No admite/);
  assert.match(returnEligibility({ order: order({ status: 'en camino', deliveredAt: undefined }), sku: 'LAT', policy, now }).reasons[0], /no figura como entregada/);
  const openTickets = [{ ticketId: 'TK-1', type: 'devolucion', orderId: 'AR-1', status: 'pendiente', sku: 'LAT' }];
  assert.equal(returnEligibility({ order: order(), sku: 'LAT', policy, now, openTickets }).eligible, false);
  assert.equal(returnEligibility({ order: order(), sku: 'NOPE', policy, now }).eligible, false);
});

test('normaliza identificadores y clasifica prioridad', () => {
  assert.equal(normalizeEmail(' Juan@Ejemplo.com '), 'juan@ejemplo.com');
  assert.equal(normalizeEmail('no-es-correo'), null);
  assert.equal(cleanId('#ar-1001'), 'AR-1001');
  assert.equal(cleanId('T#otro'), null);
  assert.equal(classifyPriority('reclamo', 'llegó roto'), 'alta');
  assert.equal(classifyPriority('devolucion', 'Me dio alergia el olor'), 'urgente');
  assert.equal(classifyPriority('consulta', 'horarios'), 'baja');
});
