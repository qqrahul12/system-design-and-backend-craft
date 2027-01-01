const test = require('node:test');
const assert = require('node:assert');
const { shouldApply, connectionConfig } = require('./db.cjs');

test('changes are rolled back unless --apply is given', () => assert.equal(shouldApply([], 'db'), false));
test('--apply alone is refused', () => assert.throws(() => shouldApply(['--apply'], 'db'), /confirm-host/));
test('naming a different host is refused', () =>
  assert.throws(() => shouldApply(['--apply', '--confirm-host=other'], 'db'), /Refusing/));
test('--apply with the right host is allowed', () =>
  assert.equal(shouldApply(['--apply', '--confirm-host=db'], 'db'), true));
test('certificates are verified for remote databases', () => {
  Object.assign(process.env, { SPRING_DATASOURCE_URL: 'jdbc:postgresql://db.example:5432/x?sslmode=require',
    SPRING_DATASOURCE_USERNAME: 'u', SPRING_DATASOURCE_PASSWORD: 'p' });
  assert.equal(connectionConfig().ssl.rejectUnauthorized, true);
});
