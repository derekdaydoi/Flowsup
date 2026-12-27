/* Cuốn sổ: dạng dữ liệu, làm sạch khi nạp, và dữ liệu mẫu.
   checks   [{ date, amount }]                         số dư đầu ngày; lần mới nhất là hiện tại
   incomes  [{ id, label, amount, day, from, until, kind }]   kind: xem INCOME
   living   { items: [{ id, label, amount, day, from, until }] }   không có day = trải đều cả tháng
   loans    [{ id, dir, cat, label, note, principal, start, first, end, open, mode, basis, timing, rate, unit, fixed, disburse, dues }]
            dues [{ first, amount }] chỉ có khi basis = dates: mỗi dòng là một lần trả lãi, lặp lại hằng tháng từ ngày first
   safe     ngưỡng an toàn của số dư;  delay  số ngày tiền có thể về trễ */
import { mOK, dOK, today, shift, dateAt } from './core.js';

export const uid = () => crypto.randomUUID();
const int = (v, max = 1e13) => Math.max(0, Math.min(max, Math.round(+v) || 0));
const text = v => String(v ?? '').trim().slice(0, 80);
const pick = (v, list) => list.includes(v) ? v : list[0];
const arr = v => Array.isArray(v) ? v : [];

export const isOnce = x => !!x.from && x.from === x.until;

const mark = v => typeof v === 'string' && /^[\w-]{1,80}$/.test(v) ? v : uid();   // id nằm trong thuộc tính HTML nên chỉ nhận chữ, số, gạch
const apart = xs => { const seen = new Set(); return xs.map(x => { const y = seen.has(x.id) ? { ...x, id: uid() } : x; seen.add(y.id); return y; }); };

function item(x) {
  const r = { id: mark(x.id), label: text(x.label) || 'Chưa đặt tên', amount: int(x.amount), from: mOK(x.from) ? x.from : null, until: mOK(x.until) ? x.until : null };
  const day = int(x.day, 31);
  if (day) r.day = day;
  return r;
}
function loan(x) {
  const start = dOK(x.start) ? x.start : today(), open = !!x.open, many = open && x.basis === 'dates';
  const dues = many ? arr(x.dues).filter(d => dOK(d?.first) && d.first >= start && int(d.amount)).slice(0, 31).map(d => ({ first: d.first, amount: int(d.amount) })).sort((a, b) => a.first.slice(8) - b.first.slice(8)) : [];
  const first = dues.length ? dues.map(d => d.first).sort()[0] : dOK(x.first) && x.first >= start ? x.first : start;
  return { id: mark(x.id), dir: pick(x.dir, ['borrow', 'lend']), cat: text(x.cat) || 'Chưa đặt tên', label: text(x.label), note: text(x.note),
    principal: int(x.principal), start, first, end: !open && dOK(x.end) && x.end >= first ? x.end : first, open,
    mode: pick(x.mode, ['equal', 'bullet', 'annuity']), basis: dues.length ? 'dates' : pick(x.basis, ['none', 'flat', 'reducing', 'fixed', 'total']), timing: pick(x.timing, ['periodic', 'upfront', 'end']),
    rate: Math.max(0, Math.min(1000, +x.rate || 0)), unit: pick(x.unit, ['month', 'year']), fixed: int(x.fixed), disburse: !!x.disburse, ...(dues.length ? { dues } : {}) };
}
export const fixLoan = loan, fixItem = item;

export const blank = () => ({ checks: [{ date: today(), amount: 0 }], incomes: [], living: { items: [] }, loans: [], safe: 10000000, delay: 2 });

/* Nhận cả file xuất từ bản cũ ({ format, data }) lẫn bản này. */
export const INCOME = { pay: 'Lương', gain: 'Tiền lãi', other: 'Thu nhập khác' };
export function clean(raw) {
  const s = raw?.data ?? raw;
  if (!s || typeof s !== 'object' || !Array.isArray(s.loans) || !Array.isArray(s.incomes)) throw new Error('File này không phải dữ liệu Flowsup.');
  const byMonth = new Map();
  for (const c of arr(s.checks).filter(c => dOK(c?.date) && Number.isFinite(+c.amount)).sort((a, b) => a.date < b.date ? -1 : 1)) byMonth.set(c.date.slice(0, 7), { date: c.date, amount: Math.round(+c.amount) });
  return { checks: byMonth.size ? [...byMonth.values()] : blank().checks,
    incomes: apart(s.incomes.map(x => ({ ...item(x), day: int(x.day, 31) || 1, kind: x.kind ? pick(x.kind, Object.keys(INCOME)) : ['Hợp tác kinh doanh', 'Cho vay'].includes(x.label) ? 'gain' : 'pay', ...(x.kind || !x.cat || x.cat === x.label ? {} : { label: text(x.cat) }) }))),
    living: { items: apart(arr(s.living?.items).map(item)) }, loans: apart(s.loans.map(loan)),
    safe: s.safe === undefined ? 10000000 : int(s.safe), delay: int(s.delay ?? 2, 28) };
}

/* Dữ liệu mẫu: tên và số đều bịa, ngày tính theo tháng hiện tại. */
export function sample() {
  const k = today().slice(0, 7), on = (n, d) => dateAt(shift(k, n), d), once = n => ({ from: shift(k, n), until: shift(k, n) });
  const lend = (cat, m, d, fixed, n = 0) => ({ dir: 'lend', cat, label: 'Cho vay', principal: m * 1e6, start: on(-3, d), first: on(n, d), open: true, mode: 'bullet', basis: 'fixed', fixed });
  const owe = (cat, label, m, x) => ({ dir: 'borrow', cat, label, principal: m * 1e6, start: on(-3, 5), first: on(-2, 5), mode: 'equal', basis: 'none', ...x });
  return clean({ checks: [{ date: on(0, 1), amount: 24e6 }], safe: 1e7, delay: 2,
    incomes: [{ label: 'Lương', amount: 18e6, day: 9, kind: 'pay' }],
    living: { items: [{ label: 'Ăn uống', amount: 4500000 }, { label: 'Tiền nhà', amount: 2500000, day: 3 }, { label: 'Xăng xe', amount: 600000 }, { label: 'Điện nước', amount: 700000, day: 12 },
      { label: 'Sửa xe', amount: 3200000, day: 18, ...once(0) }, { label: 'Khám răng', amount: 1500000, day: 22, ...once(1) }] },
    loans: [lend('An', 100, 15, 5500000), { ...lend('Bình', 110, 20, 0), basis: 'dates', dues: [{ first: on(1, 20), amount: 3200000 }, { first: on(0, 25), amount: 2400000 }] }, lend('Chi', 20, 10, 800000),
      owe('NH A', 'Trả góp', 48, { end: on(21, 5), basis: 'fixed', fixed: 400000 }), owe('NH B', 'Vay tiêu dùng', 60, { end: on(33, 5), first: on(-2, 14), basis: 'reducing', rate: 18, unit: 'year' }),
      owe('NH C', 'Thấu chi', 90, { open: true, first: on(-2, 28), basis: 'reducing', rate: 19, unit: 'year' }), owe('Thẻ D', 'Trả góp', 24, { end: on(3, 25), first: on(-2, 25) }), owe('Thẻ D', 'Trả góp', 6, { note: 'đợt 2', start: on(-1, 25), first: on(0, 25), end: on(7, 25) }), owe('Người thân', 'Vay cá nhân', 100, { open: true, first: on(0, 1), basis: 'fixed', fixed: 700000 })] });
}
