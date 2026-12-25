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
  let cash = now.amount;
  const months = ks.map((k, i) => {
    const inc = s.incomes.filter(x => activeIn(x, k)), gains = inc.filter(x => x.kind === 'gain'), pay = sum(inc.filter(x => x.kind !== 'gain'), x => x.amount);
    const gain = sum(lend, x => x.I[i]) + sum(gains, x => x.amount), interest = sum(borrow, x => x.I[i]), principal = sum(borrow, x => x.G[i]);
    const items = spendIn(s, k), once = sum(items.filter(isOnce), x => x.amount), fix = sum(items, x => x.amount) - once, net = gain - interest - principal;
    const from = i ? 1 : +now.date.slice(8), plan = month(s, k, cash, from), late = month({ ...s, lag: s.delay }, k, cash, from), owe = sum(borrow, x => x.P[i]), lent = sum(lend, x => x.P[i]);
    cash = plan.end;
    const by = c => d => sum(d.rows.filter(c), e => e.value);
    return { k, gains, gain, pay, interest, principal, debt: interest + principal, net, bite: Math.max(0, -net), fix, once, left: net + pay - fix - once, owe, lent, have: lent + plan.end, gap: owe - lent - plan.end,   // gap âm = trả hết nợ vẫn còn dư
     
      days: plan.days.map(d => ({ d: d.day, v: d.end, a: by(e => e.value > 0)(d), b: -by(e => e.value < 0)(d) })), low: plan.low, lateLow: late.low, end: plan.end, dim: dim(k) };
  });
  /* Cuối mỗi tháng cần giữ bao nhiêu: đủ để mọi tháng sau, kể cả khi tiền về trễ, không tụt dưới ngưỡng an toàn. Nhìn thêm một tháng ngoài khung. */
  let low = month({ ...s, lag: s.delay }, shift(k0, SPAN), cash, 1).low.end;
  for (let i = SPAN - 1; i >= 0; i--) {
    const x = months[i]; x.spare = low - s.safe; x.keep = x.end - x.spare; x.cut = i ? months[i - 1].gap - x.gap : x.left + x.principal;   // spare âm = thiếu; cut dương = gap hẹp lại
    low = Math.min(low, x.lateLow.end);
  }
  return { now, ks, lend, borrow, months };
}

/* Gộp các khoản nợ cùng nơi, cùng loại, cùng ngày trả thành một cục để đọc cho gọn; dữ liệu từng khoản giữ nguyên. */
export function bundle(xs) {
  const by = new Map();
  for (const x of xs) { const k = JSON.stringify([x.l.dir === 'lend' ? x.l.id : x.l.cat, x.l.label, +x.l.first.slice(8)]); by.set(k, [...(by.get(k) || []), x]); }
  const add = (all, f) => all[0][f].map((_, i) => sum(all, x => x[f][i]));
  return [...by].map(([key, all]) => all.length < 2 ? all[0] : { key, all, l: all[0].l, name: [all[0].l.cat, all[0].l.label].filter(Boolean).join(', '), I: add(all, 'I'), G: add(all, 'G'), P: add(all, 'P') });
}

/* Dòng tiền một tháng: từng khoản cho vay → lãi thu; lãi thu trả nợ trước, thiếu mới lấy lương.
   Trả về nút và dải, toạ độ x 0–100, y 0–H. */
export function flow(M, i, H, colors) {
  const c = M.months[i], owner = new Map();
  for (const x of M.borrow) owner.set(x.l.cat, (owner.get(x.l.cat) || 0) + x.I[i] + x.G[i]);
  const due = [...owner].map(([n, a]) => ({ n, a })).filter(x => x.a > 0).sort((a, b) => b.a - a.a), keep = due.length > 6 ? 5 : 6, rest = due.slice(keep);
  const gains = [...M.lend.map(x => ({ id: x.l.id, n: x.name, a: x.I[i], c: colors.rate(x.rate) })), ...c.gains.map(x => ({ id: x.id, n: x.label, a: x.amount, c: colors.rate(0) }))].filter(x => x.a > 0).sort((a, b) => b.a - a.a);
  const src = [...gains, { id: 'pay', n: 'Lương', a: c.pay, c: colors.pay, k: 'i' }, { id: 'short', n: 'Thiếu', a: Math.max(0, -c.left), c: colors.debt, k: 'x' }].filter(x => x.a > 0);
  const dst = [...due.slice(0, keep).map(x => ({ id: 'd:' + x.n, n: x.n, a: x.a, c: colors.debt, k: 'r' })), { id: 'rest', n: 'Nợ khác', a: sum(rest, x => x.a), c: colors.debt, k: 'r', more: rest },
    { id: 'fix', n: 'Cố định', a: c.fix, c: colors.fix, k: 'v' }, { id: 'once', n: 'Bất ngờ', a: c.once, c: colors.once, k: 'a' }, { id: 'left', n: 'Để tiêu', a: Math.max(0, c.left), c: colors.left, k: 'g' }].filter(x => x.a > 0);
  const total = sum(src, x => x.a), ROW = 20, GAP = 6, need = (xs, k) => sum(xs, x => Math.max(ROW, x.a * k) + GAP), room = k => c.gain * k + 24 + GAP;   // chỗ cho cột Lãi thu và nhãn của nó, để dải lương nằm hẳn phía dưới
  H = Math.max(H, src.length * (ROW + GAP) + 80, dst.length * (ROW + GAP) + 80);
  let k = H / Math.max(1, total);
  for (let t = 0; t < 300 && Math.max(need(src, k), need(dst, k), room(k) + need(src.slice(gains.length), k)) > H; t++) k *= 0.97;
  const place = xs => { let y = 0; for (const x of xs) { if (x.k === 'i' || x.k === 'x') y = Math.max(y, c.gain > 0 ? room(k) : 0); const s = Math.max(ROW, x.a * k); x.h = x.a * k; x.y = x.at = y + (s - x.h) / 2; x.mid = y + s / 2; y += s + GAP; } };
  place(src); place(dst);
  const last = gains[gains.length - 1], hub = { id: 'hub', n: 'Lãi thu', a: c.gain, c: colors.gain, k: 'b', h: c.gain * k };
  hub.y = hub.at = last ? Math.max(24, (last.y + last.h - hub.h) / 2) : 0;
  const band = (x0, y0, x1, y1, h) => { const q = (x0 + x1) / 2; return `M${x0} ${y0} C${q} ${y0} ${q} ${y1} ${x1} ${y1} L${x1} ${y1 + h} C${q} ${y1 + h} ${q} ${y0 + h} ${x0} ${y0 + h} Z`; };
  const pass = (y0, y1, h) => `M1.4 ${y0} L42.7 ${y0} C70.65 ${y0} 70.65 ${y1} 98.6 ${y1} L98.6 ${y1 + h} C70.65 ${y1 + h} 70.65 ${y0 + h} 42.7 ${y0 + h} L1.4 ${y0 + h} Z`;   // đi thẳng qua cột Lãi thu rồi mới rẽ: các dải không cắt nhau
  const links = []; let y = hub.y;
  for (const x of gains) { links.push({ s: x, t: hub, a: x.a, fill: x.c, o: 0.5, d: band(1.4, x.y, 41.3, y, x.h) }); y += x.h; }
  const from = [...(c.gain > 0 ? [hub] : []), ...src.filter(x => x.k)].map(x => ({ x, r: x.a })), to = dst.map(x => ({ x, r: x.a }));
  for (let a = 0, b = 0; a < from.length && b < to.length;) {
    const s = from[a], t = to[b], q = Math.min(s.r, t.r), h = q * k;
    links.push({ s: s.x, t: t.x, a: q, fill: `url(#g${s.x.k}${t.x.k})`, o: 0.42, d: c.gain > 0 && s.x !== hub ? pass(s.x.at, t.x.at, h) : band(s.x === hub ? 42.7 : 1.4, s.x.at, 98.6, t.x.at, h) });
    s.x.at += h; t.x.at += h; s.r -= q; t.r -= q;
    if (s.r < 1) a++; if (t.r < 1) b++;
  }
  return { H, src, dst, hub: c.gain > 0 ? hub : null, links, total };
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
