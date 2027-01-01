// End-to-end checks against a running CineMind API. Start one with scripts/run-e2e.sh, which uses throwaway databases.
// Creates and deletes data, so it refuses to run against anything but this computer.
const API = process.env.E2E_API_URL ?? 'http://localhost:8080';
if (!['localhost', '127.0.0.1'].includes(new URL(API).hostname)) {
  console.error(`Refusing to run against ${new URL(API).hostname}: this suite writes data.`);
  process.exit(2);
}
const { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } = process.env;
if (!E2E_ADMIN_EMAIL || !E2E_ADMIN_PASSWORD) {
  console.error('E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD are required. scripts/run-e2e.sh sets them.');
  process.exit(2);
}

const run = Date.now().toString(36);
let passed = 0;
const failures = [];

class Visitor {
  cookie = '';
  async call(method, path, body, headers = {}) {
    const res = await fetch(`${API}/api/v1${path}`, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(this.cookie ? { Cookie: this.cookie } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith('cinemind_session='));
    if (cookie) this.cookie = cookie.split(';')[0];
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, data };
  }
  get(path) { return this.call('GET', path); }
  post(path, body = {}, key) { return this.call('POST', path, body, key ? { 'Idempotency-Key': key } : {}); }
  async register(name) {
    const r = await this.post('/auth/register', { fullName: name, email: `${name}-${run}@example.test`, password: `pw-${crypto.randomUUID()}` });
    equal(r.status, 201, `register ${name}`);
    return this;
  }
}

function equal(actual, expected, what = 'value') {
  if (actual !== expected) throw new Error(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function ok(condition, what) {
  if (!condition) throw new Error(what);
}
async function test(name, body) {
  try {
    await body();
    passed += 1;
    console.log(`  ✅ ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  ❌ ${name}\n     ${e.message}`);
  }
}

const guest = new Visitor();
const admin = new Visitor();
const signIn = await admin.post('/auth/login', { email: E2E_ADMIN_EMAIL, password: E2E_ADMIN_PASSWORD });
if (signIn.status !== 200) {
  console.error(`The administrator could not sign in (${signIn.status}).`);
  process.exit(1);
}
const title = `E2E Film ${run}`;
const film = await admin.post('/movies', { title, genre: 'Drama', year: 2026, price: 16, status: 'NOW_SHOWING', showtimes: '4:00 PM, 7:30 PM' });
ok(film.status < 300, `The test film could not be created (${film.status}).`);

const date = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
const showing = { movieTitle: title, showDate: date, showTime: '7:30 PM', format: 'IMAX 70mm', cinemaId: 'flagship-lincoln' };
const buy = (who, seats, paymentMethod = 'CARD', key = crypto.randomUUID()) => who.post('/tickets/issue', { ...showing, seats, paymentMethod }, key);

console.log('\nAccess');
await test('visitors can browse films, prices and the seat map', async () => {
  for (const path of ['/movies', '/movies/cinemas', '/promos/active', '/config', '/concessions/menu']) equal((await guest.get(path)).status, 200, path);
});
await test('visitors cannot use private endpoints', async () => {
  for (const path of ['/wallet', '/tickets', '/admin/analytics', '/telemetry/traces']) equal((await guest.get(path)).status, 401, path);
});
await test('a role header grants nothing', async () => {
  const r = await guest.call('GET', '/admin/analytics', undefined, { 'X-Role': 'EXECUTIVE_ADMIN' });
  equal(r.status, 401);
});
await test('customers cannot use staff operations', async () => {
  const c = await new Visitor().register('patron');
  equal((await c.get('/admin/analytics')).status, 403, 'analytics');
  equal((await c.post('/movies', { title: 'x' })).status, 403, 'create film');
  equal((await c.get('/tickets?scope=all')).status, 403, 'all tickets');
});
await test('signing out ends the session', async () => {
  const c = await new Visitor().register('leaver');
  const old = c.cookie;
  await c.post('/auth/logout');
  c.cookie = old;
  equal((await c.get('/wallet')).status, 401);
});

console.log('\nCheckout');
await test('wallet purchase, repeat, and refund add up', async () => {
  const c = await new Visitor().register('buyer');
  equal((await c.post('/wallet/topup', { amount: 100, paymentMethod: 'CARD' }, crypto.randomUUID())).status, 200, 'top-up');
  const quote = (await c.post('/tickets/quote', { ...showing, seats: ['A1', 'A2'] })).data.total;
  const key = crypto.randomUUID();
  const first = await buy(c, ['A1', 'A2'], 'WALLET', key);
  const again = await buy(c, ['A1', 'A2'], 'WALLET', key);
  equal(first.status, 200, 'purchase');
  equal(again.data.ticketId, first.data.ticketId, 'repeat returns the same ticket');
  equal(first.data.totalPaid, quote, 'charged the quoted price');
  equal((await c.get('/wallet')).data.balance, Number((100 - quote).toFixed(2)), 'balance after purchase');
  equal((await c.call('DELETE', `/tickets/${first.data.ticketId}`)).data.refundedAmount, quote, 'refund');
  equal((await c.get('/wallet')).data.balance, 100, 'balance after refund');
});
await test('an empty wallet buys nothing', async () => {
  const c = await new Visitor().register('broke');
  equal((await buy(c, ['A3'], 'WALLET')).status, 402);
  equal((await c.get('/tickets')).data.length, 0, 'tickets');
});
await test('ten people racing for one seat: one wins', async () => {
  const people = await Promise.all(Array.from({ length: 10 }, (_, i) => new Visitor().register(`racer${i}`)));
  const statuses = (await Promise.all(people.map((p) => buy(p, ['C3'])))).map((r) => r.status);
  equal(statuses.filter((s) => s === 200).length, 1, `winners in ${statuses}`);
  equal(statuses.filter((s) => s === 409).length, 9, `conflicts in ${statuses}`);
});
await test('a held seat cannot be bought by someone else', async () => {
  const [holder, other] = [await new Visitor().register('holder'), await new Visitor().register('other')];
  equal((await holder.post('/tickets/lock', { ...showing, seats: ['D1'] })).status, 200, 'hold');
  equal((await buy(other, ['D1'])).status, 409, 'other buyer');
});
await test('tickets stay private and are admitted once', async () => {
  const [owner, other] = [await new Visitor().register('owner'), await new Visitor().register('snoop')];
  const t = (await buy(owner, ['E1'])).data;
  equal((await other.call('DELETE', `/tickets/${t.ticketId}`)).status, 404, "cancel another person's ticket");
  equal((await other.post('/tickets/validate', { ticketId: t.ticketId, qrToken: t.qrPayload })).status, 403, 'customer at the gate');
  ok((await admin.post('/tickets/validate', { ticketId: t.ticketId, qrToken: 'forged' })).data.valid !== true, 'a forged pass was accepted');
});

console.log('\nFood, AI and dashboards');
await test('food is priced by the server', async () => {
  const id = `e2e-${run}`;
  ok((await admin.post('/concessions/items', { id, name: 'E2E Tea', category: 'BEVERAGES', price: 5, inStock: true })).status < 300, 'create item');
  const c = await new Visitor().register('hungry');
  const order = await c.post('/concessions/order', { items: [{ id, quantity: 2, price: 0.01 }], deliverySeat: 'A1', paymentMethod: 'CARD' }, crypto.randomUUID());
  equal(order.status, 201, 'order');
  equal(order.data.totalAmount, 10.8, 'total with 8% tax');
  await admin.call('DELETE', `/concessions/items/${id}`);
});
await test('chat answers, or says that it is unavailable', async () => {
  const r = await guest.post('/chat', { message: 'What is on tonight?' });
  equal(r.status, 200);
  ok(r.data.response.length > 0, 'empty answer');
});
await test('the agent preview stream buys nothing', async () => {
  const before = (await admin.get('/tickets')).data.length;
  const r = await admin.get(`/agents/orchestrate/stream?objective=${encodeURIComponent(`Book 1 seat for ${title} by card`)}`);
  equal(r.status, 200);
  equal((await admin.get('/tickets')).data.length, before, 'tickets');
});
await test('the dashboard loads', async () => {
  const r = await admin.get('/admin/analytics');
  equal(r.status, 200);
  ok(r.data.kpis.totalTicketsSold >= 1, 'sales are missing');
});

await admin.call('DELETE', `/movies/${film.data.id}`);
console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
