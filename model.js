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
    return { l, rows: sc.rows, name: loanName(l), I, G: ks.map(k => of(k, r => r.principal)), P: at.map(a => a.state === 'future' ? 0 : a.balance), rate: l.principal ? Math.max(...I) / l.principal * 100 : 0 };
  });
  const lend = loans.filter(x => x.l.dir === 'lend'), borrow = loans.filter(x => x.l.dir === 'borrow');
  let cash = now.amount, wait = { end: now.amount, over: [] };   // wait: cùng dòng tiền nhưng tiền thu nào cũng về trễ
  const wage = new Set(s.incomes.filter(x => x.kind === 'pay').map(x => x.id)), from_ = new Map(s.loans.map(l => [l.id, l])), rowsOf = d => d.rows.map(e => { const l = from_.get(e.id); return { n: !l ? e.label : e.cat === 'loanIn' ? 'Nhận vay ' + l.cat : e.cat === 'lendOut' ? `Cho ${l.cat} vay` : l.dir === 'lend' ? l.cat : [l.cat, l.label && l.label[0].toLowerCase() + l.label.slice(1)].filter(Boolean).join(' '), a: e.value, k: e.cat === 'principal' || e.cat === 'interest' ? 'debt' : wage.has(e.id) ? 'pay' : '' }; });
  const months = ks.map((k, i) => {
    const from = i ? 1 : +now.date.slice(8), n = dim(k);
    /* Thu chi của tháng kể từ ngày `since`; khoản rải đều thì tính theo số ngày còn lại. */
    const count = since => {
      const due = x => !x.day || Math.min(x.day, n) >= since, part = (x, f) => sum(x.rows.filter(r => r.date.slice(0, 7) === k && +r.date.slice(8) >= since), f), I = r => r.interest, G = r => r.principal;
      const inc = s.incomes.filter(x => activeIn(x, k) && due(x)), of = kind => inc.filter(x => x.kind === kind), gains = of('gain'), pay = sum(of('pay'), x => x.amount), other = sum(of('other'), x => x.amount);
      const gain = sum(lend, x => part(x, I)) + sum(gains, x => x.amount), interest = sum(borrow, x => part(x, I)), principal = sum(borrow, x => part(x, G));
      const items = spendIn(s, k).filter(due).map(x => x.day || since < 2 ? x : { ...x, amount: Math.round(x.amount * (n - since + 1) / n) }), once = sum(items.filter(isOnce), x => x.amount), fix = sum(items, x => x.amount) - once, net = gain - interest - principal;
      const list = xs => xs.filter(x => x.a > 0).sort((a, b) => b.a - a.a), own = xs => list(xs.map(x => ({ n: x.label, a: x.amount })));
      const place = f => { const by = new Map(); for (const x of borrow) by.set(x.l.cat, (by.get(x.l.cat) || 0) + part(x, f)); return list([...by].map(([n, a]) => ({ n, a }))); };   // gộp nợ theo nơi vay
      const parts = { back: list(lend.map(x => ({ n: x.name, a: part(x, G) }))), gain: list([...lend.map(x => ({ n: x.name, a: part(x, I) })), ...gains.map(x => ({ n: x.label, a: x.amount }))]), pay: own(of('pay')), other: own(of('other')), interest: place(I), fix: own(items.filter(x => !isOnce(x))), once: own(items.filter(isOnce)), principal: place(G) };
      return { parts, gains, gain, pay, other, interest, principal, debt: interest + principal, bite: Math.max(0, -net), fix, once, left: net + pay + other - fix - once, profit: gain + pay + other - interest - fix - once };
    };
    const all = count(1), run = from > 1 ? count(from) : all;   // all: trọn tháng;  run: phần còn chạy kể từ ngày chốt, khớp với số dư
    const plan = month(s, k, cash, from), late = month({ ...s, lag: s.delay }, k, wait.end, from, wait.over), owe = sum(borrow, x => x.P[i]), lent = sum(lend, x => x.P[i]);
    const open = cash, moved = cat => plan.days.flatMap(d => d.rows).filter(e => e.cat === cat).map(e => ({ n: from_.get(e.id).cat, a: Math.abs(e.value) }));
    Object.assign(run.parts, { loanIn: moved('loanIn'), lendOut: moved('lendOut') });
    cash = plan.end; wait = late;
    const by = c => d => sum(d.rows.filter(c), e => e.value);
    return { k, ...all, run, since: from, open, safe: s.safe, owe, lent, have: lent + plan.end, gap: owe - lent - plan.end,   // gap âm = trả hết nợ vẫn còn dư
      days: plan.days.map(d => ({ d: d.day, v: d.end, a: by(e => e.value > 0)(d), b: -by(e => e.value < 0)(d), rows: rowsOf(d) })), lateDays: late.days.map(d => d.end), high: Math.max(...(i ? [] : [now.amount]), ...plan.days.map(d => d.end)), low: plan.low, lateLow: late.low, end: plan.end, dim: n };
  });
  /* Cuối mỗi tháng cần giữ bao nhiêu: đủ để mọi tháng sau, kể cả khi tiền về trễ, không tụt dưới mức an toàn; không bao giờ ít hơn chính mức đó. Nhìn thêm một tháng ngoài khung. */
  let low = month({ ...s, lag: s.delay }, shift(k0, SPAN), wait.end, 1, wait.over).low.end;
  for (let i = SPAN - 1; i >= 0; i--) {
    const x = months[i]; x.spare = Math.min(low, x.end) - s.safe; x.keep = x.end - x.spare;   // spare âm = thiếu
    low = Math.min(low, ...x.lateDays);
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

/* Từ số dư đầu tới số cắt ra trả nợ được: đầu + vào − ra = cuối; cuối − cần giữ = cắt được. Tháng chốt chỉ kể từ ngày chốt.
   Dòng sum là dòng chính, các dòng con bằng 0 thì bỏ. Mỗi dòng bằng tổng các phần của nó. */
export function flow(c) {
  const p = c.run.parts, lack = c.spare < 0, side = (key, n, subs) => { const rows = subs.map(([key, n]) => ({ key, n, v: sum(p[key], x => x.a), parts: p[key] })).filter(x => x.v); return [{ key, n, v: sum(rows, x => x.v), parts: rows.map(x => ({ key: x.key, n: x.n, a: x.v })), sum: true }, ...rows]; };
  const into = side('in', 'Tiền vào', [['gain', 'Lãi thu'], ['pay', 'Lương'], ['other', 'Thu khác'], ['back', 'Gốc thu về'], ['loanIn', 'Vay mới']]), out = side('out', 'Tiền ra', [['interest', 'Lãi vay'], ['principal', 'Trả gốc'], ['fix', 'Cố định'], ['once', 'Bất ngờ'], ['lendOut', 'Cho vay']]);
  return [{ key: 'open', n: 'Số dư đầu', v: c.open, parts: [{ n: 'Số dư đầu', a: c.open }], sum: true }, ...into, ...out,
    { key: 'end', n: 'Số dư cuối', v: c.end, parts: [{ key: 'open', n: 'Số dư đầu', a: c.open }, { n: 'Tiền vào', a: into[0].v }, { n: 'Tiền ra', a: -out[0].v }], sum: true },
    { key: 'keep', n: 'Cần giữ', v: c.keep, parts: [{ n: 'Mức an toàn', a: c.safe }, { n: 'Để trả nợ và chi trước khi tiền về', a: c.keep - c.safe }].filter(x => x.a) },
    { key: lack ? 'lack' : 'cut', n: lack ? 'Còn thiếu' : 'Cắt được', v: Math.abs(c.spare), parts: lack ? [{ key: 'keep', n: 'Cần giữ', a: c.keep }, { key: 'open', n: 'Số dư cuối', a: -c.end }] : [{ key: 'open', n: 'Số dư cuối', a: c.end }, { key: 'keep', n: 'Cần giữ', a: -c.keep }], sum: true }];
}

/* Lịch dòng tiền của tháng i; tháng đang chạy thì nhìn từ hôm nay sang 31 ngày tới.
   days   những ngày quan trọng: 6 ngày tiền vào ra nhiều nhất, thêm ngày đầu tiên bị âm và ngày âm sâu nhất nếu có; v là tiền còn lại cuối ngày
   owe    nợ phải trả từ ngày đầu tới trước kỳ lương gần nhất (pay), không có lương thì hết khung */
export function agenda(M, i, now) {
  const all = M.months.flatMap((x, m) => x.days.map(d => ({ ...d, m, date: x.k + '-' + String(d.d).padStart(2, '0') })));
  const win = now.slice(0, 7) === M.ks[i] ? all.filter(x => x.date >= now).slice(0, 32) : all.filter(x => x.m === i);
  if (!win.length) return { days: [], owe: 0 };
  const group = xs => { const by = new Map(); for (const x of xs) by.set(x.n, (by.get(x.n) || 0) + Math.abs(x.a)); return [...by].map(([n, a]) => ({ n, a })).sort((x, y) => y.a - x.a); };
  const p = win.findIndex((x, j) => j && x.rows.some(y => y.k === 'pay')), before = p < 0 ? win : win.slice(0, p);
  const size = x => sum(x.rows, y => Math.abs(y.a)), key = new Set(win.filter(x => x.rows.length).sort((x, y) => size(y) - size(x)).slice(0, 6)), red = win.filter(x => x.v < 0);
  if (red.length) key.add(red[0]).add(red.reduce((x, y) => y.v < x.v ? y : x));
  return { pay: win[p], owe: -sum(before, x => sum(x.rows.filter(y => y.k === 'debt'), y => y.a)),
    days: win.filter(x => key.has(x)).map(x => ({ ...x, out: group(x.rows.filter(y => y.a < 0)), into: group(x.rows.filter(y => y.a > 0)) })) };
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
