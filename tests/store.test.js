import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.document = { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' };
let row = null, online = true, expired = false, dead = false;
const reply = (status, j) => ({ ok: status < 300, status, json: async () => j });
globalThis.fetch = async (url, o = {}) => {
  if (!online) throw new TypeError('Failed to fetch');
  if (url.includes('/auth/v1/token')) { if (dead) return reply(400, {}); expired = false; return reply(200, { access_token: 'a' + Math.random(), refresh_token: 'r', expires_in: 3600, user: { id: 'u1', email: 'a@b.c' } }); }
  if (expired) return reply(401, {});
  const body = o.body && JSON.parse(o.body);
  if (o.method === 'POST') { if (row) return reply(409, {}); row = { data: body.data, version: 1 }; return reply(201, [{ version: 1 }]); }
  if (o.method === 'PATCH') { const v = +url.match(/version=eq\.(\d+)/)[1]; if (!row || row.version !== v) return reply(200, []); row = { data: body.data, version: v + 1 }; return reply(200, [{ version: v + 1 }]); }
  return reply(200, row ? [structuredClone(row)] : []);
};
const { signIn, sync, session } = await import('../store.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const open = async (clash = 'cloud') => { const log = { got: undefined, out: 0, asked: 0, st: '' }; const s = sync({ status: t => { log.st = t; }, data: d => { log.got = d; }, out: () => { log.out++; }, clash: async () => { log.asked++; return clash; } }); await s.check(); return [s, log]; };
await signIn('a@b.c', 'x');

test('lần đầu trống, sửa là tạo sổ, sửa tiếp là tăng bản', async () => {
  const [s, log] = await open(); assert.equal(log.got, null);
  s.save({ n: 1 }); await wait(800); assert.deepEqual(row, { data: { n: 1 }, version: 1 });
  s.save({ n: 2 }); s.save({ n: 3 }); await wait(800); assert.deepEqual(row, { data: { n: 3 }, version: 2 }); assert.equal(log.st, 'Đã lưu'); assert.equal(s.pending(), false); s.stop();
});
test('mất mạng vẫn sửa được, có mạng thì lưu tiếp', async () => {
  const [s, log] = await open(); online = false; s.save({ n: 4 }); await wait(800); assert.equal(log.st, 'Chưa có mạng'); assert.ok(s.pending()); s.stop();
  online = true; const [t] = await open(); assert.deepEqual(row.data, { n: 4 }); assert.equal(t.pending(), false); t.stop();
});
test('máy khác sửa trước: hỏi, không tự ghi đè', async () => {
  let [s, log] = await open('cloud'); row = { data: { other: 1 }, version: row.version + 1 }; s.save({ n: 5 }); await wait(800);
  assert.equal(log.asked, 1); assert.deepEqual(log.got, { other: 1 }); assert.deepEqual(row.data, { other: 1 }); s.stop();
  [s, log] = await open('mine'); row = { data: { other: 2 }, version: row.version + 1 }; s.save({ n: 6 }); await wait(800); assert.equal(log.asked, 1); assert.deepEqual(row.data, { n: 6 }); s.stop();
});
test('đã lưu tới nơi nhưng mất câu trả lời: không hỏi nhầm', async () => {
  const [s, log] = await open(), real = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => { const r = await real(u, o); if (o.method === 'PATCH') { globalThis.fetch = real; throw new TypeError('mất mạng'); } return r; };
  s.save({ b: { y: 1, x: 2 }, a: 1 }); await wait(800); assert.ok(s.pending()); row.data = { a: 1, b: { x: 2, y: 1 } };
  await s.check(); await wait(50); assert.equal(log.asked, 0); assert.equal(s.pending(), false); assert.equal(log.st, 'Đã lưu'); s.stop();
});
test('phiên cũ tự làm mới; phiên chết thì báo đăng nhập lại và giữ phần chưa lưu', async () => {
  const [s, log] = await open(); expired = true; s.save({ n: 7 }); await wait(800); assert.deepEqual(row.data, { n: 7 }); assert.equal(log.out, 0);
  expired = true; dead = true; s.save({ n: 8 }); await wait(800); assert.equal(log.out, 1); assert.ok(s.pending()); s.stop();
  dead = false; await signIn('a@b.c', 'x'); const [t] = await open(); assert.deepEqual(row.data, { n: 8 }); assert.ok(session()); t.stop();
});
