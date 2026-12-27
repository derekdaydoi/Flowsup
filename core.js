/* Phần tính toán: hàm thuần, không đụng giao diện. Tiền là số nguyên đồng, ngày là yyyy-mm-dd, tháng là yyyy-mm. */
const pad = n => String(n).padStart(2, '0');
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
const dim = k => new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate();           // số ngày trong tháng
const mOK = x => /^\d{4}-(0[1-9]|1[0-2])$/.test(x || '');
const dOK = x => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x || '') && +x.slice(8) <= dim(x.slice(0, 7));
const shift = (k, n) => {
  const d = new Date(+k.slice(0, 4), +k.slice(5, 7) - 1 + n, 1);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1);
};
const dateAt = (k, d) => k + '-' + pad(Math.min(d, dim(k)));                      // ngày 31 → chốt cuối tháng
const addM = (date, n) => dateAt(shift(date.slice(0, 7), n), +date.slice(8));
const utc = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8));
const days = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);                     // số ngày thực tế a → b
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };

/* Các ngày trả: kỳ đầu, rồi mỗi tháng cùng ngày, kỳ cuối = ngày đáo hạn (có thể lẻ ngày). */
function dates(l) {
  if (l.open) return [];
  const out = [];
  for (let i = 0; i < 361; i++) { const d = addM(l.first, i); if (d >= l.end) break; out.push(d); }
  out.push(l.end);
  return out;
}

/* Lịch trả của một khoản — lãi quy về LÃI NGÀY × số ngày thực tế của từng kỳ. Dùng chung cho đi vay và cho vay.
   mode   (gốc):  equal = đều mỗi kỳ | bullet = một lần lúc đáo hạn | annuity = góp đều (gốc+lãi gần cố định)
   basis  (lãi):  none | flat = trên gốc ban đầu | reducing = trên dư nợ | fixed = số tiền cố định/kỳ
                  | total = tổng tiền lãi tuyệt đối, chia theo số ngày của từng kỳ
                  | dates = nhiều ngày lãi trong tháng (l.dues), chỉ cho khoản chưa hẹn ngày trả gốc
   timing (lãi):  periodic = mỗi kỳ | upfront = trả trước toàn bộ vào ngày kỳ đầu | end = một lần lúc đáo hạn
   Lãi ngày = lãi năm ÷ 365 (lãi tháng × 12 ÷ 365). Phần lẻ do làm tròn dồn vào kỳ cuối. */
/* Bộ nhớ đệm: cùng thông số → cùng lịch (hàm thuần), nên tính một lần rồi dùng lại; kết quả không đổi. */
const memo = new Map();
function schedule(l) {
  const key = [l.principal, l.start, l.first, l.end, l.mode, l.basis, l.timing, l.rate, l.unit, l.fixed, l.open ? 1 : 0, l.dues ? JSON.stringify(l.dues) : ''].join('|');
  let sc = memo.get(key);
  if (!sc) { if (memo.size > 400) memo.clear(); memo.set(key, sc = build(l)); }
  return sc;
}
function build(l) {
  if (l.open) {                                                                   // chưa hẹn ngày trả GỐC: gốc không lên lịch, lãi (nếu có) trả hằng tháng từ ngày kỳ đầu
    const rows = [];
    if (l.basis === 'dates') {
      for (const { first, amount } of l.dues || []) for (let i = 0; i < 240; i++) rows.push({ i: i + 1, date: addM(first, i), days: 0, principal: 0, accrued: amount, interest: amount, pay: amount, after: l.principal });
      rows.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    } else if (l.basis !== 'none') {
      const r = l.basis === 'flat' || l.basis === 'reducing' ? (l.unit === 'year' ? l.rate : l.rate * 12) / 100 / 365 : 0;
      let prev = l.start;
      for (let i = 0; i < 240; i++) {
        const date = addM(l.first, i), dd = Math.max(0, days(prev, date)), acc = r ? Math.round(l.principal * r * dd) : l.fixed;
        rows.push({ i: i + 1, date, days: dd, principal: 0, accrued: acc, interest: acc, pay: acc, after: l.principal });
        prev = date;
      }
    }
    return { rows, total: 0, upfront: 0, end: null, term: 0, span: 0, open: true };
  }
  const ds = dates(l), n = ds.length, P = l.principal, span = days(l.start, l.end);
  const share = d => span > 0 ? Math.round(l.fixed * Math.min(1, d / span)) : l.fixed;   // phần tổng lãi phát sinh sau d ngày
  const rd = l.basis === 'flat' || l.basis === 'reducing' ? (l.unit === 'year' ? l.rate : l.rate * 12) / 100 / 365 : 0;
  const rm = rd * 365 / 12;
  const annuity = l.mode === 'annuity' && l.basis === 'reducing' && l.timing === 'periodic' && rd > 0;
  const A = annuity ? Math.round(P * rm / (1 - (1 + rm) ** -n)) : 0, base = Math.floor(P / n);
  const rows = []; let bal = P, prev = l.start;
  ds.forEach((date, i) => {
    const last = i === n - 1, dd = Math.max(0, days(prev, date)), at = days(l.start, date);
    const accrued = l.basis === 'fixed' ? l.fixed
      : l.basis === 'total' ? (last ? l.fixed : share(at)) - share(at - dd)
      : Math.round((l.basis === 'flat' ? P : bal) * rd * dd);
    const principal = last ? bal : annuity ? Math.min(bal, Math.max(0, A - accrued)) : l.mode === 'bullet' ? 0 : base;
    rows.push({ i: i + 1, date, days: dd, principal, accrued, interest: 0, after: bal -= principal });
    prev = date;
  });
  const total = sum(rows, x => x.accrued); let upfront = 0;
  if (l.timing === 'upfront') rows[0].interest = upfront = total;
  else if (l.timing === 'end') rows[n - 1].interest = total;
  else rows.forEach(x => x.interest = x.accrued);
  rows.forEach(x => x.pay = x.principal + x.interest);
  return { rows, total, upfront, end: l.end, term: n, span };
}

/* Dòng tiền của một khoản trong tháng k. Đi vay: trả gốc/lãi (−). Cho vay: thu gốc/lãi (+).
   Tiền giải ngân (nhận vay / chuyển cho vay) chỉ đổi số dư, KHÔNG phải free float. */
function loanEvents(l, k, sc = schedule(l)) {
  const ev = [], lend = l.dir === 'lend', s = lend ? 1 : -1;
  const add = (date, value, cat, note) => ev.push({ day: +date.slice(8), value, cat, id: l.id, label: l.label + ' · ' + note });
  if (l.disburse && l.start.slice(0, 7) === k) add(l.start, -s * l.principal, lend ? 'lendOut' : 'loanIn', lend ? 'chuyển cho vay' : 'nhận vay');
  for (const r of sc.rows) if (r.date.slice(0, 7) === k) {
    const v = lend ? 'thu' : '';
    if (r.principal) add(r.date, s * r.principal, lend ? 'collect' : 'principal', `${v ? 'thu ' : ''}gốc kỳ ${r.i}/${sc.term}`);
    if (r.interest) add(r.date, s * r.interest, lend ? 'collect' : 'interest', sc.upfront ? `${v ? 'thu ' : ''}lãi trả trước` : sc.open ? `${v ? 'thu ' : ''}lãi tháng ${+r.date.slice(5, 7)}` : `${v ? 'thu ' : ''}lãi kỳ ${r.i}/${sc.term}`);
  }
  return ev;
}

/* Trạng thái khoản tính đến hết tháng k. */
function loanAt(l, k, sc = schedule(l)) {
  if (l.open) return { state: l.start.slice(0, 7) > k ? 'future' : 'live', paid: 0, balance: l.principal };
  const paid = sc.rows.filter(r => r.date.slice(0, 7) <= k);
  const state = l.start.slice(0, 7) > k ? 'future' : sc.end.slice(0, 7) < k ? 'done' : 'live';
  return { state, paid: paid.length, balance: l.principal - sum(paid, r => r.principal) };
}

const activeIn = (x, k) => (!x.from || x.from <= k) && (!x.until || k <= x.until);

/* Một tháng có hai lớp tách bạch:
   • KHUNG (kế hoạch, luôn đủ tháng): FREE FLOAT = Thu + Thu hồi cho vay − Chi phí − Trả nợ (không tính tiền giải ngân).
   • SỐ DƯ (tiền mặt): chạy từ ngày `from` (tháng đầu = ngày nhập số dư) với các dòng tiền từ ngày đó trở đi;
     chi phí trải đều mỗi ngày. Số dư nhập vào không được dùng để suy ra khung. */
function month(s, k, opening, from = 1, carry = []) {
  const n = dim(k), all = [], lag = s.lag || 0;
  // carry / over: tiền trễ qua cuối tháng rơi vào đầu tháng sau.
  // s.lag (kịch bản xấu nhất): tiền thu về trễ lag ngày. d0 = ngày theo hẹn: khoản hẹn trước ngày chốt đã nằm trong số dư chốt, không dời vào sau.
  const late = e => lag ? { ...e, d0: e.day, day: e.day + lag } : e;
  for (const x of s.incomes) if (x.amount && activeIn(x, k))
    all.push(late({ day: Math.min(x.day, n), value: x.amount, cat: 'income', id: x.id, label: x.label || 'Thu' }));
  for (const l of s.loans) for (const e of loanEvents(l, k)) all.push(e.cat === 'collect' ? late(e) : e);
  const LI = s.living.items.filter(x => x.amount && activeIn(x, k));                // chi phí có ngày: trừ cả khoản đúng ngày đó; không ngày: trải đều cả tháng
  for (const x of LI) if (x.day) all.push({ day: Math.min(x.day, n), value: -x.amount, cat: 'living', id: x.id, label: x.label || 'Chi phí' });
  all.sort((a, b) => a.day - b.day);
  const run = [...carry, ...all.filter(e => (e.d0 ?? e.day) >= from)], ev = run.filter(e => e.day <= n), over = run.filter(e => e.day > n).map(e => ({ ...e, d0: undefined, day: e.day - n })), t = c => sum(all.filter(e => e.cat === c), e => e.value);
  const income = t('income'), collect = t('collect'), loanIn = t('loanIn'), lendOut = 0 - t('lendOut');
  const principal = 0 - t('principal'), interest = 0 - t('interest');                // 0 − x: tránh hiện "−0"
  const living = sum(LI, x => x.amount), L = sum(LI.filter(x => !x.day), x => x.amount);   // chi phí tháng = mọi khoản thuộc tháng k; L = phần trải đều mỗi ngày
  const free = income + collect - living - principal - interest;
  let num = opening * n; const ds = [];                                             // tử số nguyên → cuối tháng khớp từng đồng
  for (let d = from; d <= n; d++) {
    const rows = ev.filter(e => e.day === d);
    num += sum(rows, e => e.value) * n - L;
    ds.push({ day: d, end: num / n, rows });
  }
  const low = ds.reduce((a, b) => b.end < a.end ? b : a);
  return { k, dim: n, from, opening, income, collect, inflow: income + collect, loanIn, lendOut, living, principal, interest,
    debt: principal + interest, free, end: num / n, days: ds, low, events: ev, over };
}

export { pad, sum, dim, mOK, dOK, shift, dateAt, addM, today, schedule, loanEvents, loanAt, activeIn, month };
