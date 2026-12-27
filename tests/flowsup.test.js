import test from 'node:test';
import assert from 'node:assert/strict';
import { schedule, sum, shift, dateAt } from '../core.js';
import { clean, sample, blank, fixLoan } from '../data.js';
import { model, agenda, flow, tiles, bundle, SPAN } from '../model.js';

const book = x => clean({ checks: [{ date: '2027-01-01', amount: 10e6 }], incomes: [], living: { items: [] }, loans: [], ...x });
const loan = x => fixLoan({ dir: 'borrow', cat: 'A', principal: 12e6, start: '2026-12-05', first: '2027-01-05', end: '2027-12-05', mode: 'equal', basis: 'none', ...x });

test('gốc các kỳ cộng lại đúng bằng số vay', () => {
  for (const mode of ['equal', 'bullet', 'annuity']) for (const basis of ['none', 'flat', 'reducing', 'fixed', 'total']) {
    const rows = schedule(loan({ principal: 10000001, mode, basis, rate: 1.7, fixed: 123457 })).rows;
    assert.equal(sum(rows, r => r.principal), 10000001); assert.equal(rows.length, 12);
  }
});
test('tổng lãi cả khoản không lệch một đồng', () => assert.equal(sum(schedule(loan({ basis: 'total', fixed: 1000003 })).rows, r => r.interest), 1000003));
test('ngày 31 rơi vào cuối tháng ngắn', () => assert.equal(dateAt('2027-02', 31), '2027-02-28'));

test('lãi thu trả nợ trước, thiếu mới cắn vào lương', () => {
  const s = book({ incomes: [{ label: 'Lương', amount: 15e6, day: 9, kind: 'pay' }], living: { items: [{ label: 'Ăn', amount: 4e6 }] },
    loans: [loan({ basis: 'fixed', fixed: 2e6 }), loan({ dir: 'lend', cat: 'B', open: true, basis: 'fixed', fixed: 1e6 })] });
  const m = model(s).months[0];
  assert.equal(m.gain, 1e6); assert.equal(m.debt, 3e6); assert.equal(m.bite, 2e6); assert.equal(m.left, 15e6 - 2e6 - 4e6);
  assert.equal(m.end, 10e6 + 15e6 + 1e6 - 3e6 - 4e6); assert.equal(m.gap, 11e6 - 12e6 - m.end);
});
test('khoản trước ngày chốt không trừ lần nữa vào số dư', () => {
  const s = book({ checks: [{ date: '2027-01-10', amount: 5e6 }], loans: [loan()] }), m = model(s);
  assert.equal(m.months[0].end, 5e6); assert.equal(m.months[1].end, 4e6); assert.equal(m.months[0].debt, 1e6); assert.equal(m.months[0].run.debt, 0);
});
test('khoản bất ngờ chỉ tính đúng một tháng', () => {
  const m = model(book({ living: { items: [{ label: 'X', amount: 1e6, from: '2027-02', until: '2027-02' }] } })).months;
  assert.deepEqual(m.map(x => x.once), [0, 1e6, 0, 0, 0, 0, 0]);
});
test('tiền về trễ không làm số dư đẹp hơn', () => { for (const x of model(sample()).months) assert.ok(x.lateLow.end <= x.low.end + 1); });

test('tiền trễ qua cuối tháng rơi sang tháng sau', () => {
  const s = book({ delay: 3, incomes: [{ label: 'L', amount: 9e6, day: 30 }], living: { items: [{ label: 'T', amount: 8e6, day: 1 }] } }), m = model(s).months;
  assert.equal(m[0].end, 11e6); assert.equal(m[1].low.end, 3e6); assert.equal(m[1].lateLow.end, -6e6); assert.equal(m[1].lateLow.day, 1);
});
test('cần giữ không bao giờ dưới mức an toàn', () => {
  const m = model(book({ safe: 10e6, incomes: [{ label: 'L', amount: 18e6, day: 1 }], checks: [{ date: '2027-01-20', amount: 5e6 }] })).months[0];
  assert.equal(m.keep, 10e6); assert.equal(m.spare, -5e6);
});
test('id lạ hoặc trùng được thay', () => {
  const s = clean({ incomes: [], loans: [{ id: '"><b>' }, { id: 'a' }, { id: 'a' }, {}, {}] }), ids = s.loans.map(x => x.id);
  assert.equal(new Set(ids).size, 5); assert.ok(ids.every(x => /^[\w-]+$/.test(x) && x !== 'undefined'));
});

test('từ số dư đầu tới số cắt được: khớp từng dòng, kể cả gốc thu về, vay mới và cho vay mới', () => {
  const near = (a, b, t) => assert.ok(Math.abs(a - b) < 3, t + ': ' + a + ' khác ' + b), s = sample(), k = shift(s.checks.at(-1).date.slice(0, 7), 1);
  const extra = [['lend', 20e6], ['borrow', 9e6]].map(([dir, principal]) => fixLoan({ dir, cat: 'Mới', principal, start: k + '-10', first: shift(k, 1) + '-10', end: shift(k, 3) + '-10', mode: 'equal', basis: 'none', disburse: true }));
  for (const loans of [s.loans, [...s.loans, ...extra]]) for (const amount of [24e6, 0]) {
    const M = model({ ...s, loans, checks: [{ ...s.checks.at(-1), amount }] });
    M.months.forEach((c, i) => {
      const xs = flow(c), v = key => xs.find(x => x.key === key)?.v || 0;
      xs.forEach(y => near(sum(y.parts, p => p.a), y.v, y.key)); near(v('open') + v('in') - v('out'), v('end'), 'cuối'); near(v('end') - v('keep'), v('cut') - v('lack'), 'cắt');
      near(v('in') - v('out') - v('back') - v('loanIn') + v('lendOut'), c.run.left, 'thu trừ chi'); if (i) near(v('open'), M.months[i - 1].end, 'nối tháng');
    });
    if (loans !== s.loans) { const at = key => M.months.map(c => flow(c).find(x => x.key === key)?.v || 0); near(at('lendOut')[1], 20e6, 'cho vay'); near(at('loanIn')[1], 9e6, 'vay'); near(sum(at('back'), x => x), 20e6, 'gốc về'); }
  }
});
test('thu nhập khác: giữ đúng loại, đổi loại không đổi số dư, không bị coi là kỳ lương', () => {
  const make = kind => model(book({ incomes: [{ label: 'X', amount: 3e6, day: 4, kind }, { label: 'L', amount: 9e6, day: 9, kind: 'pay' }] })), a = make('other'), b = make('pay'), x = a.months[0];
  assert.deepEqual([x.other, x.pay, x.gain], [3e6, 9e6, 0]); assert.equal(flow(x).find(y => y.key === 'other').v, 3e6); assert.equal(agenda(a, 0, '2000-01-01').pay.d, 9); assert.equal(agenda(b, 0, '2000-01-01').pay.d, 4);
  a.months.forEach((m, i) => { for (const k of ['end', 'gap', 'profit', 'left', 'keep']) assert.equal(m[k], b.months[i][k]); });
  assert.equal(clean({ loans: [], incomes: [{ kind: 'lạ', amount: 1 }] }).incomes[0].kind, 'pay');
});
test('chốt giữa tháng: số dư ngày chốt cộng vào trừ ra đúng bằng số dư cuối tháng', () => {
  for (const d of [2, 10, 20, 28]) {
    const s = sample(), M = model({ ...s, checks: [{ date: s.checks.at(-1).date.slice(0, 8) + String(d).padStart(2, '0'), amount: 9e6 }] }), c = M.months[0];
    const v = key => flow(c).find(x => x.key === key)?.v || 0; assert.ok(Math.abs(9e6 + v('in') - v('out') - c.end) < 3, 'ngày ' + d); assert.ok(c.run.debt <= c.debt && c.run.fix < c.fix); assert.equal(M.months[1].run.left, M.months[1].left);
  }
});
test('lịch dòng tiền: chỉ các ngày quan trọng, đúng số dư cuối ngày, không bỏ sót ngày âm', () => {
  const s = sample(), M = model(s), size = x => sum(x.rows, y => Math.abs(y.a));
  M.ks.forEach((_, i) => {
    const A = agenda(M, i, '2000-01-01'), ds = M.months[i].days, big = ds.filter(d => d.rows.length).map(size).sort((a, b) => b - a);
    assert.equal(A.days.length, Math.min(6, big.length));
    A.days.forEach(x => { const d = ds.find(d => d.d === x.d); assert.equal(d.v, x.v); assert.ok(size(d) >= big[Math.min(6, big.length) - 1]); assert.ok(Math.abs(sum(x.into, y => y.a) - sum(x.out, y => y.a) - d.a + d.b) < 2); });
    assert.equal(A.pay.d, 9); assert.ok(A.owe > 0 && A.owe < M.months[i].debt);
  });
  assert.ok(agenda(M, 0, M.ks[0] + '-10').days.every(x => x.date >= M.ks[0] + '-10'));
  assert.deepEqual(agenda(model(blank()), 0, '2000-01-01').days, []);
  const L = model({ ...s, checks: [{ ...M.now, amount: 0 }] }), red = L.months[0].days.filter(d => d.v < 0), seen = agenda(L, 0, '2000-01-01').days.map(x => x.d);
  assert.ok(red.length && seen.includes(red[0].d) && seen.includes(red.reduce((a, b) => b.v < a.v ? b : a).d));
});
test('gom nhiều khoản thành một khoản nhiều ngày lãi: mọi con số giữ nguyên', () => {
  const L = (principal, first, fixed) => ({ dir: 'lend', cat: 'B', principal, start: '2026-11-01', first, open: true, mode: 'bullet', basis: 'fixed', fixed });
  const parts = [L(60e6, '2027-02-01', 3e6), L(40e6, '2026-12-15', 2e6), L(10e6, '2026-12-31', 5e5)];
  const a = model(book({ loans: parts })), b = model(book({ loans: [{ ...L(110e6), basis: 'dates', dues: parts.map(p => ({ first: p.first, amount: p.fixed })) }] }));
  a.months.forEach((x, i) => { const y = b.months[i]; for (const k of ['gain', 'end', 'lent', 'gap', 'keep', 'spare', 'profit']) assert.equal(y[k], x[k], k); assert.deepEqual(y.days.map(d => d.v), x.days.map(d => d.v)); });
  assert.equal(clean({ incomes: [], loans: [{ ...L(1, '2027-01-01'), basis: 'dates', dues: [{ first: 'x', amount: 1 }] }] }).loans[0].basis, 'none');
  const shut = fixLoan({ ...L(1, '2027-01-01'), open: false, basis: 'dates', dues: [{ first: '2027-01-01', amount: 5 }] }); assert.equal(shut.basis, 'none'); assert.equal(shut.dues, undefined);
});
test('ô vuông phủ kín, đúng tỉ lệ', () => { const t = tiles([{ a: 5 }, { a: 3 }, { a: 1 }, { a: 1 }]); assert.ok(Math.abs(sum(t, x => x.w * x.h) - 10000) < 1e-6); assert.ok(Math.abs(t[0].w * t[0].h - 5000) < 1e-6); });

test('sổ trống vẫn chạy', () => { const M = model(blank()); assert.equal(M.months.length, SPAN); assert.ok(flow(M.months[0]).every(x => Math.abs(x.v) === M.months[0].safe || x.v === 0)); });
test('dữ liệu lạ bị chặn hoặc làm sạch', () => {
  for (const x of [null, 1, {}, { loans: [] }]) assert.throws(() => clean(x));
  const s = clean({ loans: [{ dir: 'x', principal: -5, start: 'hỏng', end: '2020-13-99', mode: '<b>' }], incomes: [{ amount: 'abc', day: 99 }] });
  assert.equal(s.loans[0].principal, 0); assert.equal(s.loans[0].mode, 'equal'); assert.equal(s.incomes[0].day, 31); model(s);
});
test('làm sạch hai lần không đổi', () => { const a = sample(); assert.deepEqual(clean(JSON.parse(JSON.stringify(a))), a); });
test('nhận file bản cũ', () => {
  const s = clean({ format: 'flowsup', data: { checks: [{ date: '2027-01-02', amount: 1 }], living: { items: [] }, loans: [], incomes: [{ label: 'Lương', cat: 'Lương', amount: 1, day: 9 }, { label: 'Hợp tác kinh doanh', cat: 'B', amount: 1, day: 1 }] } });
  assert.deepEqual(s.incomes.map(x => [x.label, x.kind]), [['Lương', 'pay'], ['B', 'gain']]);
});

test('rút hết phần dư cuối tháng thì chỗ thấp nhất về sau chạm đúng ngưỡng an toàn', () => {
  const s = sample(), M = model(s); M.months.forEach(x => assert.ok(Math.abs(x.keep + x.spare - x.end) < 1));
  const x = M.months[0], after = model({ ...s, checks: [{ ...M.now, amount: M.now.amount - x.spare }] });
  assert.ok(Math.abs(Math.min(...after.months.slice(1).map(m => m.lateLow.end)) - s.safe) < 1);
  M.months.slice(1).forEach((y, i) => assert.ok(Math.abs(M.months[i].gap - y.gap - y.left - y.principal) < 2, 'gap tháng ' + i));
});

test('gộp khoản cùng nơi, cùng ngày: tổng từng tháng không đổi', () => {
  const M = model(sample()), g = bundle(M.borrow), one = g.filter(x => x.key);
  assert.equal(one.length, 1); assert.equal(one[0].all.length, 2); assert.equal(g.length, M.borrow.length - 1);
  M.months.forEach((x, i) => { assert.equal(sum(g, y => y.P[i]), x.owe); assert.equal(sum(g, y => y.I[i] + y.G[i]), x.debt); });
  assert.equal(bundle(M.lend).length, M.lend.length);
});

test('các con số khớp nhau qua từng tháng', () => {
  const s = sample(); s.loans.push(...[['lend', 20e6], ['borrow', 9e6]].map(([dir, principal]) => fixLoan({ dir, cat: 'Mới', principal, start: shift(s.checks.at(-1).date.slice(0, 7), 2) + '-10', first: shift(s.checks.at(-1).date.slice(0, 7), 3) + '-10', end: shift(s.checks.at(-1).date.slice(0, 7), 5) + '-10', mode: 'equal', basis: 'fixed', fixed: 1e5, disburse: true })));
  const M = model(s), near = (a, b, t) => assert.ok(Math.abs(a - b) < 2, t + ': ' + a + ' khác ' + b);
  M.months.forEach((x, i) => {
    near(x.gap, x.owe - x.lent - x.end, 'gap'); near(x.days.at(-1).v, x.end, 'cuối tháng');
    near(sum(M.lend, l => l.P[i]), x.lent, 'cho vay'); near(sum(M.borrow, l => l.P[i]), x.owe, 'nợ');
    if (i) near(M.months[i - 1].gap - x.gap, x.profit, 'gap giảm = lãi ròng, kể cả tháng vay mới');
  });
});
