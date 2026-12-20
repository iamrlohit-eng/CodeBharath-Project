import crypto from 'crypto';
import { getLayer1Db } from '@/lib/db/layer1';
import { wipeUserProfileDoc } from '@/lib/db/layer2';
import { ERASED_PLACEHOLDER } from '@/lib/crypto/privacyUtils';
import { appendConsentEntry } from '@/lib/crypto/hashChain';
import { GUIDANCE_LIMITATION_NOTE } from '@/lib/templates/alerts';
import type {
  ErasureCertificateRecord,
  ErasureTriggerType,
  UserRecord,
} from '@/lib/types';

export interface ErasureExecutionResult {
  found: boolean;
  alreadyErased: boolean;
  certificate: ErasureCertificateRecord | null;
  anonymizedOrderCount: number;
  layer2DeletedCount: number;
}

export function executeTwoLayerErasure(
  userIdOrKey: string,
  triggerType: ErasureTriggerType
): ErasureExecutionResult {
  const layer1 = getLayer1Db();

  const user = layer1
    .prepare(
      'SELECT * FROM users WHERE user_id = ? OR sha_user_key = ? LIMIT 1'
    )
    .get(userIdOrKey, userIdOrKey.toUpperCase()) as UserRecord | undefined;

  if (!user) {
    return {
      found: false,
      alreadyErased: false,
      certificate: null,
      anonymizedOrderCount: 0,
      layer2DeletedCount: 0,
    };
  }

  if (user.is_erased === 1) {
    const existingCert = layer1
      .prepare(
        `SELECT * FROM erasure_certificates
         WHERE user_id = ?
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(user.user_id) as ErasureCertificateRecord | undefined;

    return {
      found: true,
      alreadyErased: true,
      certificate: existingCert ?? null,
      anonymizedOrderCount: 0,
      layer2DeletedCount: 0,
    };
  }

  const userId = user.user_id;
  const anonymizedUserId = `ERASED_${userId}`;
  const createdAt = new Date().toISOString();
  const certId = `CERT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  // 1. Coordinated Layer 1 Wipe + Referential Order Anonymization
  let anonymizedOrderCount = 0;

  const layer1Tx = layer1.transaction(() => {
    layer1
      .prepare(
        `UPDATE users
         SET name = ?, email = ?, phone = ?, address = ?,
             password_hash = ?, payment_token = ?, is_erased = 1
         WHERE user_id = ?`
      )
      .run(
        ERASED_PLACEHOLDER,
        ERASED_PLACEHOLDER,
        ERASED_PLACEHOLDER,
        ERASED_PLACEHOLDER,
        ERASED_PLACEHOLDER,
        ERASED_PLACEHOLDER,
        userId
      );

    const orderResult = layer1
      .prepare('UPDATE orders SET user_id = ? WHERE user_id = ?')
      .run(anonymizedUserId, userId);
    anonymizedOrderCount = orderResult.changes;

    // Withdraw any currently GRANTED consents in the hash-chained ledger
    const activePurposes = layer1
      .prepare(
        `SELECT c1.field, c1.purpose, c1.action
         FROM consent_ledger c1
         INNER JOIN (
           SELECT field, purpose, MAX(id) AS max_id
           FROM consent_ledger
           WHERE user_id = ?
           GROUP BY field, purpose
         ) latest ON c1.id = latest.max_id
         WHERE c1.action = 'GRANTED'`
      )
      .all(userId) as Array<{ field: string; purpose: string; action: string }>;

    for (const item of activePurposes) {
      appendConsentEntry(userId, item.field, item.purpose, 'WITHDRAWN');
    }
  });

  layer1Tx();

  // 2. Layer 2 Profile Document Store Wipe
  const layer2Result = wipeUserProfileDoc(userId);

  // 3. Issue Guidance-only Erasure Certificate with SHA-256 Proof
  const layersCleared = [
    'Layer 1: SQL Database (users PII overwritten with [ERASED], orders anonymized)',
    'Layer 2: Profile Document Store (user_profiles behavioral document deleted)',
  ];

  const fieldsErased = [
    'users.name',
    'users.email',
    'users.phone',
    'users.address',
    'users.password_hash',
    'users.payment_token',
    'layer2.location_history',
    'layer2.preferences',
    'layer2.device_info',
    'layer2.marketing_tags',
  ];

  const retainedAnonymized = {
    anonymizedUserId,
    ordersPreservedCount: anonymizedOrderCount,
    note: 'Financial order totals & product line items retained without personal identifiers for accounting integrity.',
  };

  const layersClearedJson = JSON.stringify(layersCleared);
  const fieldsErasedJson = JSON.stringify(fieldsErased);
  const retainedAnonymizedJson = JSON.stringify(retainedAnonymized);

  const hashProof = crypto
    .createHash('sha256')
    .update(
      `${certId}${userId}${user.sha_user_key}${triggerType}${layersClearedJson}${fieldsErasedJson}${createdAt}`,
      'utf8'
    )
    .digest('hex');

  layer1
    .prepare(
      `INSERT INTO erasure_certificates (
        cert_id, user_id, sha_user_key, trigger_type,
        layers_cleared, fields_erased, retained_anonymized,
        hash_proof, limitation_note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      certId,
      userId,
      user.sha_user_key,
      triggerType,
      layersClearedJson,
      fieldsErasedJson,
      retainedAnonymizedJson,
      hashProof,
      GUIDANCE_LIMITATION_NOTE,
      createdAt
    );

  const certificate: ErasureCertificateRecord = {
    cert_id: certId,
    user_id: userId,
    sha_user_key: user.sha_user_key,
    trigger_type: triggerType,
    layers_cleared: layersClearedJson,
    fields_erased: fieldsErasedJson,
    retained_anonymized: retainedAnonymizedJson,
    hash_proof: hashProof,
    limitation_note: GUIDANCE_LIMITATION_NOTE,
    created_at: createdAt,
  };

  return {
    found: true,
    alreadyErased: false,
    certificate,
    anonymizedOrderCount,
    layer2DeletedCount: layer2Result.deletedCount,
  };
}
