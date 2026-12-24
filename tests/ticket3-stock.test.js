'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

function seed() {
  return JSON.parse(fs.readFileSync(path.join(__dirname, '../data/db.json'), 'utf8'));
}
function product(db, id) { return inventory.find(db.products, id); }

test('last sellable ghee can be ordered (physical 1, reserved 0)', () => {
  const db = seed(), p = product(db, 6);
  assert.equal(inventory.getSellableStock(p), 1);
  assert.equal(inventory.check(db.products, [{id: p.id, qty: 1}]).ok, true);
  inventory.reserve(db.products, [{id: p.id, qty: 1}]);
  assert.equal(p.stock, 0);
  assert.equal(inventory.getSellableStock(p), 0);
});

test('quantity equal to stock minus wholesale reservations succeeds without using holds', () => {
  const db = seed(), p = product(db, 11);
  assert.deepEqual([p.stock, p.reserved, inventory.getSellableStock(p)], [4, 3, 1]);
  assert.equal(inventory.check(db.products, [{id: p.id, qty: 1}]).ok, true);
  inventory.reserve(db.products, [{id: p.id, qty: 1}]);
  assert.deepEqual([p.stock, p.reserved, inventory.getSellableStock(p)], [3, 3, 0]);
  assert.equal(inventory.check(db.products, [{id: p.id, qty: 1}]).ok, false);
});

test('over-sellable demand, zero stock, and unknown ID are refused without mutation', () => {
  const db = seed(), before = JSON.stringify(db.products);
  for (const item of [{id: 11, qty: 2}, {id: 10, qty: 1}, {id: 9999, qty: 1}]) {
    assert.equal(inventory.check(db.products, [item]).ok, false);
  }
  assert.equal(JSON.stringify(db.products), before);
});

test('duplicate lines of same product share sellable capacity', () => {
  const db = seed(), p = product(db, 1);
  assert.equal(inventory.getSellableStock(p), 16);
  assert.equal(inventory.check(db.products, [{id: 1, qty: 8}, {id: '1', qty: 8}]).ok, true);
  assert.equal(inventory.check(db.products, [{id: 1, qty: 9}, {id: '1', qty: 8}]).ok, false);
});

test('cancel existing order #1002 restores exactly the physical stock quantities, keeps holds', () => {
  const db = seed(), a = product(db, 1), b = product(db, 4);
  const before = [a.stock, a.reserved, b.stock, b.reserved];
  const result = orders.cancel(db, 1002, 'Ticket 3 test');
  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.equal(result.order.cancelReason, 'Ticket 3 test');
  assert.ok(result.order.cancelledAt);
  assert.deepEqual([a.stock, a.reserved, b.stock, b.reserved],
    [before[0]+1, before[1], before[2]+2, before[3]]);
});

test('reserve then cancel returns sellable and physical stock to original, with no hold changes', () => {
  const db = seed(), p = product(db, 1), items = [{id: p.id, qty: 2}];
  const before = [p.stock, p.reserved, inventory.getSellableStock(p)];
  assert.equal(inventory.check(db.products, items).ok, true);
  inventory.reserve(db.products, items);
  const order = orders.add(db, {items, paymentMode: 'cash'});
  assert.equal(orders.cancel(db, order.id).ok, true);
  assert.deepEqual([p.stock, p.reserved, inventory.getSellableStock(p)], before);
});

test('legacy productId cancellation restores physical stock and never reduces reservations', () => {
  const p = {id: 1, stock: 3, reserved: 2};
  inventory.release([p], [{productId: '1', qty: 2}]);
  assert.deepEqual(p, {id: 1, stock: 5, reserved: 2});
});

test('first Khata cancellation restores stock and reverses debit; second cancellation is inert', () => {
  const db = seed(), p = product(db, 8), customer = db.customers.find(c => c.id === 1);
  const before = [p.stock, p.reserved, customer.totalBilled];
  const order = orders.get(db, 1001);
  assert.equal(orders.cancel(db, order.id).ok, true);
  assert.deepEqual([p.stock, p.reserved, customer.totalBilled],
    [before[0]+2, before[1], Math.round((before[2]-order.total+1e-9)*100)/100]);
  const afterFirst = JSON.stringify(db);
  assert.equal(orders.cancel(db, order.id).ok, false);
  assert.equal(JSON.stringify(db), afterFirst);
});

test('unknown order does not mutate database', () => {
  const db = seed(), before = JSON.stringify(db);
  assert.equal(orders.cancel(db, 9999).ok, false);
  assert.equal(JSON.stringify(db), before);
});

test('slide reproduction: pending order #1007 restores both line quantities with holds intact', () => {
  const db = seed(), ghee = product(db, 6), oil = product(db, 4);
  const before = [ghee.stock, ghee.reserved, oil.stock, oil.reserved];
  assert.equal(orders.get(db, 1007).status, 'pending');
  const result = orders.cancel(db, 1007);
  assert.equal(result.ok, true);
  assert.equal(result.order.status, 'cancelled');
  assert.deepEqual([ghee.stock, ghee.reserved, oil.stock, oil.reserved],
    [before[0]+2, before[1], before[2]+2, before[3]]);
});
