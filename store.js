/* Đăng nhập và đồng bộ với Supabase qua REST. Khoá bên dưới là khoá công khai; quyền đọc ghi do RLS ở database giữ. */
export const URL_ = 'https://kjojpwpqfptrqxbifodp.supabase.co', KEY = 'sb_publishable_sUDE49ADjzRC81RArht2eQ_vdgqevFk';
const AUTH = 'flowsup:auth', BOOK = 'flowsup:book';
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k);

export const session = () => read(AUTH);
const keep = j => { const s = { access: j.access_token, refresh: j.refresh_token, until: Date.now() + (j.expires_in - 60) * 1000, uid: j.user.id, email: j.user.email }; write(AUTH, s); return s; };
const slow = () => AbortSignal.timeout(20000);   // mạng treo thì bỏ cuộc để còn thử lại
/* So nội dung, bỏ qua thứ tự khoá vì jsonb tự xếp lại. */
const flat = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);
async function token(grant, body) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=${grant}`, { method: 'POST', signal: slow(), headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.msg || j.error_description || 'Lỗi ' + r.status), { status: r.status, auth: [400, 401, 403].includes(r.status) });
  return keep(j);
}
export async function signIn(email, password) {
  const old = read(BOOK), s = await token('password', { email, password });
  if (old && old.uid !== s.uid) write(BOOK, null);
  return s;
}
export function signOut() {
  const s = session();
  if (s) fetch(`${URL_}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + s.access } }).catch(() => {});
  write(AUTH, null); write(BOOK, null);
}
export const expire = () => write(AUTH, null);   // giữ sổ trên máy, kể cả phần chưa lưu, để đăng nhập lại là lưu tiếp
/* Hai tab cùng làm mới phiên sẽ huỷ của nhau, nên xếp hàng và đọc lại trước khi làm. */
const lock = f => navigator.locks ? navigator.locks.request('flowsup-auth', f) : f();
async function fresh(force) {
  const s = session();
  if (!s) throw Object.assign(new Error('Chưa đăng nhập'), { auth: true });
  if (!force && s.until > Date.now()) return s;
  return lock(() => { const n = session(); return n && n.access !== s.access && n.until > Date.now() ? n : token('refresh_token', { refresh_token: s.refresh }); });
}
async function rest(path, opt = {}, again) {
  const s = await fresh(again);
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...opt, signal: slow(), headers: { apikey: KEY, Authorization: 'Bearer ' + s.access, 'Content-Type': 'application/json', Prefer: 'return=representation' } });
  if (r.status === 401 && !again) return rest(path, opt, true);
  if (!r.ok) throw Object.assign(new Error('Máy chủ báo lỗi ' + r.status), { status: r.status });
  return r.json();
}

/* Sổ đang mở: { uid, data, version, dirty }. Luôn có một bản trên máy, nên mất mạng vẫn dùng và sửa được.
   on.status(chữ), on.data(sổ mới từ máy chủ), on.out() khi phiên hết hạn, on.clash() → 'cloud' | 'mine'. */
export function sync(on) {
  let book = read(BOOK), busy = false, timer = 0, edits = 0;
  const uid = session().uid;
  if (book?.uid !== uid) book = null;
  const fail = e => { if (e.auth || e.status === 401) on.out(); else on.status(e.status ? 'Chưa lưu được' : 'Chưa có mạng', true); };
  const pull = async () => (await rest('books?select=data,version'))[0] || null;
  const take = r => { book = { uid, data: r.data, version: r.version, dirty: false }; write(BOOK, book); on.data(book.data); };
  async function push() {
    if (busy || !book?.dirty) return;
    busy = true; const mark = edits, sent = book.data; on.status('Đang lưu');
    try {
      const body = JSON.stringify(book.version ? { data: book.data } : { data: book.data, user_id: uid });
      let row;
      if (book.version) row = (await rest(`books?user_id=eq.${uid}&version=eq.${book.version}&select=version`, { method: 'PATCH', body }))[0];
      else row = await rest('books?select=version', { method: 'POST', body }).then(r => r[0], e => { if (e.status !== 409) throw e; });
      if (row) { book.version = row.version; book.dirty = edits !== mark; write(BOOK, book); on.status(book.dirty ? 'Đang lưu' : 'Đã lưu'); }
      else {
        const r = await pull();
        if (!r) { book.version = 0; }
        else if (flat(r.data) === flat(sent)) { book.version = r.version; book.dirty = edits !== mark; write(BOOK, book); on.status(book.dirty ? 'Đang lưu' : 'Đã lưu'); }   // lần trước đã lưu tới nơi, chỉ mất câu trả lời
        else if (await on.clash() === 'cloud') { take(r); on.status('Đã lưu'); }
        else { book.version = r.version; write(BOOK, book); }
      }
      busy = false;
      if (book.dirty) return push();
    } catch (e) { busy = false; fail(e); }
  }
  async function check() {
    if (busy) return;
    if (book?.dirty) return push();
    busy = true; const mark = edits;
    try {
      const r = await pull();
      if (edits === mark) { if (r && r.version !== book?.version) take(r); else if (!r && !book) on.data(null); on.status('Đã lưu'); }
    } catch (e) { fail(e); } finally { busy = false; }
    if (book?.dirty) push();
  }
  const seen = () => { if (document.visibilityState === 'visible') check(); };
  addEventListener('online', check); document.addEventListener('visibilitychange', seen);
  return {
    book: () => book?.data || null, check,
    save(data) { edits++; book = { uid, data, version: book?.version || 0, dirty: true }; write(BOOK, book); on.status('Đang lưu'); clearTimeout(timer); timer = setTimeout(push, 700); },
    stop() { clearTimeout(timer); removeEventListener('online', check); document.removeEventListener('visibilitychange', seen); },
    pending: () => !!book?.dirty,
  };
}
