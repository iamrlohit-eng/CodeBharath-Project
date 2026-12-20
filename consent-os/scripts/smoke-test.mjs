import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const baseUrl = (
  process.env.BASE_URL ??
  process.argv.find((argument) => argument.startsWith('--base-url='))?.split('=')[1] ??
  'http://localhost:3000'
).replace(/\/+$/, '');
let sessionCookie = '';

async function request(path, { method = 'GET', body } = {}) {
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (sessionCookie) headers.set('Cookie', sessionCookie);
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) sessionCookie = setCookie.split(';', 1)[0];
  const payload = await response.json();
  return { response, payload };
}

function pass(label) {
  console.log(`PASS ${label}`);
}

async function main() {
  const developerLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { username: 'lohith', password: 'lohith' },
  });
  assert.equal(developerLogin.response.status, 200);
  assert.equal(developerLogin.payload.session.role, 'developer');

  const reset = await request('/api/governance/reset', { method: 'POST' });
  assert.equal(reset.response.status, 200);
  assert.equal(reset.payload.success, true);
  assert.equal(reset.payload.summary.totalUsers, 120);
  const state = await request('/api/governance/state?query=user_402');
  assert.equal(state.response.status, 200);
  assert.equal(state.payload.user.user_id, 'user_402');
  assert.equal(state.payload.hasBreachReport, false);
  assert.equal(
    state.payload.user.sha_user_key,
    'HIDDEN — Issued only upon breach report'
  );
  assert.equal(state.payload.user.masked.name, 'Su**** Ra*');
  assert.ok(state.payload.user.masked_email);
  assert.ok(state.payload.user.masked_phone);
  assert.equal(state.payload.consents.length, 5);
  assert.equal(state.payload.orders.length, 2);
  assert.ok(Array.isArray(state.payload.layer2Profile.location_history));
  assert.ok(Array.isArray(state.payload.consentLedger));
  assert.ok(Array.isArray(state.payload.blockedAttempts));
  assert.ok(Array.isArray(state.payload.erasureCertificates));
  assert.ok(Array.isArray(state.payload.accessLogs));
  assert.ok(Array.isArray(state.payload.incidents));
  assert.ok(state.payload.consentLedger[0].id > state.payload.consentLedger.at(-1).id);
  const lineageKey = createHash('sha256')
    .update('user_402', 'utf8')
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
  const byLowercaseKey = await request(
    `/api/governance/state?query=${lineageKey.toLowerCase()}`
  );
  assert.equal(byLowercaseKey.payload.user.user_id, 'user_402');
  const shopState = await request('/api/governance/state?query=user_402&view=shop');
  assert.equal(shopState.payload.user.sha_user_key, 'HIDDEN — Issued only upon breach report');
  assert.deepEqual(shopState.payload.incidents, []);
  pass('reset databases and verify state payload / case-insensitive SHA lookup');

  const customerLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { username: 'Sunita', password: 'Sunita' },
  });
  assert.equal(customerLogin.response.status, 200);
  assert.equal(customerLogin.payload.session.role, 'customer');
  assert.equal(customerLogin.payload.session.userId, 'user_402');
  assert.equal(customerLogin.payload.session.name, 'Sunita Rao');
  const customerState = await request('/api/governance/state?query=user_402&view=shop');
  assert.equal(customerState.response.status, 200);
  const customerWithdrawal = await request('/api/governance/consent', {
    method: 'POST',
    body: {
      userId: 'user_402',
      field: 'phone',
      purpose: 'delivery',
      action: 'WITHDRAWN',
    },
  });
  assert.equal(customerWithdrawal.response.status, 200);
  const erasureRequest = await request('/api/governance/erasure-request', {
    method: 'POST',
    body: { userId: 'user_402' },
  });
  assert.equal(erasureRequest.response.status, 201);
  const deniedOtherSubject = await request('/api/governance/state?query=user_301');
  assert.equal(deniedOtherSubject.response.status, 403);
  const deniedDirectory = await request('/api/governance/accounts');
  assert.equal(deniedDirectory.response.status, 403);
  const restoredDeveloperLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { username: 'lohith', password: 'lohith' },
  });
  assert.equal(restoredDeveloperLogin.response.status, 200);
  const requestedAccounts = await request('/api/governance/accounts');
  assert.equal(requestedAccounts.response.status, 200);
  assert.equal(
    requestedAccounts.payload.accounts.find((account) => account.user_id === 'user_402').status,
    'Erasure Requested'
  );
  assert.ok(
    requestedAccounts.payload.requests.some(
      (entry) => entry.request_type === 'CONSENT_WITHDRAWAL'
    )
  );
  pass('customer/developer login and customer data isolation');

  const consent = await request('/api/governance/consent', {
    method: 'POST',
    body: {
      userId: 'user_402',
      field: 'email',
      purpose: 'marketing',
      action: 'WITHDRAWN',
    },
  });
  assert.equal(consent.response.status, 200);
  assert.equal(consent.payload.success, true);

  const blocked = await request('/api/app/send-promo', {
    method: 'POST',
    body: { userId: 'user_402' },
  });
  assert.equal(blocked.response.status, 403);
  assert.equal(blocked.payload.status, 'BLOCKED');
  assert.match(blocked.payload.message, /403 BLOCKED/);
  pass('withdraw consent and enforce 403 BLOCKED');

  const chain = await request('/api/governance/verify-chain');
  assert.equal(chain.response.status, 200);
  assert.equal(chain.payload.valid, true);
  pass(`verify hash chain (${chain.payload.totalEntries} entries)`);

  const erasure = await request('/api/governance/erasure', {
    method: 'POST',
    body: { userId: 'user_402', triggerType: 'ON_DEMAND' },
  });
  assert.equal(erasure.response.status, 200);
  assert.equal(erasure.payload.success, true);
  assert.ok(erasure.payload.certificate?.cert_id);
  assert.equal(erasure.payload.certificate.layers_cleared.length, 2);
  const processedAccounts = await request('/api/governance/accounts');
  assert.equal(
    processedAccounts.payload.accounts.find((account) => account.user_id === 'user_402').status,
    'Erased & Certified'
  );

  const erasedState = await request('/api/governance/state?query=user_402');
  assert.equal(erasedState.response.status, 200);
  assert.equal(erasedState.payload.user.is_erased, true);
  assert.equal(erasedState.payload.layer2Profile, null);
  assert.ok(erasedState.payload.orders.length > 0);
  assert.ok(erasedState.payload.orders.every((order) => order.user_id === 'ERASED_user_402'));
  pass('erase both layers and verify anonymized orders/certificate');

  const exportResult = await request('/api/app/export-users', {
    method: 'POST',
    body: {
      actor: 'THIRD_PARTY_MARKETING_PARTNER',
      fields: ['name', 'email', 'phone'],
      limit: 120,
    },
  });
  assert.equal(exportResult.response.status, 200);
  assert.equal(exportResult.payload.success, true);
  assert.equal(exportResult.payload.exportedCount, 120);
  assert.equal(exportResult.payload.incidentTriggered, true);
  assert.equal(exportResult.payload.incident.affected_count, 120);
  assert.deepEqual(exportResult.payload.incident.fields_exposed, ['name', 'email', 'phone']);
  assert.match(exportResult.payload.incident.user_alert_en, /BULK UNAUTHORIZED PII EXPORT detected on VastraShop/);
  assert.match(exportResult.payload.incident.user_alert_en, /Affected customer records: 120/);
  assert.match(exportResult.payload.incident.user_alert_en, /What remained safe: Address, Password hashes, Payment tokens/);
  assert.match(exportResult.payload.incident.user_alert_en, /Guidance only — Not a claim of legal compliance/);
  assert.match(exportResult.payload.incident.user_alert_kn, /ಬಾಧಿತ ಗ್ರಾಹಕ ದಾಖಲೆಗಳು: 120/);
  assert.match(exportResult.payload.incident.user_alert_hi, /प्रभावित ग्राहक रिकॉर्ड: 120/);
  assert.match(exportResult.payload.incident.user_alert_en, new RegExp(lineageKey));
  assert.match(exportResult.payload.incident.user_alert_kn, new RegExp(lineageKey));
  assert.match(exportResult.payload.incident.user_alert_hi, new RegExp(lineageKey));
  assert.equal(exportResult.payload.incident.regulator_draft.sha_user_key, lineageKey);
  assert.equal(exportResult.payload.incident.regulator_draft.engine, 'Rule-Based Engine + Verified Template (No AI)');
  assert.equal(exportResult.payload.incident.regulator_draft.status, 'DRAFT - Guidance only');
  const breachedState = await request('/api/governance/state?query=user_402');
  assert.equal(breachedState.payload.hasBreachReport, true);
  assert.equal(breachedState.payload.user.sha_user_key, lineageKey);
  assert.equal(breachedState.payload.incidents[0].sha_user_key, lineageKey);
  const lockedExport = await request('/api/app/export-users', {
    method: 'POST',
    body: {
      actor: 'THIRD_PARTY_MARKETING_PARTNER',
      fields: ['name', 'email', 'phone'],
      limit: 120,
    },
  });
  assert.equal(lockedExport.response.status, 423);
  assert.equal(lockedExport.payload.status, 'LOCKED');
  pass('bulk export detection and breach-only lineage key disclosure');
}

main().catch((error) => {
  console.error(`FAIL ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
