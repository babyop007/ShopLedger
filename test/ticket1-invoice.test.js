const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../data/db.json');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');
const order = id => db.orders.find(o => o.id === id);
const money = n => Math.round((n + 1e-9) * 100) / 100;

test('all eight seed invoices match recorded checkout totals and GST', () => {
  for (const o of db.orders) {
    const actual = invoice.computeInvoiceFigures(o);
    for (const key of ['subtotal', 'discount', 'tax', 'total'])
      assert.equal(actual[key], o[key], '#' + o.id + ' ' + key);
    assert.equal(money(actual.cgst + actual.sgst), actual.tax);
    assert.equal(money(actual.rows.reduce((s, r) => s + r.lineTax, 0)), actual.tax);
    assert.equal(money(actual.rows.reduce((s, r) => s + r.line, 0)), actual.subtotal);
  }
});
test('SAVE10 on order 1002 is pre-tax and GST is on discounted lines', () => {
  const i = invoice.computeInvoiceFigures(order(1002));
  assert.deepEqual([i.subtotal, i.discount, i.tax, i.total], [1020, 102, 45.9, 963.9]);
  assert.deepEqual(i.rows.map(r => [r.gstPercent, r.lineTax]), [[5, 28.8], [5, 17.1]]);
});
test('SAVE10 cap is respected on order 1004', () => {
  const i = invoice.computeInvoiceFigures(order(1004));
  assert.deepEqual([i.discount, i.tax, i.total], [150, 104.5, 2194.5]);
});
test('mixed HSN GST slabs for 1001 and 1007, unchanged 18% order 1008', () => {
  assert.deepEqual(invoice.computeInvoiceFigures(order(1001)).rows.map(r => r.gstPercent), [18, 5]);
  assert.deepEqual(invoice.computeInvoiceFigures(order(1007)).rows.map(r => r.gstPercent), [12, 5]);
  assert.equal(invoice.computeInvoiceFigures(order(1008)).total, 590);
});
test('flat coupon is apportioned before mixed-slab GST', () => {
  const i = invoice.computeInvoiceFigures(order(1003));
  assert.deepEqual([i.discount, i.tax, i.cgst, i.sgst, i.total], [50, 49.35, 24.68, 24.67, 399.35]);
  assert.deepEqual(i.rows.map(r => r.lineTax), [27.3, 22.05]);
});
test('invoice uses checkout rules for invalid, expired, and below-minimum coupons', () => {
  const items = [{id: 1, price: 100, qty: 2, hsn: '1006', name: 'Rice'}];
  for (const code of ['invalid', 'DIWALI20', 'SAVE10', 'FLAT50', '']) {
    const i = invoice.computeInvoiceFigures({items, coupon: code});
    assert.deepEqual([i.discount,i.tax,i.total], [0,10,210], code);
  }
});
test('explicit GST rate zero, decimal rate, fallback, and normalized coupon', () => {
  const items = [{id: 1, price: 100, qty: 2, gstRate: 0}, {id: 2, price: 100, qty: 2, gstRate: .12}, {id: 3, price: 100, qty: 2, hsn: 'unknown'}];
  const i = invoice.computeInvoiceFigures({items, coupon: ' save10 '});
  assert.deepEqual([i.discount,i.tax,i.total], [60,54,594]);
  assert.deepEqual(i.rows.map(r => r.gstPercent), [0,12,18]);
});
test('invoice HTML displays the reconciled total and only warns about real differences', () => {
  const html = invoice.render(order(1002));
  assert.match(html, /Invoice Total[^<]*<\/td><td class="r">[^<]*963\.90/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
  assert.match(invoice.render({...order(1002), total: 1}), /Accountant Reconciliation Notice/);
});
test('GST audit reconciles eight orders with zero mismatches/delta', () => {
  const r = reports.getGstReconciliation(db);
  assert.deepEqual([r.totalChecked, r.mismatchCount, r.totalDelta], [8,0,0]);
});
test('invoice is non-mutating and empty orders do not generate charges', () => {
  const o = structuredClone(order(1002));
  const before = structuredClone(o);
  invoice.computeInvoiceFigures(o);
  assert.deepEqual(o, before);
  const i = invoice.computeInvoiceFigures({coupon:'FLAT50'});
  assert.deepEqual([i.subtotal,i.discount,i.tax,i.total,i.rows.length], [0,0,0,0,0]);
});
