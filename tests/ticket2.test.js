const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dates = require('../lib/dates');
const orders = require('../lib/orders');
const ledger = require('../lib/ledger');

function seed() {
  return JSON.parse(fs.readFileSync(path.join(__dirname, '../data/db.json'), 'utf8'));
}
function ids(list) { return list.map(order => order.id); }

test('order history sorts all eight seeded orders chronologically, newest first', () => {
  const db = seed();
  const before = structuredClone(db);
  assert.deepEqual(ids(orders.list(db)), [1008,1007,1006,1005,1004,1003,1002,1001]);
  assert.deepEqual(db, before);
});
test('date picker January filter excludes unrelated months and includes bounds', () => {
  const db = seed();
  assert.deepEqual(ids(orders.list(db, { from: '2022-01-01', to: '2022-01-31' })), [1004,1003,1002]);
});
test('range spans year and month boundaries using either date notation', () => {
  const db = seed();
  assert.deepEqual(ids(orders.list(db, { from: '28/12/2021', to: '05/01/2022' })), [1002,1001]);
  assert.deepEqual(ids(orders.list(db, { from: '2022-02-18' })), [1008,1007,1006]);
  assert.deepEqual(ids(orders.list(db, { to: '05/01/2022' })), [1002,1001]);
});
test('search and status remain compatible with inclusive date filtering', () => {
  assert.deepEqual(ids(orders.list(seed(), { status:'completed', search:'  MEERA ', from:'2021-12-28', to:'2022-02-18' })), [1006,1001]);
  assert.deepEqual(ids(orders.list(seed(), { status:'pending', from:'2022-03-04', to:'2022-03-04' })), [1007]);
});
test('fiscal year remains Apr-Mar for both input formats', () => {
  assert.equal(dates.getFiscalYear('31/03/2022'), 'FY21-22');
  assert.equal(dates.getFiscalYear('2022-04-01'), 'FY22-23');
});
test('string payment adds arithmetically, records numeric receipts, and updates balance', () => {
  const db = seed();
  const customer = db.customers[0];
  const result = ledger.recordSettlement(db, customer.id, '500', 'upi', 'Regression test');
  assert.equal(result.ok, true);
  assert.equal(customer.totalSettled, 1700);
  assert.equal(customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
  assert.deepEqual(db.settlements[0], result.settlement);
  assert.equal(ledger.listCustomers(db)[0].balance, 732.01);
});
test('decimal and repeated settlements retain numeric money totals', () => {
  const db = seed();
  const customer = db.customers[0];
  assert.equal(ledger.recordSettlement(db, customer.id, 0.1).ok, true);
  assert.equal(ledger.recordSettlement(db, customer.id, '0.20').ok, true);
  assert.equal(customer.totalSettled, 1200.3);
  assert.equal(customer.balance, 1231.71);
});
test('missing legacy totalSettled starts from zero', () => {
  const db = seed();
  const customer = db.customers[0];
  delete customer.totalSettled;
  assert.equal(ledger.recordSettlement(db, customer.id, '25.50').ok, true);
  assert.equal(customer.totalSettled, 25.5);
  assert.equal(customer.balance, 2406.51);
});
test('invalid, missing and non-positive settlement input never mutates data', () => {
  for (const value of ['', '  ', 'abc', '0', '-5', 'Infinity', NaN, Infinity, null, undefined, true, [], [10], {}, 0.001]) {
    const db = seed();
    const before = structuredClone(db);
    assert.equal(ledger.recordSettlement(db, 1, value).ok, false, 'invalid: ' + String(value));
    assert.deepEqual(db, before);
  }
});
test('unknown settlement customer does not mutate data', () => {
  const db = seed();
  const before = structuredClone(db);
  assert.equal(ledger.recordSettlement(db, 999999, '50').ok, false);
  assert.deepEqual(db, before);
});
