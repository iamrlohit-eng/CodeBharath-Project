import assert from 'node:assert/strict';

const baseUrl = (
  process.env.BASE_URL ??
  process.argv.find((argument) => argument.startsWith('--base-url='))?.split('=')[1] ??
  'http://localhost:3000'
).replace(/\/+$/, '');

async function request(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json();
  return { response, payload };
}

function pass(label) {
  console.log(`PASS ${label}`);
}

async function main() {
  const reset = await request('/api/governance/reset', { method: 'POST' });
  assert.equal(reset.response.status, 200);
  assert.equal(reset.payload.success, true);
  assert.equal(reset.payload.summary.totalUsers, 120);
  const state = await request('/api/governance/state?query=user_402');
  assert.equal(state.response.status, 200);
  assert.equal(state.payload.user.user_id, 'user_402');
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
  const byLowercaseKey = await request(
    `/api/governance/state?query=${state.payload.user.sha_user_key.toLowerCase()}`
  );
  assert.equal(byLowercaseKey.payload.user.user_id, 'user_402');
  pass('reset databases and verify state payload / case-insensitive SHA lookup');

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
  assert.match(exportResult.payload.incident.user_alert_en, /Unauthorized bulk export of 120 customer records detected on VastraShop/);
  assert.match(exportResult.payload.incident.user_alert_en, /Passwords, Payment Tokens, Order Amounts/);
  assert.match(exportResult.payload.incident.user_alert_en, /Guidance only — Not a claim of legal compliance/);
  assert.match(exportResult.payload.incident.user_alert_kn, /ವಸ್ತ್ರಶಾಪ್ \(VastraShop\) ನಿಂದ 120 ಗ್ರಾಹಕರ ವಿವರಗಳ ಅನಧಿಕೃತ ಬೃಹತ್ ಡೌನ್‌ಲೋಡ್ ಪತ್ತೆಯಾಗಿದೆ/);
  assert.match(exportResult.payload.incident.user_alert_hi, /प्रभावित ग्राहक रिकॉर्ड: 120/);
  assert.equal(exportResult.payload.incident.regulator_draft.engine, 'Rule-Based Engine + Verified Template (No AI)');
  assert.equal(exportResult.payload.incident.regulator_draft.status, 'DRAFT - Guidance only');
  pass('bulk export scoping and breach incident detection');
}

main().catch((error) => {
  console.error(`FAIL ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
