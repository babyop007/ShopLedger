'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const store = require('../lib/store');
const app = require('../server');
const { once } = require('node:events');

test('HTTP integration: invoice, GST, chronological orders and numeric Khata settlement', async (t) => {
  const dbFile = path.join(__dirname, '../data/db.json');
  const source = fs.readFileSync(dbFile);
  let fixture = JSON.parse(source);
  // Route integration with isolated in-memory persistence, never write the original fixture.
  t.mock.method(store, 'read', () => structuredClone(fixture));
  t.mock.method(store, 'write', (db) => { fixture = structuredClone(db); });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function get(route) {
    const res = await fetch(base + route); assert.equal(res.status, 200); return res.json();
  }
  const audit = await get('/api/reports/gst-reconciliation');
  assert.equal(audit.totalChecked,8); assert.equal(audit.mismatchCount,0); assert.equal(audit.totalDelta,0);
  const html = await fetch(base+'/orders/1002/invoice');
  assert.equal(html.status,200); assert.match(await html.text(), /963\.90/);
  const history = await get('/api/orders');
  assert.deepEqual(history.map(x=>x.id),[1008,1007,1006,1005,1004,1003,1002,1001]);
  const jan = await get('/api/orders?from=2022-01-01&to=2022-01-31');
  assert.deepEqual(jan.map(x=>x.id),[1004,1003,1002]);
  const res = await fetch(base+'/api/customers/1/settle',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount:'500'})});
  assert.equal(res.status,201); const receipt=await res.json();
  assert.equal(receipt.customer.totalSettled,1700); assert.equal(receipt.customer.balance,732.01);
  const customer = (await get('/api/customers')).customers.find(x=>x.id===1);
  assert.equal(customer.totalSettled,1700); assert.equal(customer.balance,732.01);
  const bad = await fetch(base+'/api/customers/1/settle',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount:'abc'})});
  assert.equal(bad.status,400); assert.equal(fixture.customers.find(x=>x.id===1).totalSettled,1700);
  assert.deepEqual(fs.readFileSync(dbFile),source);
});

