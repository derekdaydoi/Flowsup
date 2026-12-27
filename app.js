import { activeIn, dim, dOK, today, schedule, shift } from './core.js';
import { blank, clean, sample, isOnce, fixLoan, uid } from './data.js';
import { model, flow, tiles, loanName, spendIn, bundle } from './model.js';
import * as store from './store.js';

const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const app = $('#app'), dlg = $('#dlg'), toast = $('#toast');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const dot = v => (v < 0 ? '−' : '') + String(Math.abs(Math.round(v))).replace(/\B(?=(\d{3})+$)/g, '.');
const f1 = v => { const r = Math.round(v / 1e5) / 10; return (r < 0 ? '−' : '') + dot(Math.trunc(Math.abs(r))) + (Math.abs(r) % 1 ? ',' + Math.round(Math.abs(r) % 1 * 10) : ''); };
const tr = v => f1(v) + ' tr', num = v => (/^\s*[-−]/.test(v) ? -1 : 1) * (+String(v).replace(/\D/g, '') || 0);
const pct = r => String(Math.round(r * 10) / 10).replace('.', ',') + '%', dm = d => d.slice(8) + '/' + d.slice(5, 7);
const PAY = ['#46536B', '#7A869C', '#A9B2C2'], GAIN = ['#173B94', '#3B6AD6', '#86ABF0', '#B5CDF7', '#D6E3FB'];
const FIX = ['#6A49C2', '#8B6BD9', '#A78DE3', '#C3B1EE', '#DCD1F6'], ONCE = ['#C98A00', '#E0A81E', '#EBC255', '#F3D88C', '#F8E8BD'];
const rateColor = r => r >= 8 ? '#173B94' : r >= 5.5 ? '#3B6AD6' : '#86ABF0';
const COLORS = { rate: rateColor, gain: '#1F5FE0', pay: '#46536B', debt: '#C2333B', fix: '#8B6BD9', once: '#E0A81E', left: '#1F9D57' };
const TABS = { home: ['Tổng quan', '<path d="M4 11l8-7 8 7v9H4z"/>'], loans: ['Khoản vay', '<path d="M5 20V10M12 20V4M19 20v-7"/>'], spend: ['Bóc tách', '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>'], raw: ['Dữ liệu', '<path d="M4 5h16v14H4zM4 10h16M10 10v9"/>'] };

let S = null, M = null, F = null, sel = null, tab = 'home', kind = 'lend', demo = false, link = null, status = ['', false], before = null;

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
const mini = (vals, on, off) => { if (!vals.some(Boolean)) return ''; const t = Math.max(1, ...vals.map(Math.abs)); return `<div class="mini" aria-hidden="true">${vals.map((v, k) => `<i style="height:${Math.max(3, Math.abs(v) / t * 44)}px;background:${v < 0 ? COLORS.debt : k === sel ? on : off}"></i>`).join('')}</div>`; };
const stat = (label, val, sub, tone = '', more = '') => `<div class="card stat ${tone}"><span>${label}</span><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}${more}</div>`;
const mark = '<footer>© Copyright derekdaydoi</footer>';
const pts = ps => 'M' + ps.map(p => p.map(z => +z.toFixed(2)).join(' ')).join(' L');
const T = k => 'T' + +M.ks[k].slice(5), month = () => 'tháng ' + +M.ks[sel].slice(5);
const pickM = (k, more = '') => `type="button" data-act="month" data-v="${k}" aria-pressed="${k === sel}"${more}`;
const field = (key, id, name, val, cls = '', more = '') => `<input data-k="${key}|${id}|${name}" data-edit value="${esc(val)}" class="${cls}" ${/n/.test(cls) ? 'inputmode="numeric"' : ''} ${more}>`;

function home() {
  const c = M.months[sel], ms = M.months;
  F = flow(M, sel, 400, COLORS);
  const lab = xs => `<div style="height:${F.H}px">${xs.map(x => `<span class="ghost" aria-hidden="true"><span class="nm">${esc(x.n)}</span> <b>${f1(x.a)}</b></span>`).join('')}${xs.map(x => `<button type="button" data-f="${esc(x.id)}" style="top:${x.mid}px" title="${esc(x.n)}"><span class="nm">${esc(x.n)}</span> <b>${f1(x.a)}</b></button>`).join('')}</div>`;
  const rect = (x, n) => `<rect x="${x}" y="${n.y}" width="1.4" height="${Math.max(1, n.h)}" fill="${n.c}"/>`;
  const grad = [['b', COLORS.gain], ['i', COLORS.pay], ['x', COLORS.debt]].flatMap(([s, a]) => [['r', COLORS.debt], ['v', COLORS.fix], ['a', COLORS.once], ['g', COLORS.left]].map(([t, b]) => `<linearGradient id="g${s}${t}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`)).join('');
  const river = F.links.length ? `<div class="river" id="river">${lab(F.src)}<div><svg viewBox="0 0 100 ${F.H}" preserveAspectRatio="none" style="height:${F.H}px" role="img" aria-label="Lãi thu ${tr(c.gain)}, lương ${tr(c.pay)}, trả nợ ${tr(c.debt)}, chi phí ${tr(c.fix + c.once)}, để tiêu ${tr(c.left)}"><defs>${grad}</defs>
${F.links.map((k, i) => `<path d="${k.d}" fill="${k.fill}" opacity="${k.o}" data-l="${i}"/>`).join('')}${F.src.map(n => rect(0, n)).join('')}${F.hub ? rect(41.3, F.hub) : ''}${F.dst.map(n => rect(98.6, n)).join('')}</svg>
${F.hub ? `<button type="button" class="hub" data-f="hub" style="top:${F.hub.y}px"><span>Lãi thu</span> <b>${f1(F.hub.a)}</b></button>` : ''}</div>${lab(F.dst)}</div>` : '<svg class="ghostflow" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Chưa có khoản nào"><path d="M0 0C50 0 50 0 100 0V30C50 30 50 42 0 42ZM0 46C50 46 50 36 100 36V64C50 64 50 72 0 72ZM0 76C50 76 50 70 100 70V100H0Z"/></svg>';
  return `<div class="page"><div class="stats">
${stat('Gap', (c.gap < 0 ? 'Dư ' : '') + tr(Math.abs(c.gap)), '', c.gap < 0 ? 'left' : 'gain', mini(ms.map(x => Math.max(0, x.gap)), '#1F5FE0', '#A9C4F6'))}
${stat('Cắn vào lương', tr(c.bite), '', c.net < 0 ? 'debt' : '', mini(ms.map(x => x.bite), '#C2333B', '#EBAAA6'))}
${stat('Thực sự để tiêu', tr(c.left), '', c.left < 0 ? 'debt' : 'left', mini(ms.map(x => x.left), '#1F9D57', '#9BD3B1'))}</div>
<section class="card flow"><div class="top"><h2>Dòng chảy tiền ${month()}</h2><div class="swap">${keys([COLORS.gain, 'Lãi thu'], [COLORS.pay, 'Lương'], [COLORS.debt, 'Nợ'], [COLORS.fix, 'Cố định'], [COLORS.once, 'Bất ngờ'], [COLORS.left, 'Để tiêu'])}<p id="flowNote" aria-live="polite"></p></div></div>${river}</section>
<div class="row">${balance(c)}${gapChart(ms)}</div></div>`;
}
function flowNote(id, i) {
  const share = a => `${Math.round(a / Math.max(1, F.total) * 100)}% tiền vào tháng này`;
  if (i !== undefined) { const k = F.links[i]; return esc(`${k.s.n} sang ${k.t.n}: ${tr(k.a)}, ${share(k.a)}`); }
  const n = id && [...F.src, ...F.dst, F.hub].find(x => x?.id === id);
  if (n) return esc(`${n.n}: ${tr(n.a)}, ${share(n.a)}${n.more ? '. Gồm ' + n.more.map(x => x.n + ' ' + f1(x.a)).join(', ') : ''}`);
  return '';
}
function heat(id, i) {
  const r = $('#river'); if (!r) return;
  const hit = F.links.map((k, j) => i !== undefined ? j === i : k.s.id === id || k.t.id === id), any = (id !== undefined || i !== undefined) && hit.some(Boolean);
  $$('path', r).forEach((p, j) => p.setAttribute('opacity', any ? hit[j] ? 0.9 : 0.1 : F.links[j].o));
  $$('button', r).forEach(b => { b.style.opacity = any && !F.links.some((k, j) => hit[j] && (k.s.id === b.dataset.f || k.t.id === b.dataset.f)) ? 0.35 : 1; });
  const note = $('#flowNote'); note.innerHTML = any ? flowNote(id, i) : ''; note.parentElement.classList.toggle('on', any);
}

let bal = null;
function balance(c) {
  const run = c.days, hi = Math.max(1, S.safe * 1.2, ...run.map(x => x.v)) * 1.08, lo = Math.min(0, ...run.map(x => x.v)) * 1.05;
  const Y = z => 210 - (z - lo) / (hi - lo) * 200, X = i => run.length > 1 ? i / (run.length - 1) * 100 : 50, p = run.map((x, i) => [X(i), Y(x.v)]), s = Y(S.safe), zero = Y(0), R = run.length - 1;
  bal = { run, X, Y, low: run.findIndex(x => x.d === c.low.day), late: c.lateLow };
  const step = run.length > 12 ? 5 : 3, ticks = run.map((x, i) => [x.d, X(i)]).filter(([d], i) => run.length > 12 ? d === run[0].d && d % step < 3 || d % step === 0 : i % step === 0);
  const n = M.now;
  return `<section class="card w3"><h2>Số dư từng ngày</h2>
<div class="fields"><label>Đang có${field('now', '', 'amount', dot(n.amount), 'n')}</label><label>Đầu ngày<input type="date" data-k="now||date" data-edit value="${n.date}"></label><label>Ngưỡng an toàn${field('set', '', 'safe', dot(S.safe), 'n')}</label><label>Về trễ (ngày)${field('set', '', 'delay', S.delay, 'n')}</label></div>
<p class="note" id="balNote" aria-live="polite">${balNote()}</p>
<div class="plot" id="bal"><svg viewBox="0 0 100 220" preserveAspectRatio="none" role="img" aria-label="Số dư ${month()}: thấp nhất ngày ${c.low.day} là ${tr(c.low.end)}, cuối tháng ${tr(c.end)}"><defs><linearGradient id="gBal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F9D57" stop-opacity=".34"/><stop offset="1" stop-color="#1F9D57" stop-opacity=".04"/></linearGradient></defs>
<path d="${pts([...p, [X(R), zero], [X(0), zero]])} Z" fill="url(#gBal)"/><path d="${pts([...p.map(q => [q[0], Math.max(q[1], s)]), [X(R), s], [X(0), s]])} Z" fill="#C2333B" opacity=".32"/>
<path class="thin" d="M0 ${s} L100 ${s}" stroke="#C2333B" stroke-width="1.5" stroke-dasharray="4 4"/><path class="thin" d="${pts(p.length > 1 ? p : [[0, p[0][1]], [100, p[0][1]]])}" stroke="#17733F" stroke-width="2" stroke-linejoin="round"/></svg><i class="hair" hidden></i><i class="dot"></i></div>
<div class="ticks" aria-hidden="true">${ticks.map(([d, x]) => `<span style="left:${x}%">${d}</span>`).join('')}</div></section>`;
}
function balNote(i) {
  const at = bal.run[i ?? bal.low], bad = bal.run.filter(x => x.v < S.safe).length;
  if (i !== undefined) return `Ngày ${at.d}: còn ${tr(at.v)}${at.a ? ', về ' + f1(at.a) : ''}${at.b ? ', trả ' + f1(at.b) : ''}`;
  return `Thấp nhất ngày ${at.d}: ${tr(at.v)}${bad ? `. ${bad} ngày dưới ngưỡng.` : '.'}${S.delay && Math.abs(bal.late.end - at.v) >= 5e4 ? ` Nếu tiền về trễ ${S.delay} ngày: ${tr(bal.late.end)}.` : ''}`;
}
function balAt(i) {
  const box = $('#bal'); if (!box) return;
  const j = i ?? bal.low, x = bal.run[j], d = $('.dot', box), h = $('.hair', box);
  d.style.cssText = `left:${bal.X(j)}%;top:${bal.Y(x.v)}px;${x.v < S.safe ? 'background:var(--debt)' : ''}`; h.style.left = bal.X(j) + '%'; h.hidden = i === undefined;
  $('#balNote').textContent = balNote(i);
}
function gapChart(ms) {
  const hi = Math.max(1, ...ms.map(x => Math.max(x.owe, x.have))), lo = Math.min(...ms.map(x => Math.min(x.owe, x.have))), G = z => 28 + (hi - z) / Math.max(1, hi - lo) * 220, X = k => (k + 0.5) / 7 * 100;
  const a = ms.map((x, k) => [X(k), G(x.owe)]), b = ms.map((x, k) => [X(k), G(x.have)]);
  return `<section class="card w2"><h2>Gap cuối mỗi tháng (triệu)</h2>${keys([COLORS.debt, 'Tôi nợ', 1], [COLORS.gain, 'Cho vay + tiền mặt', 1])}
<div class="gap"><svg viewBox="0 0 100 280" preserveAspectRatio="none" aria-hidden="true"><path d="${pts([...a, ...[...b].reverse()])} Z" fill="#E7DDF0"/><path class="thin" d="${pts(a)}" stroke="#C2333B" stroke-width="2"/><path class="thin" d="${pts(b)}" stroke="#1F5FE0" stroke-width="2"/></svg>
${ms.map((x, k) => { const up = x.owe >= x.have, y1 = G(Math.max(x.owe, x.have)), y2 = G(Math.min(x.owe, x.have)), left = x.gap < 0; return `<button ${pickM(k)} aria-label="${T(k)}: nợ ${tr(x.owe)}, cho vay và tiền mặt ${tr(x.have)}, ${left ? 'dư' : 'gap'} ${tr(Math.abs(x.gap))}" style="left:${k / 7 * 100}%">${k === sel ? `<i style="top:${G(x.owe)}px;background:${COLORS.debt}"></i><i style="top:${G(x.have)}px;background:${COLORS.gain}"></i><span style="top:${y1 - 28}px">${f1(up ? x.owe : x.have)}</span><span style="top:${y2 + 8}px">${f1(up ? x.have : x.owe)}</span>` : ""}<span class="t">${T(k)}</span><span class="g${left ? ' ok' : ''}">${left ? '+' : ''}${f1(Math.abs(x.gap))}</span></button>`; }).join('')}</div></section>`;
}

function loansPage() {
  const c = M.months[sel], cap = Math.max(1, ...M.months.map(x => Math.max(x.end, x.keep)));
  const seg = (v, cls) => v > 0 ? `<i class="${cls}" style="height:${v / cap * 190}px">${v / cap * 190 >= 18 ? f1(v) : ''}</i>` : '', gapMove = x => `Gap ${x.cut < 0 ? 'nới thêm' : 'hẹp lại'} ${tr(Math.abs(x.cut))}`;
  const say1 = x => `có ${tr(x.end)}, ${x.spare < 0 ? `cần ${tr(x.keep)}, thiếu ${tr(-x.spare)}` : `giữ lại ${tr(x.keep)}, dư ${tr(x.spare)}`}. ${gapMove(x)}.`;
  const cols = M.months.map((x, k) => `<button ${pickM(k)} aria-label="Cuối ${T(k)}: ${say1(x)}"><b>${f1(x.end)}</b><span class="stack">${seg(-x.spare, 'lack')}${seg(Math.min(x.spare, x.end), 'spare')}${seg(Math.min(x.end, x.keep), 'keep')}</span><span class="t">${T(k)}</span><span class="move${x.cut < 0 ? ' bad' : ''}">${x.cut < 0 ? '+' : '−'}${f1(Math.abs(x.cut))}</span></button>`).join('');
  const box = tiles([...M.lend.map(x => ({ n: x.name, a: x.I[sel], r: x.rate })), ...c.gains.map(g => ({ n: g.label, a: g.amount, r: 0 }))]), small = t => t.w * t.h < 300, tiny = box.filter(small);
  const who = new Map(); for (const x of M.borrow) { const w = who.get(x.l.cat) || { p: 0, e: 0 }; w.p += x.P[0]; w.e += x.P[6]; who.set(x.l.cat, w); }
  const owes = [...who].filter(([, w]) => w.p || w.e).sort((a, b) => b[1].p - a[1].p), top = Math.max(1, ...owes.map(([, w]) => Math.max(w.p, w.e))), end = 'tháng ' + +M.ks[6].slice(5);
  return `<div class="page"><div class="stats">${stat('Đang cho vay', tr(c.lent), M.lend.filter(x => x.P[sel]).length + ' khoản, vốn đang nằm ngoài')}${stat('Lãi thu ' + month(), tr(c.gain), 'Chưa tính tiền gốc trả về', 'gain')}${stat('Trả nợ ' + month(), tr(c.debt), `Lãi ${tr(c.interest)}, gốc ${tr(c.principal)}`, 'debt')}</div>
<section class="card"><div class="top"><h2>Tiền còn lại cuối mỗi tháng (triệu)</h2>${keys(['#B9BFC9', 'Cần giữ lại'], ['#5CBF87', 'Dư ra'], ['#F0B4B0', 'Còn thiếu'])}</div><p class="note">Cuối ${month()} ${say1(c)}</p><div class="cols state">${cols}</div><p class="mute">Hàng dưới: Gap thay đổi trong tháng</p></section>
<div class="row"><section class="card w1"><div><h2>Khoản nào đẻ ra tiền ${month()}</h2><p class="mute">Ô càng to, lãi càng nhiều. Màu càng đậm, lãi suất càng cao.${tiny.length ? ' Ô nhỏ nhất: ' + tiny.map(t => esc(t.n) + ' (' + f1(t.a) + ')').join(', ') + '.' : ''}</p></div>
${keys(['#86ABF0', 'Dưới 5,5%'], ['#3B6AD6', '5,5–8%'], ['#173B94', 'Từ 8% một tháng'])}
${box.length ? `<div class="tiles">${box.map(t => { const s = small(t); return `<div title="${esc(t.n)}: lãi ${tr(t.a)}${t.r ? ', ' + pct(t.r) + ' một tháng' : ''}" style="left:${t.x}%;top:${t.y}%;width:${t.w}%;height:${t.h}%"><div style="padding:${s ? 0 : '8px 10px'};background:${rateColor(t.r)};color:${t.r >= 5.5 ? '#FFF' : '#111'}">${s ? '' : `${esc(t.n)}<b style="font-size:${t.w * t.h > 1500 ? 26 : 16}px">${f1(t.a)}</b>${t.r && t.w * t.h > 700 ? pct(t.r) : ''}`}</div></div>`; }).join('')}</div>` : `<p class="empty">Chưa có khoản nào trả lãi ${month()}.</p>`}</section>
<section class="card w1"><div><h2>Đang nợ ai (triệu)</h2><p class="mute">Phần nhạt là gốc trả xong từ giờ tới hết ${end}.</p></div>${keys([COLORS.debt, 'Còn nợ hết ' + end], ['#F0B4B0', 'Sẽ trả xong'])}
${owes.length ? `<div class="owe">${owes.map(([n, w]) => `<span title="${esc(n)}">${esc(n)}</span><span class="bar"><i style="width:${w.e / top * 100}%;background:${COLORS.debt}"></i><i style="width:${Math.max(0, w.p - w.e) / top * 100}%;background:#F0B4B0"></i></span><b>${f1(w.p)}</b>`).join('')}</div>` : '<p class="empty">Không nợ ai.</p>'}</section></div></div>`;
}

/* Bóc tách: tiền vào và tiền ra của tháng, mỗi bên một vòng tròn và hai danh sách. */
function splitPage() {
  const c = M.months[sel], big = (a, b) => b.amount - a.amount;
  const side = (title, note, aria, parts, legend, stack) => {
    const total = parts.reduce((s, p) => s + p.amount, 0), cap = Math.max(1, ...M.months.map(x => stack(x).reduce((s, [v]) => s + v, 0))); let turn = 0;
    const arcs = parts.filter(p => p.amount).map(p => { const f = p.amount / total * 100, d = Math.max(0.1, f < 100 ? f - 0.8 : f), r = `<circle cx="50" cy="50" r="41" fill="none" stroke="${p.c}" stroke-width="15" pathLength="100" stroke-dasharray="${d} ${100 - d}" stroke-dashoffset="${-turn}"/>`; turn += f; return r; }).join('');
    return `<section class="card" style="flex:1 1 240px"><h2>${title} ${month()}</h2><div class="ring"><svg viewBox="0 0 100 100" role="img" aria-label="${aria}"><circle cx="50" cy="50" r="41" fill="none" stroke="#EBEBEB" stroke-width="15"/>${arcs}</svg><b>${tr(total)}</b></div>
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

const phone = matchMedia('(max-width:760px)');
const mk = k => 'T' + +k.slice(5) + '/' + k.slice(2, 4), whenText = x => isOnce(x) ? 'Chỉ ' + mk(x.from) : !x.from && !x.until ? 'Mỗi tháng' : (x.from ? 'Từ ' + mk(x.from) : '') + (x.until ? ' tới ' + mk(x.until) : '');
const whenOpts = x => { const own = isOnce(x) ? x.from : !x.from && !x.until ? '' : 'keep', ks = own && own !== 'keep' && !M.ks.includes(own) ? [own, ...M.ks] : M.ks; return `<option value="">Mỗi tháng</option>${own === 'keep' ? `<option value="keep" selected>${whenText(x)}</option>` : ''}${ks.map(k => `<option value="${k}"${k === own ? ' selected' : ''}>Chỉ ${mk(k)}</option>`).join('')}`; };
const whenSet = v => v === 'keep' ? {} : { from: v || null, until: v || null };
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
    body = phone.matches ? list(xs.map(({ l, name, I, G, P, key, all, sub }) => [key || 'loans|' + l.id, key ? `${name} (${all.length} khoản)` : name, I[sel] + G[sel] ? `${L ? 'Thu' : 'Trả'} ${dot(I[sel] + G[sel])} ngày ${+l.first.slice(8)}` : `Không ${L ? 'thu' : 'trả'} trong ${month()}`, P[sel], { key, sub }])) : table([['Tên', '36%'], [L ? 'Đang cho vay' : 'Còn nợ', '20%', 1], [(L ? 'Thu ' : 'Trả ') + month(), '20%', 1], ['Ngày', '10%', 1], ['', '14%']], xs.map(({ l, name, I, G, P, key, all, sub }) => key ? [`<span>${esc(name)}</span>`, `<span>${dot(P[sel])}</span>`, `<span>${dot(I[sel] + G[sel])}</span>`, `<span>${+l.first.slice(8)}</span>`,
      `<button type="button" class="link" data-act="bundle" data-v="${esc(key)}" aria-expanded="${opened.has(key)}" aria-label="${all.length} khoản trong ${esc(name)}">${all.length} khoản</button>`] : Object.assign([
      field('loans', l.id, 'cat', l.cat, '', `aria-label="Tên ${esc(name)}" title="${esc(name)}"`),
      l.open ? field('loans', l.id, 'principal', dot(l.principal), 'n', `aria-label="Số tiền ${esc(name)}"`) : `<span>${dot(P[sel])}</span>`,
      l.open && l.basis === 'fixed' && I[sel] === l.fixed ? field('loans', l.id, 'fixed', dot(l.fixed), 'n', `aria-label="Lãi mỗi tháng ${esc(name)}"`) : `<span>${dot(I[sel] + G[sel])}</span>`,
      field('loans', l.id, 'day', +l.first.slice(8), 'n', `aria-label="Ngày trả ${esc(name)}"`),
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
function render() {
  if (!S) return;
  M = model(S);
  if (sel === null || sel > 6) sel = Math.max(0, M.ks.indexOf(today().slice(0, 7)));
  const act = document.activeElement?.dataset?.k, page = { home, loans: loansPage, spend: splitPage, raw: rawPage }[tab]();
  app.innerHTML = `<div class="shell"><aside class="side"><div><span class="brand">Flowsup</span><nav aria-label="Trang">${Object.entries(TABS).map(([k, [t, p]]) => `<button type="button" data-act="tab" data-v="${k}"${k === tab ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>${t}</button>`).join('')}</nav><span class="sync${status[1] ? ' bad' : ''}" role="status">${demo ? 'Bản xem thử' : status[0]}</span></div></aside>
<main><header><h1>${TABS[tab][0]}</h1><button type="button" class="pill on" data-act="add">Thêm</button>${tab !== 'raw' || kind === 'lend' || kind === 'borrow' ? `<div class="months" role="group" aria-label="Chọn tháng">${M.ks.map((k, i) => `<button ${pickM(i)}>${T(i)}</button>`).join('')}</div>` : ''}</header>${page}${mark}</main></div>`;
  if (tab === 'home') balAt();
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
app.addEventListener('change', e => { const el = e.target; if (el.dataset.edit !== undefined) later(() => change(el)); });
app.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.edit !== undefined) e.target.blur(); });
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
  bundle: v => { opened.delete(v) || opened.add(v); render(); $(`[data-act=bundle][data-v="${CSS.escape(v)}"]`)?.focus({ preventScroll: true }); },
  add: v => form(v || (tab === 'raw' ? kind : tab === 'loans' ? 'lend' : 'spend')),
  export: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: 'flowsup', data: S }, null, 2)], { type: 'application/json' })); a.download = `flowsup-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); },
  import: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { try { const s = clean(JSON.parse(await i.files[0].text())); sel = null; commit(s, `Đã nhập ${s.loans.length} khoản vay, ${s.living.items.length} chi phí`); } catch (e) { say(e instanceof SyntaxError ? 'Không đọc được file này.' : e.message); } }; i.click(); },
  out: () => { if (demo) { demo = false; S = null; return gate(); } if (link.pending() && !confirm('Có thay đổi chưa kịp lưu lên mạng. Vẫn đăng xuất và bỏ thay đổi đó?')) return; leave(); },
};
app.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) return acts[b.dataset.act](b.dataset.v); touch(e); });
function touch(e) { const p = e.target.closest?.('#river [data-l], #river [data-f]'); if (p) p.dataset.l ? heat(undefined, +p.dataset.l) : heat(p.dataset.f); else if (!e.target.closest?.('#bal')) { heat(); balAt(); } }
app.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') touch(e); });
app.addEventListener('focusin', e => { if (e.target.dataset?.f) heat(e.target.dataset.f); });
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
<label>Ngày vay<input type="date" name="start" value="${l.start}" required></label><label>Kỳ trả đầu tiên<input type="date" name="first" value="${l.first}" required></label>
<label>Trả gốc${opt('mode', l.open ? 'open' : l.mode, [['open', 'Chưa hẹn ngày'], ['equal', 'Chia đều mỗi tháng'], ['bullet', 'Một lần ở kỳ cuối'], ['annuity', 'Góp đều cả gốc lẫn lãi']])}</label><label data-if="end">Kỳ cuối<input type="date" name="end" value="${l.end}"></label>
<label>Cách tính lãi${opt('basis', l.basis, [['none', 'Không lãi'], ['fixed', 'Số tiền cố định mỗi tháng'], ['reducing', '% trên số còn nợ'], ['flat', '% trên gốc ban đầu'], ['total', 'Tổng lãi cả khoản']])}</label>
<label data-if="fixed"><span></span>${money('fixed', l.fixed)}</label><label data-if="rate">Lãi suất (%)<input name="rate" inputmode="decimal" value="${String(l.rate || '').replace('.', ',')}"></label><label data-if="rate">Tính theo${opt('unit', l.unit, [['month', 'Tháng'], ['year', 'Năm']])}</label>
<label data-if="timing">Trả lãi${opt('timing', l.timing, [['periodic', 'Mỗi kỳ'], ['upfront', 'Trả trước hết'], ['end', 'Một lần ở kỳ cuối']])}</label>
<label>Nội dung<input name="label" value="${esc(l.label)}" maxlength="80" placeholder="Không bắt buộc"></label><label>Ghi chú<input name="note" value="${esc(l.note)}" maxlength="80" placeholder="Không bắt buộc"></label>
<label class="tick full"><input type="checkbox" name="disburse"${l.disburse ? ' checked' : ''}>${k === 'lend' ? 'Trừ tiền này khỏi số dư vào ngày vay' : 'Cộng tiền này vào số dư vào ngày vay (bỏ chọn nếu không nhận tiền mặt)'}</label>`);
  const read = () => { const g = n => f.elements[n].value; return { ...l, cat: g('cat'), label: g('label'), note: g('note'), principal: Math.max(0, num(g('principal'))), start: g('start'), first: g('first'), end: g('end') || g('first'), open: g('mode') === 'open', mode: g('mode') === 'open' ? 'bullet' : g('mode'), basis: g('basis'), timing: g('mode') === 'open' ? 'periodic' : g('timing'), rate: +g('rate').replace(',', '.') || 0, unit: g('unit'), fixed: Math.max(0, num(g('fixed'))), disburse: f.elements.disburse.checked }; };
  const wrong = x => !x.principal ? 'Nhập số tiền gốc.' : !dOK(x.start) || !dOK(x.first) ? 'Nhập đủ ngày vay và kỳ trả đầu tiên.' : x.first < x.start ? 'Kỳ trả đầu tiên phải từ ngày vay trở đi.' : !x.open && x.end < x.first ? 'Kỳ cuối phải từ kỳ đầu trở đi.' : '';
  const look = () => {
    const x = read(), show = { end: !x.open, fixed: x.basis === 'fixed' || x.basis === 'total', rate: x.basis === 'flat' || x.basis === 'reducing', timing: !x.open && x.basis !== 'none' };
    $$('[data-if]', f).forEach(e => { e.hidden = !show[e.dataset.if]; e.style.display = e.hidden ? 'none' : ''; }); $('[data-if=fixed] span', f).textContent = x.basis === 'total' ? 'Tổng tiền lãi' : 'Tiền lãi mỗi tháng';
    const bad = wrong(x), rows = bad ? [] : schedule(fixLoan(x)).rows, r = rows.find(r => r.date >= today()) || rows[0];
    $('.note', f).textContent = bad || (r ? `Kỳ tới ${dm(r.date)}: ${dot(r.pay)} đ, gồm gốc ${dot(r.principal)} và lãi ${dot(r.interest)}.${x.open ? '' : ` Tất cả ${rows.length} kỳ, tổng lãi ${dot(rows.reduce((a, r) => a + r.interest, 0))} đ.`}` : 'Chưa hẹn ngày trả gốc và không có lãi.'); $('.note', f).classList.toggle('err', !!bad && !isNew);
  };
  f.addEventListener('input', look); f.addEventListener('change', look); look();
  f.addEventListener('submit', e => { const x = read(); if (wrong(x)) { e.preventDefault(); $('.note', f).classList.add('err'); return; } const y = fixLoan({ ...x, id: l.id || uid() }); kind = y.dir; keep('loans', y, isNew, loanName(y)); });
}

dlg.addEventListener('close', () => render());
phone.addEventListener('change', () => render());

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
