'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');

test('ShopLedger HTTP: last sellable checkout, restore pending cancellation, reject duplicate cancellation', async t => {
  // The real HTTP routes read/write their own db.json: never run this scenario against source data.
  const root = path.join(__dirname, '..');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-ticket3-http-'));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(temp)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(temp).startsWith('shopledger-ticket3-http-'));
    fs.rmSync(temp, {recursive: true, force:true});
  });
  for (const dir of ['lib', 'routes', 'data', 'public', 'node_modules']) {
    fs.cpSync(path.join(root, dir), path.join(temp, dir), {recursive:true});
  }
  for (const file of ['config.js', 'server.js']) {
    fs.copyFileSync(path.join(root, file), path.join(temp,file));
  }
  const original = fs.readFileSync(path.join(root,'data','db.json'));
  const app = require(path.join(temp, 'server.js'));
  const server = app.listen(0, '127.0.0.1');
  await once(server,'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = async (route, body) => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + route, body === undefined
      ? undefined
      : {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
    return {status:response.status, body:await response.json()};
  };
  const stock = async id => {
    const {body} = await request('/api/products');
    const p = body.find(p => p.id === id);
    return [p.stock, p.reserved, p.sellable];
  };
  assert.deepEqual(await stock(6), [1,0,1]);
  assert.deepEqual(await stock(11), [4,3,1]);
  const order = await request('/api/orders', { items:[{id:6,qty:1},{id:11,qty:1}], paymentMode:'cash' });
  assert.equal(order.status,201);
  assert.deepEqual(await stock(6), [0,0,0]);
  assert.deepEqual(await stock(11), [3,3,0]);
  assert.equal((await request('/api/orders',{items:[{id:11,qty:1}]})).status,409);
  assert.equal((await request('/api/orders/' + order.body.id + '/cancel',{})).status,200);
  assert.deepEqual(await stock(6), [1,0,1]);
  assert.deepEqual(await stock(11), [4,3,1]);
  assert.equal((await request('/api/orders',{items:[{id:1,qty:9},{id:1,qty:8}]})).status,409);
  assert.deepEqual(await stock(1), [18,2,16]);

  const beforeOil = await stock(4);
  const cancelled = await request('/api/orders/1007/cancel',{});
  assert.equal(cancelled.status,200);
  assert.equal(cancelled.body.status,'cancelled');
  assert.deepEqual(await stock(6), [3,0,3]);
  assert.deepEqual(await stock(4), [beforeOil[0]+2,beforeOil[1],beforeOil[2]+2]);
  assert.equal((await request('/api/orders/1007/cancel',{})).status,400);
  assert.deepEqual(await stock(6), [3,0,3]);
  assert.deepEqual(await stock(4), [beforeOil[0]+2,beforeOil[1],beforeOil[2]+2]);
  assert.deepEqual(fs.readFileSync(path.join(root,'data','db.json')),original);
});
