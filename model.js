/* Từ cuốn sổ ra các con số để vẽ. Không đụng giao diện. */
import { sum, dim, shift, schedule, loanAt, activeIn, month } from './core.js';
import { isOnce } from './data.js';

export const SPAN = 7;
const short = v => String(Math.round(v / 1e5) / 10).replace('.', ',') + ' tr';
export const loanName = l => l.dir === 'lend' ? `${l.cat} ${short(l.principal)}` : [l.cat, l.label, l.note].filter(Boolean).join(', ');
export const spendIn = (s, k) => s.living.items.filter(x => activeIn(x, k));

export function model(s) {
  const now = s.checks[s.checks.length - 1], k0 = now.date.slice(0, 7), ks = Array.from({ length: SPAN }, (_, i) => shift(k0, i));
  const loans = s.loans.map(l => {
    const sc = schedule(l), of = (k, f) => sum(sc.rows.filter(r => r.date.slice(0, 7) === k), f);
    const at = ks.map(k => loanAt(l, k, sc)), I = ks.map(k => of(k, r => r.interest));
    return { l, name: loanName(l), I, G: ks.map(k => of(k, r => r.principal)), P: at.map(a => a.state === 'future' ? 0 : a.balance), rate: l.principal ? Math.max(...I) / l.principal * 100 : 0 };
  });
  const lend = loans.filter(x => x.l.dir === 'lend'), borrow = loans.filter(x => x.l.dir === 'borrow');
  let cash = now.amount, wait = { end: now.amount, over: [] };   // wait: cùng dòng tiền nhưng tiền thu nào cũng về trễ
  const from_ = new Map(s.loans.map(l => [l.id, l])), rowsOf = d => d.rows.map(e => { const l = from_.get(e.id); return { n: !l ? e.label : e.cat === 'loanIn' ? 'Nhận vay ' + l.cat : e.cat === 'lendOut' ? `Cho ${l.cat} vay` : l.dir === 'lend' ? l.cat : [l.cat, l.label && l.label[0].toLowerCase() + l.label.slice(1)].filter(Boolean).join(' '), a: e.value }; });
  const months = ks.map((k, i) => {
    const inc = s.incomes.filter(x => activeIn(x, k)), gains = inc.filter(x => x.kind === 'gain'), pay = sum(inc.filter(x => x.kind !== 'gain'), x => x.amount);
    const gain = sum(lend, x => x.I[i]) + sum(gains, x => x.amount), interest = sum(borrow, x => x.I[i]), principal = sum(borrow, x => x.G[i]);
    const items = spendIn(s, k), once = sum(items.filter(isOnce), x => x.amount), fix = sum(items, x => x.amount) - once, net = gain - interest - principal;
    const list = xs => xs.filter(x => x.a > 0).sort((a, b) => b.a - a.a), own = xs => list(xs.map(x => ({ n: x.label, a: x.amount })));
    const place = f => { const by = new Map(); for (const x of borrow) by.set(x.l.cat, (by.get(x.l.cat) || 0) + x[f][i]); return list([...by].map(([n, a]) => ({ n, a }))); };   // gộp nợ theo nơi vay
    const parts = { gain: list([...lend.map(x => ({ n: x.name, a: x.I[i] })), ...gains.map(x => ({ n: x.label, a: x.amount }))]), pay: own(inc.filter(x => x.kind !== 'gain')), interest: place('I'), fix: own(items.filter(x => !isOnce(x))), once: own(items.filter(isOnce)), principal: place('G') };
    const from = i ? 1 : +now.date.slice(8), plan = month(s, k, cash, from), late = month({ ...s, lag: s.delay }, k, wait.end, from, wait.over), owe = sum(borrow, x => x.P[i]), lent = sum(lend, x => x.P[i]);
    cash = plan.end; wait = late;
    const by = c => d => sum(d.rows.filter(c), e => e.value);
    return { k, parts, gains, gain, pay, interest, principal, debt: interest + principal, net, bite: Math.max(0, -net), fix, once, left: net + pay - fix - once, profit: gain + pay - interest - fix - once, owe, lent, have: lent + plan.end, gap: owe - lent - plan.end,   // gap âm = trả hết nợ vẫn còn dư
      days: plan.days.map(d => ({ d: d.day, v: d.end, a: by(e => e.value > 0)(d), b: -by(e => e.value < 0)(d), rows: rowsOf(d) })), lateDays: late.days.map(d => d.end), high: Math.max(...(i ? [] : [now.amount]), ...plan.days.map(d => d.end)), low: plan.low, lateLow: late.low, end: plan.end, dim: dim(k) };
  });
  /* Cuối mỗi tháng cần giữ bao nhiêu: đủ để mọi tháng sau, kể cả khi tiền về trễ, không tụt dưới mức an toàn; không bao giờ ít hơn chính mức đó. Nhìn thêm một tháng ngoài khung. */
  let low = month({ ...s, lag: s.delay }, shift(k0, SPAN), wait.end, 1, wait.over).low.end;
  for (let i = SPAN - 1; i >= 0; i--) {
    const x = months[i]; x.spare = Math.min(low, x.end) - s.safe; x.keep = x.end - x.spare; x.cut = i ? months[i - 1].gap - x.gap : x.left + x.principal;   // spare âm = thiếu; cut dương = gap hẹp lại
    low = Math.min(low, x.lateLow.end);
  }
  return { now, ks, lend, borrow, months };
}

/* Gộp các khoản nợ cùng nơi, cùng loại, cùng ngày trả thành một cục để đọc cho gọn; dữ liệu từng khoản giữ nguyên. */
export function bundle(xs) {
  const by = new Map();
  for (const x of xs) { const k = JSON.stringify([x.l.dir === 'lend' || x.l.dues ? x.l.id : x.l.cat, x.l.label, +x.l.first.slice(8)]); by.set(k, [...(by.get(k) || []), x]); }
  const add = (all, f) => all[0][f].map((_, i) => sum(all, x => x[f][i]));
  return [...by].map(([key, all]) => all.length < 2 ? all[0] : { key, all, l: all[0].l, name: [all[0].l.cat, all[0].l.label].filter(Boolean).join(', '), I: add(all, 'I'), G: add(all, 'G'), P: add(all, 'P') });
}

/* Từ thu nhập tới còn lại: mỗi bước cộng hoặc trừ, nối tiếp chỗ bước trước dừng. Lãi ròng là lãi lỗ, Còn lại là tiền mặt sau khi trả gốc. */
export function steps(c) {
  const out = []; let at = 0;
  const go = (n, sign, parts) => { const to = at + sign * sum(parts, x => x.a); out.push({ n, from: at, to, v: to - at, parts }); at = to; };
  const stop = (n, parts) => out.push({ n, from: 0, to: at, v: at, parts, total: true });
  go('Lãi thu', 1, c.parts.gain); go('Lương', 1, c.parts.pay); go('Lãi vay', -1, c.parts.interest); go('Cố định', -1, c.parts.fix); go('Bất ngờ', -1, c.parts.once);
  const net = at;
  stop('Lãi ròng', [{ n: 'Lãi thu và lương', a: c.gain + c.pay }, { n: 'Lãi vay', a: -c.interest }, { n: 'Chi phí', a: -c.fix - c.once }]);
  go('Trả gốc', -1, c.parts.principal);
  stop('Còn lại', [{ n: 'Lãi ròng', a: net }, { n: 'Trả gốc', a: -c.principal }]);
  return out;
}

/* Lịch dòng tiền: mọi ngày có tiền vào hoặc ra hẹn trước trong tháng i, và còn bao nhiêu sau ngày đó.
   Tháng đang chạy thì nhìn từ hôm nay sang 31 ngày tới. */
export function agenda(M, i, now) {
  const all = M.months.flatMap((x, m) => x.days.map(d => ({ ...d, m, date: x.k + '-' + String(d.d).padStart(2, '0') })));
  const win = now.slice(0, 7) === M.ks[i] ? all.filter(x => x.date >= now).slice(0, 32) : all.filter(x => x.m === i);
  const group = xs => { const by = new Map(); for (const x of xs) by.set(x.n, (by.get(x.n) || 0) + Math.abs(x.a)); return [...by].map(([n, a]) => ({ n, a })).sort((x, y) => y.a - x.a); };
  return win.filter(x => x.rows.length).map(x => ({ d: x.d, m: x.m, date: x.date, v: x.v, net: x.a - x.b, out: group(x.rows.filter(y => y.a < 0)), into: group(x.rows.filter(y => y.a > 0)) }));
}

/* Chia ô theo độ lớn, trả về % vị trí. */
export function tiles(xs) {
  const out = [], cut = (a, x, y, w, h) => {
    if (a.length < 2) { if (a.length) out.push({ ...a[0], x, y, w, h }); return; }
    const all = sum(a, z => z.a); let n = 1, acc = a[0].a;
    while (n < a.length - 1 && acc + a[n].a / 2 < all / 2) acc += a[n++].a;
    const f = acc / all;
    if (w * 1.5 >= h) { cut(a.slice(0, n), x, y, w * f, h); cut(a.slice(n), x + w * f, y, w * (1 - f), h); }
    else { cut(a.slice(0, n), x, y, w, h * f); cut(a.slice(n), x, y + h * f, w, h * (1 - f)); }
  };
  cut(xs.filter(z => z.a > 0).sort((a, b) => b.a - a.a), 0, 0, 100, 100);
  return out;
}
