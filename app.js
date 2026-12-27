import { activeIn, dim, dOK, today, schedule, shift } from './core.js';
import { blank, clean, sample, isOnce, fixLoan, uid } from './data.js';
import { model, agenda, steps, tiles, loanName, spendIn, bundle } from './model.js';
import * as store from './store.js';

const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const phone = matchMedia('(max-width:760px)');
const app = $('#app'), dlg = $('#dlg'), toast = $('#toast');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const dot = v => (v < 0 ? '−' : '') + String(Math.abs(Math.round(v))).replace(/\B(?=(\d{3})+$)/g, '.');
const f1 = v => { const r = Math.abs(v) < 999.95e6 ? Math.round(v / 1e5) / 10 : Math.round(v / 1e6); return (r < 0 ? '−' : '') + dot(Math.trunc(Math.abs(r))) + (Math.abs(r) % 1 ? ',' + Math.round(Math.abs(r) % 1 * 10) : ''); };
const tr = v => f1(v) + ' tr', num = v => (/^\s*[-−]/.test(v) ? -1 : 1) * (+String(v).replace(/\D/g, '') || 0);
const pct = r => String(Math.round(r * 10) / 10).replace('.', ',') + '%', dm = d => d.slice(8) + '/' + d.slice(5, 7);
const PAY = ['#4A5670', '#7A869C', '#A9B2C2'], GAIN = ['#173B94', '#3B6AD6', '#86ABF0', '#B5CDF7', '#D6E3FB'];
const FIX = ['#6A49C2', '#8B6BD9', '#A78DE3', '#C3B1EE', '#DCD1F6'], ONCE = ['#C98A00', '#E0A81E', '#EBC255', '#F3D88C', '#F8E8BD'];
const rateColor = r => r >= 8 ? '#173B94' : r >= 5.5 ? '#3B6AD6' : '#86ABF0';
const COLORS = { ink: '#14182B', gain: '#2563D9', pay: '#4A5670', debt: '#C2333B', fix: '#8B6BD9', once: '#E0A81E', left: '#1F9D57' };
const TABS = { home: ['Tổng quan', '<path d="M4 11l8-7 8 7v9H4z"/>'], loans: ['Khoản vay', '<path d="M5 20V10M12 20V4M19 20v-7"/>'], spend: ['Bóc tách', '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>'], raw: ['Dữ liệu', '<path d="M4 5h16v14H4zM4 10h16M10 10v9"/>'] };

let S = null, M = null, sel = null, tab = 'home', kind = 'lend', demo = false, link = null, status = ['', false], before = null;

// ---------- lưu ----------
function commit(next, undo) {
  before = undo ? S : null; S = next; render();
  if (!demo) link.save(S);
  if (undo) say(undo, 'Hoàn tác', () => { const b = before; if (b) commit(b); });
}
const patch = p => commit({ ...S, ...p });
const lists = { loans: s => s.loans, incomes: s => s.incomes, spend: s => s.living.items };
const put = (key, xs) => key === 'spend' ? { ...S, living: { items: xs } } : { ...S, [key]: xs };
const edit = (key, id, p) => commit(put(key, lists[key](S).map(x => x.id === id ? { ...x, ...p } : x)));
const drop = (key, id) => { const x = lists[key](S).find(x => x.id === id); commit(put(key, lists[key](S).filter(x => x.id !== id)), `Đã xoá ${key === 'loans' ? loanName(x) : x.label}`); };
let sayT = 0;
function say(text, act, run) {
  toast.innerHTML = `<span>${esc(text)}</span>${act ? `<button type="button">${act}</button>` : ''}`; toast.hidden = false;
  if (!act) toast.style.paddingRight = '20px'; else { toast.style.paddingRight = ''; $('button', toast).onclick = () => { toast.hidden = true; run(); }; }
  clearTimeout(sayT); sayT = setTimeout(() => { toast.hidden = true; }, act ? 8000 : 4000);
}
function setStatus(t, bad) { status = [t, bad]; const e = $('.sync'); if (e) { e.textContent = t; e.classList.toggle('bad', !!bad); } }

// ---------- mảnh giao diện ----------
const keys = (...x) => `<div class="keys">${x.map(([c, t, l]) => `<span><i${l ? ' class="l"' : ''} style="background:${c}"></i>${t}</span>`).join('')}</div>`;
const mark = '<footer>© Copyright derekdaydoi</footer>';
const T = k => 'T' + +M.ks[k].slice(5), month = () => 'tháng ' + +M.ks[sel].slice(5);
const pickM = (k, more = '') => `type="button" data-act="month" data-v="${k}" aria-pressed="${k === sel}"${more}`;
/* Ô ngày: iPhone tự viết ngày thành chữ dài và xuống dòng, nên trên màn cảm ứng app tự hiện dd/mm/yyyy (xem .date trong style.css). */
const dmy = v => v.split('-').reverse().join('/'), dateBox = (v, more = '') => `<span class="date" data-v="${dmy(v)}"><input type="date" value="${v}" ${more}></span>`;
const field = (key, id, name, val, cls = '', more = '') => `<input data-k="${key}|${id}|${name}" data-edit value="${esc(val)}" class="${cls}" ${/n/.test(cls) ? 'inputmode="numeric"' : ''} ${more}>`;

/* Thẻ xanh đậm: mỗi trang chỉ một, là con số cần nhìn trước. part = phần trắng trên thanh, 0–1. */
const hero = (title, val, part, left, right, tone = '') => `<section class="card hero ${tone}"><h2>${title}</h2><b class="huge">${val}</b><div class="fill" aria-hidden="true"><i data-g="hero" style="width:${Math.max(0, Math.min(1, part)) * 100}%"></i></div><p class="ends"><span>${left}</span><span>${right}</span></p></section>`;
/* Thẻ nhỏ: một số và 7 tháng của chính nó; under = màu khi xuống dưới 0. */
function stat(label, val, xs, on, under = COLORS.debt) {
  const up = Math.max(0, ...xs), down = Math.max(0, ...xs.map(v => -v)), u = 44 / (up + down || 1);
  return `<section class="card stat"><h2>${label}</h2><b>${val}</b><div class="mini" aria-hidden="true">${xs.map((v, k) => { const h = Math.max(2, Math.abs(v) * u); return `<span><i data-g="${label}${k}" style="top:${v < 0 ? up * u : up * u - h}px;height:${h}px;background:${k === sel ? v < 0 ? under : on : 'var(--off)'}"></i></span>`; }).join('')}</div></section>`;
}
const tense = v => v < S.safe ? 'bad' : v < S.safe * 1.5 ? 'warn' : '';

function home() {
  const c = M.months[sel], ms = M.months, lack = c.spare < 0;
  return `<div class="page"><div class="lead">${hero(`Tiền cuối ${month()}`, tr(c.end), lack ? c.end / Math.max(1, c.keep) : c.keep / Math.max(1, c.end), `Cần giữ <b>${f1(c.keep)}</b>`, `${lack ? 'Thiếu' : 'Dư ra'} <b>${f1(Math.abs(c.spare))}</b>`, lack ? 'bad' : '')}
${stat(c.gap < 0 ? 'Dư ròng' : 'Gap', f1(Math.abs(c.gap)), ms.map(x => x.gap), COLORS.debt, COLORS.left)}${stat('Lãi ròng', f1(c.profit), ms.map(x => x.profit), COLORS.ink)}${stat('Trả nợ', f1(c.debt), ms.map(x => x.debt), COLORS.debt)}</div>
${calendar()}<div class="mid">${cashLine()}${anchor()}</div>${ladder()}${ranges()}</div>`;
}

/* ---- lịch dòng tiền: mỗi ngày có tiền vào hoặc ra là một dòng, kèm số còn lại sau ngày đó ---- */
function calendar() {
  const xs = agenda(M, sel, today()); if (!xs.length) return '';
  const vs = xs.map(x => x.v), hi = Math.max(S.safe * 1.15, 1, ...vs), lo = Math.min(0, ...vs), P = z => (z - lo) / (hi - lo) * 100, day = x => x.d + '/' + +M.ks[x.m].slice(5);
  const daily = spendIn(S, M.ks[sel]).filter(x => !x.day).reduce((n, x) => n + x.amount, 0) / dim(M.ks[sel]), chips = (ys, cls) => ys.map(y => `<span class="${cls}">${esc(y.n)} <b>${f1(y.a)}</b></span>`).join('');
  return `<section class="card"><div class="top"><h2>Lịch dòng tiền</h2>${keys([COLORS.debt, 'Trả'], [COLORS.gain, 'Thu'], [COLORS.debt, 'Mức an toàn', 1])}</div>
<div class="days" role="table" aria-label="Lịch dòng tiền"><div class="head" role="row"><span role="columnheader">Ngày</span><span role="columnheader">Khoản</span><span class="n net" role="columnheader">Cả ngày</span><span role="columnheader" class="room">Còn lại</span></div>
${xs.map((x, i) => `<div role="row"><b role="cell">${day(x)}</b><span class="chips" role="cell">${chips(x.out, 'out')}${chips(x.into, 'in')}</span><span class="n net ${x.net < 0 ? 'neg' : 'pos'}" role="cell">${x.net > 0 ? '+' : ''}${f1(x.net)}</span><span class="track" aria-hidden="true"><i class="${tense(x.v)}" data-g="day${i}" style="left:${P(Math.min(0, x.v))}%;width:${Math.max(0.5, P(Math.max(0, x.v)) - P(Math.min(0, x.v)))}%"></i><i class="at" style="left:${P(S.safe)}%"></i></span><b class="n ${tense(x.v)}" role="cell">${f1(x.v)}</b></div>`).join('')}</div>
${daily >= 5e4 ? `<p class="mute">Chi rải đều khoảng ${f1(daily)} mỗi ngày đã trừ sẵn trong số còn lại.</p>` : ''}</section>`;
}

/* ---- dòng tiền: đường số dư từng ngày, từ tháng đang chọn ---- */
let bal = null, span = 3;
function cashLine() {
  const from = Math.min(sel, 7 - span), ms = M.months.slice(from, from + span), run = ms.flatMap((x, i) => x.days.map((d, j) => ({ ...d, m: from + i, late: x.lateDays[j] }))), R = run.length - 1;
  const hi = Math.max(1, S.safe * 1.2, ...run.map(x => x.v)) * 1.06, lo = Math.min(0, ...run.map(x => x.v)) * 1.06, Y = z => 232 - (z - lo) / (hi - lo) * 224, X = i => R ? i / R * 100 : 50;
  const wave = soft(run.map(x => x.v), hi - lo), line = wave.path(X, Y), s = Y(S.safe), zero = Y(0), past = run.findIndex(x => `${M.ks[x.m]}-${String(x.d).padStart(2, '0')}` >= today()), start = Math.max(0, past), low = run.reduce((a, x, i) => i > start && x.v < run[a].v ? i : a, start), late = Math.min(...run.slice(start).map(x => x.late));   // chỉ tính từ hôm nay, ngày đã qua không còn cần lo
  bal = { run, X, Y, low, wave };
  const day = x => x.d + '/' + +M.ks[x.m].slice(5), ticks = run.map((x, i) => [i, x]).filter(([i, x]) => X(i) > (phone.matches ? 18 : 9) && X(i) < (phone.matches ? 82 : 91) && (span > 1 ? x.d === 1 : x.d % 5 === 0));
  return `<section class="card"><div class="top"><h2>Dòng tiền</h2><select id="span" aria-label="Khoảng thời gian">${[[1, 'Trong ' + month()], [3, '3 tháng'], [7, '7 tháng']].map(([v, n]) => `<option value="${v}"${v === span ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
<div class="duo"><p>Thấp nhất ngày ${day(run[low])}<b class="${tense(run[low].v)}">${tr(run[low].v)}</b></p>${S.delay ? `<p>Nếu tiền về trễ ${S.delay} ngày<b class="${tense(late)}">${tr(late)}</b></p>` : ''}</div>
<div class="plot" id="bal" tabindex="0" role="slider" aria-label="Số dư từng ngày, dùng phím mũi tên để xem từng ngày" aria-valuemin="0" aria-valuemax="${R}"><svg viewBox="0 0 100 240" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="gBal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2563D9" stop-opacity=".26"/><stop offset="1" stop-color="#2563D9" stop-opacity=".03"/></linearGradient><clipPath id="under"><rect x="0" y="${s}" width="100" height="240"/></clipPath></defs>
<path d="${line} L100 ${zero} L0 ${zero} Z" fill="url(#gBal)"/><path class="thin" d="M0 ${s} L100 ${s}" stroke="#C2333B" stroke-width="1.5" stroke-dasharray="4 4"/><path class="thin" d="${line}" stroke="#2563D9" stroke-width="2.5" stroke-linejoin="round"/><path class="thin" clip-path="url(#under)" d="${line}" stroke="#C2333B" stroke-width="2.5" stroke-linejoin="round"/></svg><span class="min" style="top:${s}px" aria-hidden="true">Mức an toàn</span><i class="hair" hidden></i><i class="dot"></i><span class="tip"></span></div>
<div class="ticks" aria-hidden="true"><span class="a">${day(run[0])}</span>${ticks.map(([i, x]) => `<span style="left:${X(i)}%">${span > 1 ? T(x.m) : day(x)}</span>`).join('')}<span class="z">${day(run[R])}</span></div></section>`;
}
/* Làm mượt: chỉ giữ đỉnh, đáy đáng kể và vài điểm ở giữa khi đường lệch quá xa, rồi nối bằng đường cong không vượt quá hai đầu.
   Đỉnh và đáy vẫn đúng số thật; ô chú thích luôn ghi số thật của ngày. */
function soft(v, size) {
  const R = v.length - 1; if (!R) return { at: () => v[0], path: (X, Y) => `M0 ${Y(v[0])} L100 ${Y(v[0])}` };
  const big = size * 0.07, keep = new Set([0, R, v.indexOf(Math.min(...v)), v.indexOf(Math.max(...v))]);
  let up = 0, down = 0, way = 0;   // đi theo đường, quay đầu đủ xa mới tính là đỉnh hoặc đáy
  for (let i = 1; i <= R; i++) {
    if (v[i] > v[up]) up = i; if (v[i] < v[down]) down = i;
    if (way >= 0 && v[up] - v[i] > big) { keep.add(up); way = -1; down = i; } else if (way <= 0 && v[i] - v[down] > big) { keep.add(down); way = 1; up = i; }
  }
  let ks, g;
  const fit = () => {
    ks = [...keep].sort((a, b) => a - b); const n = ks.length, s = ks.slice(1).map((b, i) => (v[b] - v[ks[i]]) / (b - ks[i]));
    g = ks.map((_, i) => i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i]));
  };
  const at = x => { const i = Math.max(0, ks.findIndex(b => b >= x) - 1), a = ks[i], h = ks[i + 1] - a, t = (x - a) / h, q = 1 - t; return q * q * (1 + 2 * t) * v[a] + t * q * q * h * g[i] + t * t * (3 - 2 * t) * v[ks[i + 1]] - t * t * q * h * g[i + 1]; };
  for (fit(); ;) {
    let worst = -1, off = big * 1.5;
    for (let i = 1; i < R; i++) { const d = Math.abs(at(i) - v[i]); if (d > off && ks.every(b => Math.abs(b - i) > 2)) { off = d; worst = i; } }
    if (worst < 0) break; keep.add(worst); fit();
  }
  const path = (X, Y) => { const r = (x, y) => `${+X(x).toFixed(2)} ${+Y(y).toFixed(2)}`; return 'M' + r(ks[0], v[ks[0]]) + ks.slice(1).map((b, i) => { const a = ks[i], h = (b - a) / 3; return ` C${r(a + h, v[a] + g[i] * h)} ${r(b - h, v[b] - g[i + 1] * h)} ${r(b, v[b])}`; }).join(''); };
  return { at, path };
}
function balAt(i) {
  const box = $('#bal'); if (!box) return;
  const j = i ?? bal.low, x = bal.run[j], left = bal.X(j), y = bal.Y(bal.wave.at(j)), tip = $('.tip', box), hair = $('.hair', box);
  $('.dot', box).style.cssText = `left:${left}%;top:${y}px;${x.v < S.safe ? 'background:var(--debt)' : ''}`; hair.style.left = left + '%'; hair.hidden = i === undefined;
  const text = `${x.d}/${+M.ks[x.m].slice(5)}: còn ${f1(x.v)}${x.a ? ', vào ' + f1(x.a) : ''}${x.b ? ', trả ' + f1(x.b) : ''}`;
  tip.textContent = text; tip.style.cssText = `left:${left}%;top:${y > 56 ? y - 46 : y + 14}px;transform:translateX(-${left}%)`;
  box.dataset.i = j; box.setAttribute('aria-valuenow', j); box.setAttribute('aria-valuetext', text);
}
const anchor = () => `<section class="card fields"><h2>Số dư đang có</h2><label>Số tiền${field('now', '', 'amount', dot(M.now.amount), 'n')}</label><label>Tính từ đầu ngày${dateBox(M.now.date, `data-k="now||date" data-edit`)}</label><label>Mức an toàn${field('set', '', 'safe', dot(S.safe), 'n')}</label><label>Tiền về trễ (ngày)${field('set', '', 'delay', S.delay, 'n')}</label></section>`;

/* ---- bậc thang: từ thu nhập tới còn lại ---- */
let step = 2;
const HUE = [COLORS.gain, COLORS.pay, COLORS.debt, COLORS.fix, COLORS.once, COLORS.ink, '#E0A3A7', COLORS.left];
function ladder() {
  const xs = steps(M.months[sel]), ends = M.months.flatMap(m => steps(m).flatMap(x => [x.from, x.to])), hi = Math.max(1, ...ends), lo = Math.min(0, ...ends), H = 236, Y = z => 26 + (hi - z) / (hi - lo) * H, P = z => (z - lo) / (hi - lo) * 100;
  const hue = (x, i) => x.total && x.v < 0 ? COLORS.debt : HUE[i], val = x => (!x.total && x.v > 0 ? '+' : '') + f1(x.v), top = x => Y(Math.max(x.from, x.to)), size = x => Math.abs(x.v) / (hi - lo);
  const btn = i => `type="button" data-act="step" data-v="${i}" aria-pressed="${i === step}"`, cls = x => x.total ? ' class="sum"' : '';
  const wide = xs.map((x, i) => `<button ${btn(i)}${cls(x)}><span class="well"><i class="base" style="top:${Y(0)}px"></i><b data-g="v${i}" style="top:${top(x) - 26}px">${val(x)}</b>${x.v ? `<i class="bar" data-g="b${i}" style="top:${top(x)}px;height:${Math.max(3, size(x) * H)}px;background:${hue(x, i)}"></i>` : ''}${i < 7 ? `<i class="join${x.v ? '' : ' long'}" data-g="l${i}" style="top:${Y(x.to)}px"></i>` : ''}</span><span>${x.n}</span></button>`).join('');
  const tall = xs.map((x, i) => `<button ${btn(i)}${cls(x)}><span>${x.n}</span><span class="track">${x.v ? `<i data-g="p${i}" style="left:${P(Math.min(x.from, x.to))}%;width:${Math.max(1, size(x) * 100)}%;background:${hue(x, i)}"></i>` : ''}</span><b>${val(x)}</b></button>`).join('');
  const x = xs[step], all = x.parts, show = all.length > 8 ? [...all.slice(0, 7), { n: `${all.length - 7} khoản khác`, a: all.slice(7).reduce((n, y) => n + y.a, 0) }] : all, cap = Math.max(1, ...show.map(y => Math.abs(y.a)));
  return `<div class="mid"><section class="card"><h2>Từ thu nhập tới còn lại, ${month()}</h2><div class="steps">${phone.matches ? '' : wide}</div><div class="rows">${phone.matches ? tall : ''}</div></section>
<section class="card" aria-live="polite"><div class="top"><h2>${x.n}</h2><b class="big">${tr(x.total ? x.v : Math.abs(x.v))}</b></div>${show.map(y => `<div class="part"><span>${esc(y.n)}</span><b>${f1(y.a)}</b><div class="line"><i style="width:${Math.abs(y.a) / cap * 100}%;background:${x.total ? y.a < 0 ? COLORS.debt : COLORS.gain : HUE[step]}"></i></div></div>`).join('') || `<p class="mute">${month()[0].toUpperCase() + month().slice(1)} không có khoản nào.</p>`}</section></div>`;
}
function ranges() {
  const ms = M.months, hi = Math.max(1, S.safe, ...ms.map(x => x.high)), lo = Math.min(0, ...ms.map(x => x.low.end)), P = z => (z - lo) / (hi - lo) * 100;
  return `<section class="card"><div class="top"><h2>Số dư thấp nhất và cao nhất từng tháng</h2><span class="safe">Mức an toàn ${tr(S.safe)}</span></div><div class="ranges">${ms.map((x, k) => `<button ${pickM(k)} aria-label="${T(k)}: thấp nhất ${tr(x.low.end)}, cao nhất ${tr(x.high)}"><span>${T(k)}</span><span class="n">${f1(x.low.end)}</span><span class="track"><i class="${tense(x.low.end)}" style="left:${P(x.low.end)}%;width:${Math.max(1.2, P(x.high) - P(x.low.end))}%"></i><i class="at" style="left:${P(S.safe)}%"></i></span><span class="n">${f1(x.high)}</span></button>`).join('')}</div></section>`;
}

function loansPage() {
  const c = M.months[sel], cap = Math.max(1, ...M.months.map(x => Math.max(x.end, x.keep)));
  const seg = (v, cls) => v > 0 ? `<i class="${cls}" style="height:${v / cap * 190}px">${v / cap * 190 >= 18 ? f1(v) : ''}</i>` : '', gapMove = x => `Gap ${x.cut < 0 ? 'nới thêm' : 'hẹp lại'} ${tr(Math.abs(x.cut))}`;
  const say1 = x => `có ${tr(x.end)}, ${x.spare < 0 ? `cần ${tr(x.keep)}, thiếu ${tr(-x.spare)}` : `giữ lại ${tr(x.keep)}, dư ${tr(x.spare)}`}. ${gapMove(x)}.`;
  const cols = M.months.map((x, k) => `<button ${pickM(k)} aria-label="Cuối ${T(k)}: ${say1(x)}"><b>${f1(x.end)}</b><span class="stack">${seg(-x.spare, 'lack')}${seg(Math.min(x.spare, x.end), 'spare')}${seg(Math.min(x.end, x.keep), 'keep')}</span><span class="t">${T(k)}</span><span class="move${x.cut < 0 ? ' bad' : ''}">${x.cut < 0 ? '+' : '−'}${f1(Math.abs(x.cut))}</span></button>`).join('');
  const box = tiles([...M.lend.map(x => ({ n: x.name, a: x.I[sel], r: x.rate })), ...c.gains.map(g => ({ n: g.label, a: g.amount, r: 0 }))]), small = t => t.w * t.h < 300, tiny = box.filter(small);
  const who = new Map(); for (const x of M.borrow) { const w = who.get(x.l.cat) || { p: 0, e: 0 }; w.p += x.P[0]; w.e += x.P[6]; who.set(x.l.cat, w); }
  const owes = [...who].filter(([, w]) => w.p || w.e).sort((a, b) => b[1].p - a[1].p), top = Math.max(1, ...owes.map(([, w]) => Math.max(w.p, w.e))), end = 'tháng ' + +M.ks[6].slice(5);
  return `<div class="page"><div class="lead">${hero('Đang cho vay', tr(c.lent), c.lent / Math.max(1, c.owe), `Đang nợ <b>${f1(c.owe)}</b>`, c.owe > 0 ? `Bằng <b>${Math.round(c.lent / c.owe * 100)}%</b> số nợ` : '', 'plain')}${stat('Lãi thu', f1(c.gain), M.months.map(x => x.gain), COLORS.gain)}${stat('Lãi vay', f1(c.interest), M.months.map(x => x.interest), COLORS.debt)}${stat('Chênh lãi', f1(c.gain - c.interest), M.months.map(x => x.gain - x.interest), COLORS.left)}</div>
<section class="card"><div class="top"><h2>Tiền còn lại cuối mỗi tháng (triệu)</h2>${keys(['#AEB9CE', 'Cần giữ lại'], ['#5CBF87', 'Dư ra'], ['#F0B4B0', 'Còn thiếu'])}</div><p class="note">Cuối ${month()} ${say1(c)}</p><div class="cols state">${cols}</div><p class="mute">Hàng dưới: Gap thay đổi trong tháng</p></section>
<div class="row"><section class="card w1"><h2>Khoản nào đẻ ra tiền ${month()}</h2>
${keys(['#86ABF0', 'Dưới 5,5%'], ['#3B6AD6', '5,5–8%'], ['#173B94', 'Từ 8% một tháng'])}
${box.length ? `<div class="tiles">${box.map(t => { const s = small(t); return `<div title="${esc(t.n)}: lãi ${tr(t.a)}${t.r ? ', ' + pct(t.r) + ' một tháng' : ''}" style="left:${t.x}%;top:${t.y}%;width:${t.w}%;height:${t.h}%"><div style="padding:${s ? 0 : '8px 10px'};background:${rateColor(t.r)};color:${t.r >= 5.5 ? '#FFF' : '#111'}">${s ? '' : `${esc(t.n)}<b style="font-size:${t.w * t.h > 1500 ? 26 : 16}px">${f1(t.a)}</b>${t.r && t.w * t.h > 700 ? pct(t.r) : ''}`}</div></div>`; }).join('')}</div>` : `<p class="empty">Chưa có khoản nào trả lãi ${month()}.</p>`}${tiny.length ? `<p class="mute">Ô nhỏ: ${tiny.map(t => esc(t.n) + ' ' + f1(t.a)).join(', ')}</p>` : ''}</section>
<section class="card w1"><h2>Đang nợ ai (triệu)</h2>${keys([COLORS.debt, 'Còn nợ hết ' + end], ['#F0B4B0', 'Trả xong trước đó'])}
${owes.length ? `<div class="owe">${owes.map(([n, w]) => `<span title="${esc(n)}">${esc(n)}</span><span class="bar"><i style="width:${w.e / top * 100}%;background:${COLORS.debt}"></i><i style="width:${Math.max(0, w.p - w.e) / top * 100}%;background:#F0B4B0"></i></span><b>${f1(w.p)}</b>`).join('')}</div>` : '<p class="empty">Không nợ ai.</p>'}</section></div></div>`;
}

/* Bóc tách: tiền vào và tiền ra của tháng, mỗi bên một vòng tròn và hai danh sách. */
function splitPage() {
  const c = M.months[sel], big = (a, b) => b.amount - a.amount;
  const side = (title, note, aria, parts, legend, stack) => {
    const total = parts.reduce((s, p) => s + p.amount, 0), cap = Math.max(1, ...M.months.map(x => stack(x).reduce((s, [v]) => s + v, 0))); let turn = 0;
    const arcs = parts.filter(p => p.amount).map(p => { const f = p.amount / total * 100, d = Math.max(0.1, f < 100 ? f - 0.8 : f), r = `<circle cx="50" cy="50" r="41" fill="none" stroke="${p.c}" stroke-width="15" pathLength="100" stroke-dasharray="${d} ${100 - d}" stroke-dashoffset="${-turn}"/>`; turn += f; return r; }).join('');
    return `<section class="card" style="flex:1 1 240px"><h2>${title} ${month()}</h2><div class="ring"><svg viewBox="0 0 100 100" role="img" aria-label="${aria}"><circle cx="50" cy="50" r="41" fill="none" stroke="var(--track)" stroke-width="15"/>${arcs}</svg><b>${tr(total)}</b></div>
<p class="mute" style="text-align:center">${note}</p>${keys(...legend)}
<div class="cols tight">${M.months.map((x, k) => { const s = stack(x), all = s.reduce((n, [v]) => n + v, 0); return `<button ${pickM(k)} aria-label="${title} ${T(k)}: ${tr(all)}"><span>${f1(all)}</span><span class="stack">${s.map(([v, col]) => `<i style="height:${v / cap * 80}px;background:${col}"></i>`).join('')}</span><span class="t">${T(k)}</span></button>`; }).join('')}</div></section>`;
  };
  const block = (title, sum, xs, foot) => { const top = Math.max(1, ...xs.map(x => x.amount)); return `<section class="card w1"><div class="top"><h2>${title}</h2><b class="big">${tr(sum)}</b></div>
<div>${xs.map(x => `<div class="item"><div>${esc(x.label)}<div class="line"><i style="width:${x.amount / top * 100}%;background:${x.c}"></i></div></div>${x.key === 'loans' ? `<span class="n">${dot(x.amount)}</span><button type="button" class="x" data-act="open" data-v="loans|${x.id}" aria-label="Sửa ${esc(x.label)}">›</button>` : `${field(x.key, x.id, 'amount', dot(x.amount), 'n', `aria-label="Số tiền ${esc(x.label)}"`)}<button type="button" class="x" data-act="drop" data-v="${x.key}|${x.id}" aria-label="Xoá ${esc(x.label)}">×</button>`}</div>`).join('') || '<p class="mute">Tháng này chưa có khoản nào.</p>'}</div>${foot}</section>`; };
  const paint = (xs, ramp) => xs.sort(big).map((x, i) => ({ ...x, c: ramp[Math.min(i, ramp.length - 1)] }));
  const pays = paint(S.incomes.filter(x => x.kind !== 'gain' && activeIn(x, M.ks[sel])).map(x => ({ ...x, key: 'incomes' })), PAY);
  const gains = paint([...M.lend.filter(x => x.I[sel]).map(x => ({ key: 'loans', id: x.l.id, label: x.name, amount: x.I[sel] })), ...c.gains.map(x => ({ ...x, key: 'incomes' }))], GAIN);
  const all = spendIn(S, M.ks[sel]).map(x => ({ ...x, key: 'spend' })), fix = paint(all.filter(x => !isOnce(x)), FIX), once = paint(all.filter(isOnce), ONCE);
  const quick = k => `<form class="add" data-add="${k}"><input name="label" placeholder="Tên khoản" aria-label="Tên khoản mới" data-k="add${k}|l" maxlength="80"><input name="amount" class="n" inputmode="numeric" placeholder="Số tiền" aria-label="Số tiền mới" data-k="add${k}|a" required><button class="pill on">Thêm</button></form>`;
  const more = (k, t) => `<div><button type="button" class="pill quiet" data-act="add" data-v="${k}">${t}</button></div>`, into = c.pay + c.gain, out = c.fix + c.once;
  return `<div class="page"><div class="row split">${side('Thu nhập', into ? `Lãi chiếm ${Math.round(c.gain / into * 100)}%` : '', `Lương và thu khác ${tr(c.pay)}, tiền lãi ${tr(c.gain)}`, [...pays, ...gains], [[PAY[0], 'Lương'], [GAIN[1], 'Tiền lãi']], x => [[x.gain, GAIN[1]], [x.pay, PAY[0]]])}
${block('Lương và thu khác', c.pay, pays, more('incomes', 'Thêm thu nhập'))}${block('Tiền lãi', c.gain, gains, more('lend', 'Thêm khoản cho vay'))}</div>
<div class="row split">${side('Chi phí', c.pay ? `Bằng ${Math.round(out / c.pay * 100)}% lương` : '', `Cố định ${tr(c.fix)}, bất ngờ ${tr(c.once)}`, [...fix, ...once], [[COLORS.fix, 'Cố định'], [COLORS.once, 'Bất ngờ']], x => [[x.once, COLORS.once], [x.fix, COLORS.fix]])}
${block('Cố định hằng tháng', c.fix, fix, quick('fix'))}${block('Bất ngờ ' + month(), c.once, once, quick('once'))}</div></div>`;
}

const mk = k => 'T' + +k.slice(5) + '/' + k.slice(2, 4), whenText = x => isOnce(x) ? 'Chỉ ' + mk(x.from) : !x.from && !x.until ? 'Mỗi tháng' : (x.from ? 'Từ ' + mk(x.from) : '') + (x.until ? ' tới ' + mk(x.until) : '');
const whenOpts = x => { const own = isOnce(x) ? x.from : !x.from && !x.until ? '' : 'keep', ks = own && own !== 'keep' && !M.ks.includes(own) ? [own, ...M.ks] : M.ks; return `<option value="">Mỗi tháng</option>${own === 'keep' ? `<option value="keep" selected>${whenText(x)}</option>` : ''}${ks.map(k => `<option value="${k}"${k === own ? ' selected' : ''}>Chỉ ${mk(k)}</option>`).join('')}`; };
const whenSet = v => v === 'keep' ? {} : { from: v || null, until: v || null };
const dayOf = l => l.dues ? l.dues.map(d => +d.first.slice(8)).join(', ') : +l.first.slice(8);
const opened = new Set();   // các cục nợ đang mở ra xem từng khoản
const KINDS = { lend: 'Cho vay', borrow: 'Đang vay', spend: 'Chi phí', incomes: 'Thu nhập' };
function rawPage() {
  const table = (cols, rows, min) => rows.length ? `<div class="scroll"><table style="min-width:${min}px"><thead><tr>${cols.map(([t, w, n]) => `<th scope="col" style="width:${w}"${n ? ' class="n"' : ''}>${t}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr${r.sub ? ' class="sub"' : ''}>${r.map((x, i) => `<td${cols[i][2] ? ' class="n"' : ''}>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="empty">Chưa có khoản nào. Bấm “Thêm” để bắt đầu.</p>`;
  const del = (key, id, n) => `<button type="button" class="x" data-act="drop" data-v="${key}|${id}" aria-label="Xoá ${esc(n)}">×</button>`;
  const when = (key, x) => `<select data-k="${key}|${x.id}|when" data-edit aria-label="Tháng ${esc(x.label)}">${whenOpts(x)}</select>`;
  const list = rows => rows.length ? `<div class="list">${rows.map(([v, n, sub, a, x = {}]) => `<button type="button" data-act="${x.key ? 'bundle' : 'open'}" data-v="${esc(v)}"${x.key ? ` aria-expanded="${opened.has(x.key)}"` : ''}${x.sub ? ' class="sub"' : ''}><span>${esc(n)}<small>${esc(sub)}</small></span><b>${dot(a)}</b></button>`).join('')}</div>` : table([], []);
  let body, sum;
  if (kind === 'lend' || kind === 'borrow') {
    const L = kind === 'lend', big = (a, b) => b.P[sel] - a.P[sel], top = bundle(M[kind]).sort(big), xs = top.flatMap(x => x.key && opened.has(x.key) ? [x, ...x.all.sort(big).map(y => ({ ...y, sub: true }))] : [x]);
    body = phone.matches ? list(xs.map(({ l, name, I, G, P, key, all, sub }) => [key || 'loans|' + l.id, key ? `${name} (${all.length} khoản)` : name, I[sel] + G[sel] ? `${L ? 'Thu' : 'Trả'} ${dot(I[sel] + G[sel])} ngày ${dayOf(l)}` : `Không ${L ? 'thu' : 'trả'} trong ${month()}`, P[sel], { key, sub }])) : table([['Tên', '36%'], [L ? 'Đang cho vay' : 'Còn nợ', '20%', 1], [(L ? 'Thu ' : 'Trả ') + month(), '20%', 1], ['Ngày', '10%', 1], ['', '14%']], xs.map(({ l, name, I, G, P, key, all, sub }) => key ? [`<span>${esc(name)}</span>`, `<span>${dot(P[sel])}</span>`, `<span>${dot(I[sel] + G[sel])}</span>`, `<span>${+l.first.slice(8)}</span>`,
      `<button type="button" class="link" data-act="bundle" data-v="${esc(key)}" aria-expanded="${opened.has(key)}" aria-label="${all.length} khoản trong ${esc(name)}">${all.length} khoản</button>`] : Object.assign([
      field('loans', l.id, 'cat', l.cat, '', `aria-label="Tên ${esc(name)}" title="${esc(name)}"`),
      l.open ? field('loans', l.id, 'principal', dot(l.principal), 'n', `aria-label="Số tiền ${esc(name)}"`) : `<span>${dot(P[sel])}</span>`,
      l.open && l.basis === 'fixed' && I[sel] === l.fixed ? field('loans', l.id, 'fixed', dot(l.fixed), 'n', `aria-label="Lãi mỗi tháng ${esc(name)}"`) : `<span>${dot(I[sel] + G[sel])}</span>`,
      l.dues ? `<span title="${dayOf(l)}">${l.dues.length} ngày</span>` : field('loans', l.id, 'day', +l.first.slice(8), 'n', `aria-label="Ngày trả ${esc(name)}"`),
      `<button type="button" class="link" data-act="open" data-v="loans|${l.id}" aria-label="Sửa chi tiết ${esc(name)}">Chi tiết</button>`], { sub })), 600);
    sum = `${M[kind].length} khoản, ${L ? 'đang cho vay' : 'còn nợ'} ${dot(L ? M.months[sel].lent : M.months[sel].owe)} đ`;
  } else if (kind === 'spend') {
    const xs = [...S.living.items].sort((a, b) => isOnce(a) - isOnce(b) || b.amount - a.amount);
    body = phone.matches ? list(xs.map(x => ['spend|' + x.id, x.label, whenText(x) + (x.day ? ', ngày ' + x.day : ''), x.amount])) : table([['Tên', '38%'], ['Số tiền', '20%', 1], ['Ngày', '12%', 1], ['Tháng', '22%'], ['', '8%']], xs.map(x => [field('spend', x.id, 'label', x.label, '', `aria-label="Tên ${esc(x.label)}"`), field('spend', x.id, 'amount', dot(x.amount), 'n', `aria-label="Số tiền ${esc(x.label)}"`), field('spend', x.id, 'day', x.day || '', 'n', `aria-label="Ngày ${esc(x.label)}" placeholder="Rải đều"`), when('spend', x), del('spend', x.id, x.label)]), 600);
    sum = `${xs.length} dòng`;
  } else {
    body = phone.matches ? list(S.incomes.map(x => ['incomes|' + x.id, x.label, `${whenText(x)}, ngày ${x.day}`, x.amount])) : table([['Tên', '32%'], ['Số tiền', '20%', 1], ['Ngày', '10%', 1], ['Loại', '14%'], ['Tháng', '18%'], ['', '6%']], S.incomes.map(x => [field('incomes', x.id, 'label', x.label, '', `aria-label="Tên ${esc(x.label)}"`), field('incomes', x.id, 'amount', dot(x.amount), 'n', `aria-label="Số tiền ${esc(x.label)}"`), field('incomes', x.id, 'day', x.day, 'n', `aria-label="Ngày ${esc(x.label)}"`),
      `<select data-k="incomes|${x.id}|kind" data-edit aria-label="Loại ${esc(x.label)}"><option value="pay">Lương</option><option value="gain"${x.kind === 'gain' ? ' selected' : ''}>Tiền lãi</option></select>`, when('incomes', x), del('incomes', x.id, x.label)]), 660);
    sum = `${S.incomes.length} dòng`;
  }
  return `<div class="page"><section class="card"><div class="acts" role="group" aria-label="Loại dữ liệu">${Object.entries(KINDS).map(([k, t]) => `<button type="button" class="pill quiet" data-act="kind" data-v="${k}" aria-pressed="${k === kind}">${t}</button>`).join('')}</div>${body}
<b style="font-weight:500">${sum}</b></section>
<section class="card"><div class="top" style="align-items:center"><div class="acts"><button type="button" class="pill quiet" data-act="import">Nhập từ file</button><button type="button" class="pill quiet" data-act="export">Tải về file</button></div><div class="acts"><span class="mute">${demo ? 'Dữ liệu mẫu, không được lưu' : esc(store.session()?.email)}</span><button type="button" class="link" data-act="out">${demo ? 'Đăng nhập' : 'Đăng xuất'}</button></div></div></section></div>`;
}

// ---------- vẽ ----------
let drawn = '';
function render() {
  if (!S) return;
  drawn = today();
  M = model(S);
  if (sel === null || sel > 6) sel = Math.max(0, M.ks.indexOf(today().slice(0, 7)));
  const el = document.activeElement, act = el?.dataset?.k, hit = el?.dataset?.act && `[data-act="${el.dataset.act}"][data-v="${CSS.escape(el.dataset.v || '')}"]`, nth = hit ? $$(hit).indexOf(el) : -1;
  const old = new Map($$('[data-g]', app).map(e => [e.dataset.g, e.style.cssText])), page = { home, loans: loansPage, spend: splitPage, raw: rawPage }[tab]();
  app.innerHTML = `<div class="shell"><aside class="side"><div><nav aria-label="Trang">${Object.entries(TABS).map(([k, [t, p]]) => `<button type="button" data-act="tab" data-v="${k}"${k === tab ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg><span class="nm">${t}</span></button>`).join('')}</nav></div></aside>
<main><header><h1>${TABS[tab][0]}</h1><span class="sync${status[1] ? ' bad' : ''}" role="status">${demo ? 'Bản xem thử' : status[0]}</span><button type="button" class="pill on" data-act="add">Thêm</button>${tab !== 'raw' || kind === 'lend' || kind === 'borrow' ? `<div class="months" role="group" aria-label="Chọn tháng">${M.ks.map((k, i) => `<button ${pickM(i)}>${T(i)}</button>`).join('')}</div>` : ''}</header>${page}${mark}</main></div>`;
  if (tab === 'home') balAt();
  /* Cột trượt từ mức cũ sang mức mới để thấy tăng hay giảm. */
  const moved = $$('[data-g]', app).filter(e => old.has(e.dataset.g)).map(e => [e, e.style.cssText]).filter(([e, now]) => now !== old.get(e.dataset.g));
  if (moved.length) { moved.forEach(([e]) => { e.style.cssText = old.get(e.dataset.g); }); app.offsetHeight; moved.forEach(([e, now]) => { e.classList.add('go'); e.style.cssText = now; }); }
  if (nth >= 0) $$(hit)[nth]?.focus({ preventScroll: true });
  if (act) { const e = $(`[data-k="${CSS.escape(act)}"]`); if (e) { e.focus({ preventScroll: true }); if (e.type !== 'date' && e.select) e.select(); } }
}
/* Sửa ô rồi bấm ngay nút khác: chờ nhả chuột rồi mới vẽ lại, để cú bấm không rơi vào nút đã bị thay. */
let held = false, jobs = [];
const later = f => { jobs.push(f); if (!held) setTimeout(flush); };
const flush = () => { const j = jobs; jobs = []; j.forEach(f => f()); };
addEventListener('pointerdown', () => { held = true; }, true);
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { held = false; flush(); }, 0), true);

function change(el) {
  const [key, id, name] = el.dataset.k.split('|'), v = el.value;
  if (key === 'now') {
    const now = { ...M.now, [name]: name === 'date' ? v : num(v) };
    if (!dOK(now.date)) return render();
    const rest = S.checks.slice(0, -1).filter(c => c.date.slice(0, 7) < now.date.slice(0, 7));
    if (name === 'date') sel = null;
    const old = name === 'date' && now.date.slice(0, 7) > M.now.date.slice(0, 7) ? [M.now] : [];
    return patch({ checks: [...rest, ...old, now] });
  }
  if (key === 'set') return patch({ [name]: Math.min(name === 'delay' ? 28 : 1e13, Math.max(0, num(v))) });
  if (name === 'when') return edit(key, id, whenSet(v));
  if (name === 'day') {
    const d = Math.min(31, Math.max(0, num(v)));
    if (key === 'loans') { if (!d) return render(); const l = S.loans.find(x => x.id === id), at = x => x.slice(0, 8) + String(Math.min(d, dim(x.slice(0, 7)))).padStart(2, '0'); return commit(put('loans', S.loans.map(x => x.id === id ? fixLoan({ ...l, first: at(l.first) < l.start ? l.start : at(l.first), end: at(l.end) }) : x))); }
    if (key === 'incomes') return d ? edit(key, id, { day: d }) : render();
    return edit(key, id, { day: d || undefined });
  }
  if (name === 'amount' || name === 'principal' || name === 'fixed') return edit(key, id, { [name]: Math.max(0, num(v)) });
  if (!v.trim()) return render();
  edit(key, id, { [name]: v.trim().slice(0, 80) });
}
app.addEventListener('change', e => { const el = e.target; if (el.id === 'span') { span = +el.value; render(); $('#span').focus({ preventScroll: true }); } else if (el.dataset.edit !== undefined) later(() => change(el)); });
app.addEventListener('keydown', e => { if (e.target.id === 'bal' && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); balAt(Math.max(0, Math.min(bal.run.length - 1, +e.target.dataset.i + (e.key === 'ArrowLeft' ? -1 : 1)))); } if (e.key === 'Enter' && e.target.dataset.edit !== undefined) e.target.blur(); });
for (const t of ['input', 'change']) document.addEventListener(t, e => { if (e.target.type === 'date') e.target.parentElement.dataset.v = dmy(e.target.value); });
app.addEventListener('input', group); dlg.addEventListener('input', group);
/* Chấm hàng nghìn ngay khi gõ, giữ con trỏ đúng chỗ. */
function group(e) {
  const el = e.target; if (!el.classList.contains('n') || !/\d{4}|\./.test(el.value)) return;
  const tail = el.value.slice(el.selectionStart).replace(/\D/g, '').length, neg = /^\s*[-−]/.test(el.value); el.value = (neg ? '−' : '') + dot(Math.abs(num(el.value)));
  let p = el.value.length; for (let n = tail; n > 0 && p > 0; p--) if (/\d/.test(el.value[p - 1])) n--;
  el.setSelectionRange(p, p);
}
app.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target;
  if (f.dataset.add) {
    const amount = Math.max(0, num(f.amount.value)); if (!amount) return;
    const k = M.ks[sel], once = f.dataset.add === 'once';
    commit(put('spend', [...S.living.items, { id: uid(), label: f.label.value.trim() || 'Khoản mới', amount, from: once ? k : null, until: once ? k : null }]));
    $(`form[data-add=${f.dataset.add}] input`)?.focus();
  } else if (f.id === 'login') login(f);
});
const acts = {
  tab: v => { tab = v; render(); scrollTo(0, 0); }, month: v => { sel = +v; render(); }, kind: v => { kind = v; render(); },
  drop: v => drop(...v.split('|')), open: v => { const [key, id] = v.split('|'), x = lists[key](S).find(x => x.id === id); if (x) form(key === 'loans' ? x.dir : key, x); },
  bundle: v => { opened.delete(v) || opened.add(v); render(); }, step: v => { step = +v; render(); },
  add: v => form(v || (tab === 'raw' ? kind : tab === 'loans' ? 'lend' : 'spend')),
  export: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: 'flowsup', data: S }, null, 2)], { type: 'application/json' })); a.download = `flowsup-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); },
  import: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { try { const s = clean(JSON.parse(await i.files[0].text())); sel = null; commit(s, `Đã nhập ${s.loans.length} khoản vay, ${s.living.items.length} chi phí`); } catch (e) { say(e instanceof SyntaxError ? 'Không đọc được file này.' : e.message); } }; i.click(); },
  out: () => { if (demo) { demo = false; S = null; return gate(); } if (link.pending() && !confirm('Có thay đổi chưa kịp lưu lên mạng. Vẫn đăng xuất và bỏ thay đổi đó?')) return; leave(); },
};
app.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) return acts[b.dataset.act](b.dataset.v); touch(e); });
const touch = e => { if (!e.target.closest?.('#bal')) balAt(); };
app.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') touch(e); });
for (const t of ['pointermove', 'pointerdown']) app.addEventListener(t, e => { const b = e.target.closest?.('#bal'); if (!b) return; const r = b.getBoundingClientRect(); balAt(Math.max(0, Math.min(bal.run.length - 1, Math.round((e.clientX - r.left) / r.width * (bal.run.length - 1))))); });

// ---------- nhập và sửa ----------
/* Một form cho mọi loại. x rỗng là thêm mới; seed giữ lại tên và số tiền khi đổi loại giữa chừng. */
function form(k, x, seed = {}) { (k === 'lend' || k === 'borrow' ? loanForm : lineForm)(k, x, seed); }
const money = (name, v) => `<input name="${name}" class="n" style="text-align:left" inputmode="numeric" value="${v ? dot(v) : ''}">`;
const opt = (name, val, xs) => `<select name="${name}">${xs.map(([v, t]) => `<option value="${v}"${v === val ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
function sheet(k, x, name, fields) {
  dlg.innerHTML = `<form class="form" method="dialog"><h2 class="full" tabindex="-1" autofocus>${x ? 'Sửa ' + esc(name) : 'Thêm khoản mới'}</h2>
${x ? '' : `<div class="full kinds" role="group" aria-label="Loại">${Object.entries(KINDS).map(([v, t]) => `<button type="button" class="pill quiet" data-kind="${v}" aria-pressed="${v === k}">${t}</button>`).join('')}</div>`}
${fields}<p class="full note" aria-live="polite"></p>
<div class="full top" style="align-items:center"><div class="acts"><button class="pill on" value="ok">Lưu</button><button type="button" class="pill quiet" data-x>Huỷ</button></div>${x ? '<button type="button" class="link" data-del>Xoá khoản này</button>' : ''}</div></form>`;
  const f = $('form', dlg);
  $$('[data-kind]', f).forEach(b => { b.onclick = () => form(b.dataset.kind, null, { name: f.elements.cat.value, amount: Math.max(0, num(f.elements.principal.value)) }); });
  $('[data-x]', f).onclick = () => dlg.close();
  const del = $('[data-del]', f); if (del) del.onclick = () => { dlg.close(); drop(k === 'lend' || k === 'borrow' ? 'loans' : k, x.id); };
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0; if (!phone.matches && !x) f.elements.cat.focus();
  return f;
}
const keep = (key, x, isNew, name) => commit(put(key, isNew ? [...lists[key](S), x] : lists[key](S).map(z => z.id === x.id ? x : z)), isNew ? 'Đã thêm ' + name : '');
function lineForm(k, x, seed) {
  const pay = k === 'incomes', m = M.ks[sel], v = x || { label: seed.name || '', amount: seed.amount || 0, from: pay ? null : m, until: pay ? null : m, day: pay ? 1 : undefined, kind: 'pay' };
  const f = sheet(k, x, v.label, `<label>Tên khoản<input name="cat" value="${esc(v.label)}" maxlength="80" required></label><label>Số tiền${money('principal', v.amount)}</label>
<label>Lặp lại<select name="when">${whenOpts(v)}</select></label><label>${pay ? 'Ngày nhận' : 'Ngày trả (bỏ trống là rải đều cả tháng)'}<input name="day" class="n" style="text-align:left" inputmode="numeric" value="${v.day || ''}"></label>
${pay ? `<label class="full">Loại${opt('kind', v.kind, [['pay', 'Lương'], ['gain', 'Tiền lãi']])}</label>` : ''}`);
  f.addEventListener('submit', e => {
    const g = n => f.elements[n].value, amount = Math.max(0, num(g('principal'))), day = Math.min(31, Math.max(0, num(g('day')))), bad = !g('cat').trim() ? 'Nhập tên khoản.' : !amount ? 'Nhập số tiền.' : pay && !day ? 'Nhập ngày nhận tiền.' : '';
    if (bad) { e.preventDefault(); $('.note', f).textContent = bad; $('.note', f).classList.add('err'); return; }
    kind = k; keep(k, { ...v, id: v.id || uid(), label: g('cat').trim(), amount, day: day || undefined, ...whenSet(g('when')), ...(pay ? { kind: g('kind') } : {}) }, !x, g('cat').trim());
  });
}
function loanForm(k, x, seed) {
  const isNew = !x, d = today(), at = n => { const t = shift(d.slice(0, 7), n) + d.slice(7); return dOK(t) ? t : t.slice(0, 8) + '28'; };
  const l = x || { dir: k, cat: seed.name || '', label: '', note: '', principal: seed.amount || 0, start: d, first: at(1), end: at(12), open: k === 'lend', mode: 'equal', basis: 'fixed', timing: 'periodic', rate: 0, unit: 'month', fixed: 0, disburse: true };
  const f = sheet(k, x, loanName(l), `<label>${k === 'lend' ? 'Ai vay' : 'Vay của ai'}<input name="cat" value="${esc(l.cat)}" maxlength="80" required></label><label>Số tiền gốc${money('principal', l.principal)}</label>
<label>Ngày vay${dateBox(l.start, `name="start" required`)}</label><label data-if="first">Kỳ trả đầu tiên${dateBox(l.first, `name="first" required`)}</label>
<label>Trả gốc${opt('mode', l.open ? 'open' : l.mode, [['open', 'Chưa hẹn ngày'], ['equal', 'Chia đều mỗi tháng'], ['bullet', 'Một lần ở kỳ cuối'], ['annuity', 'Góp đều cả gốc lẫn lãi']])}</label><label data-if="end">Kỳ cuối${dateBox(l.end, `name="end"`)}</label>
<label>Cách tính lãi${opt('basis', l.basis, [['none', 'Không lãi'], ['fixed', 'Số tiền cố định mỗi tháng'], ['dates', 'Nhiều ngày trong tháng'], ['reducing', '% trên số còn nợ'], ['flat', '% trên gốc ban đầu'], ['total', 'Tổng lãi cả khoản']])}</label>
<label data-if="fixed"><span></span>${money('fixed', l.fixed)}</label><label data-if="rate">Lãi suất (%)<input name="rate" inputmode="decimal" value="${String(l.rate || '').replace('.', ',')}"></label><label data-if="rate">Tính theo${opt('unit', l.unit, [['month', 'Tháng'], ['year', 'Năm']])}</label>
<div class="full dues" data-if="dues"></div>
<label data-if="timing">Trả lãi${opt('timing', l.timing, [['periodic', 'Mỗi kỳ'], ['upfront', 'Trả trước hết'], ['end', 'Một lần ở kỳ cuối']])}</label>
<label>Nội dung<input name="label" value="${esc(l.label)}" maxlength="80" placeholder="Không bắt buộc"></label><label>Ghi chú<input name="note" value="${esc(l.note)}" maxlength="80" placeholder="Không bắt buộc"></label>
<label class="tick full"><input type="checkbox" name="disburse"${l.disburse ? ' checked' : ''}>${k === 'lend' ? 'Trừ tiền này khỏi số dư vào ngày vay' : 'Cộng tiền này vào số dư vào ngày vay (bỏ chọn nếu không nhận tiền mặt)'}</label>`);
  const box = $('.dues', f), got = () => $$('.due', box).map(e => ({ first: $('[type=date]', e).value, amount: Math.max(0, num($('.n', e).value)) }));
  const fill = xs => { box.innerHTML = `<span>Ngày trả đầu tiên</span><span>Tiền lãi mỗi tháng</span><span></span>${xs.map((d, i) => `<div class="due">${dateBox(d.first, `aria-label="Ngày trả đầu tiên, dòng ${i + 1}"`)}<input class="n" inputmode="numeric" value="${d.amount ? dot(d.amount) : ''}" aria-label="Tiền lãi, dòng ${i + 1}"><button type="button" class="x" data-cut="${i}" aria-label="Xoá dòng ${i + 1}"${xs.length < 2 ? ' disabled' : ''}>×</button></div>`).join('')}<button type="button" class="link" data-more>Thêm ngày</button>`; };
  fill(l.dues || [{ first: l.first, amount: l.fixed }]);
  box.addEventListener('click', e => { const c = e.target.closest('[data-cut]'), xs = got(); if (c) fill(xs.filter((_, i) => i !== +c.dataset.cut)); else if (e.target.closest('[data-more]')) { fill([...xs, { first: xs.at(-1).first, amount: 0 }]); $$('.due input', box).at(-2).focus(); } else return; look(); });
  const read = () => { const g = n => f.elements[n].value, dues = g('basis') === 'dates' ? got() : null; return { ...l, cat: g('cat'), label: g('label'), note: g('note'), principal: Math.max(0, num(g('principal'))), start: g('start'), first: dues ? dues.map(d => d.first).sort()[0] : g('first'), dues: dues || undefined, end: g('end') || g('first'), open: g('mode') === 'open', mode: g('mode') === 'open' ? 'bullet' : g('mode'), basis: g('basis'), timing: g('mode') === 'open' ? 'periodic' : g('timing'), rate: +g('rate').replace(',', '.') || 0, unit: g('unit'), fixed: Math.max(0, num(g('fixed'))), disburse: f.elements.disburse.checked }; };
  const wrong = x => !x.principal ? 'Nhập số tiền gốc.' : x.dues && !x.open ? 'Lãi nhiều ngày chỉ dùng khi trả gốc “Chưa hẹn ngày”.' : x.dues?.some(d => !dOK(d.first) || !d.amount) ? 'Mỗi dòng lãi cần đủ ngày và số tiền.' : !dOK(x.start) || !dOK(x.first) ? 'Nhập đủ ngày vay và kỳ trả đầu tiên.' : x.first < x.start ? 'Kỳ trả đầu tiên phải từ ngày vay trở đi.' : !x.open && x.end < x.first ? 'Kỳ cuối phải từ kỳ đầu trở đi.' : '';
  const look = () => {
    const x = read(), show = { first: !x.dues, dues: !!x.dues, end: !x.open, fixed: x.basis === 'fixed' || x.basis === 'total', rate: x.basis === 'flat' || x.basis === 'reducing', timing: !x.open && x.basis !== 'none' && !x.dues };
    $$('[data-if]', f).forEach(e => { e.hidden = !show[e.dataset.if]; e.style.display = e.hidden ? 'none' : ''; }); $('[data-if=fixed] span', f).textContent = x.basis === 'total' ? 'Tổng tiền lãi' : 'Tiền lãi mỗi tháng';
    const bad = wrong(x), rows = bad ? [] : schedule(fixLoan(x)).rows, r = rows.find(r => r.date >= today()) || rows[0];
    $('.note', f).textContent = bad || (x.dues ? `Lãi ${x.dues.length} lần mỗi tháng, cộng ${dot(x.dues.reduce((a, d) => a + d.amount, 0))} đ. Kỳ tới ${dm(r.date)}: ${dot(r.pay)} đ.` : r ? `Kỳ tới ${dm(r.date)}: ${dot(r.pay)} đ, gồm gốc ${dot(r.principal)} và lãi ${dot(r.interest)}.${x.open ? '' : ` Tất cả ${rows.length} kỳ, tổng lãi ${dot(rows.reduce((a, r) => a + r.interest, 0))} đ.`}` : 'Chưa hẹn ngày trả gốc và không có lãi.'); $('.note', f).classList.toggle('err', !!bad && !isNew);
  };
  f.addEventListener('input', look); f.addEventListener('change', look); look();
  f.addEventListener('submit', e => { const x = read(); if (wrong(x)) { e.preventDefault(); $('.note', f).classList.add('err'); return; } const y = fixLoan({ ...x, id: l.id || uid() }); kind = y.dir; keep('loans', y, isNew, loanName(y)); });
}

dlg.addEventListener('close', () => render());
phone.addEventListener('change', () => render());
document.addEventListener('visibilitychange', () => { if (!document.hidden && drawn !== today() && !dlg.open) render(); });   // mở lại vào ngày hôm sau

// ---------- vào, ra ----------
function gate(err = '') {
  link?.stop(); link = null; S = null;
  app.innerHTML = `<div class="gate"><form id="login"><div><span class="brand">Flowsup</span><p class="mute">Theo dõi và điều khiển dòng tiền.</p></div><label>Email<input type="email" name="email" autocomplete="username" required></label><label>Mật khẩu<input type="password" name="password" autocomplete="current-password" required></label><p class="err" role="alert"${err ? '' : ' hidden'}>${esc(err)}</p><div class="acts"><button class="pill on">Đăng nhập</button><button type="button" class="pill quiet" data-act="demo">Xem thử</button></div></form>${mark}</div>`;
}
acts.demo = () => { demo = true; sel = null; tab = 'home'; S = sample(); render(); };
async function login(f) {
  const b = $('button', f), p = $('.err', f); b.disabled = true; p.hidden = true;
  try { await store.signIn(f.email.value.trim(), f.password.value); enter(); }
  catch (e) { p.textContent = e.auth ? 'Email hoặc mật khẩu chưa đúng.' : e.status === 429 ? 'Thử quá nhiều lần. Chờ vài phút rồi đăng nhập lại.' : 'Không kết nối được. Kiểm tra mạng rồi thử lại.'; p.hidden = false; b.disabled = false; }
}
function leave() { store.signOut(); sel = null; tab = 'home'; gate(); }
function enter() {
  demo = false;
  link = store.sync({
    status: setStatus,
    data: d => { const first = !S; S = d ? clean(d) : blank(); if (!d) { tab = 'raw'; say('Sổ đang trống. Nhập từ file hoặc tự thêm từng dòng.'); } if (first) sel = null; if (dlg.open) return; render(); },
    out: () => { store.expire(); if (dlg.open) dlg.close(); gate('Phiên đã hết hạn. Đăng nhập lại, thay đổi chưa lưu vẫn còn trên máy này.'); },
    clash: () => new Promise(done => {
      dlg.innerHTML = `<div class="form"><h2 class="full">Sổ vừa được sửa ở máy khác</h2><p class="full">Chỉ giữ được một bản. Bản còn lại sẽ bị ghi đè.</p><div class="full acts"><button type="button" class="pill on" data-c="cloud">Dùng bản mới trên mạng</button><button type="button" class="pill quiet" data-c="mine">Giữ bản ở máy này</button></div></div>`;
      dlg.oncancel = e => e.preventDefault(); $$('[data-c]', dlg).forEach(b => { b.onclick = () => { dlg.oncancel = null; dlg.close(); done(b.dataset.c); }; }); if (!dlg.open) dlg.showModal();
    }),
  });
  const mine = link.book();
  if (mine) { S = clean(mine); render(); } else app.innerHTML = '<div class="gate"><p class="mute">Đang mở sổ</p></div>';
  link.check().then(() => { if (!S) app.innerHTML = '<div class="gate"><div class="acts"><p>Chưa mở được sổ. Kiểm tra mạng.</p><button type="button" class="pill" data-act="retry">Thử lại</button></div></div>'; });
}
acts.retry = () => { link.stop(); enter(); };
store.session() ? enter() : gate();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
