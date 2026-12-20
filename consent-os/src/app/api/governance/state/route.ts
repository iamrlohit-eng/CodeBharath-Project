import { NextRequest, NextResponse } from 'next/server';
import { getLayer1Db } from '@/lib/db/layer1';
import { getLayer2Db, getUserProfileDoc } from '@/lib/db/layer2';
import { ensureSeeded } from '@/lib/db/seed';
import { maskEmail, maskPhone } from '@/lib/crypto/privacyUtils';
import { verifyConsentChain } from '@/lib/crypto/hashChain';
import type {
  AccessLogRecord,
  BlockedAttemptRecord,
  ConsentLedgerEntry,
  ErasureCertificateRecord,
  IncidentRecord,
  OrderRecord,
  UserRecord,
} from '@/lib/types';

function safeJsonParse<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export async function GET(request: NextRequest) {
  try {
    ensureSeeded();

    const query =
      request.nextUrl.searchParams.get('query')?.trim() || 'user_402';

    const layer1 = getLayer1Db();
    const layer2 = getLayer2Db();

    const user = layer1
      .prepare(
        `SELECT * FROM users
         WHERE user_id = ? COLLATE NOCASE OR sha_user_key = ? COLLATE NOCASE
         LIMIT 1`
      )
      .get(query, query) as UserRecord | undefined;

    if (!user) {
      return NextResponse.json(
        { error: `No user found matching "${query}"` },
        { status: 404 }
      );
    }

    const orders = layer1
      .prepare(
        `SELECT * FROM orders
         WHERE user_id = ? OR user_id = ?
         ORDER BY created_at DESC`
      )
      .all(user.user_id, `ERASED_${user.user_id}`) as OrderRecord[];

    const profileDoc = getUserProfileDoc(user.user_id);

    const currentConsents = layer1
      .prepare(
        `SELECT c1.user_id, c1.field, c1.purpose, c1.action, c1.timestamp, c1.current_hash
         FROM consent_ledger c1
         INNER JOIN (
           SELECT field, purpose, MAX(id) AS max_id
           FROM consent_ledger
           WHERE user_id = ?
           GROUP BY field, purpose
         ) latest ON c1.id = latest.max_id
         ORDER BY c1.field ASC, c1.purpose ASC`
      )
      .all(user.user_id) as Array<{
      user_id: string;
      field: string;
      purpose: string;
      action: string;
      timestamp: string;
      current_hash: string;
    }>;

    const requiredPurposes = [
      ['email', 'order_updates'],
      ['email', 'marketing'],
      ['phone', 'delivery'],
      ['phone', 'marketing_calls'],
      ['location', 'recommendations'],
    ] as const;
    const consentByPurpose = new Map(
      currentConsents.map((consent) => [
        `${consent.field}:${consent.purpose}`,
        consent,
      ])
    );
    const consents = requiredPurposes.map(([field, purpose]) => {
      const current = consentByPurpose.get(`${field}:${purpose}`);
      return {
        user_id: user.user_id,
        sha_user_key: user.sha_user_key,
        field,
        purpose,
        purpose_key: purpose,
        action: current?.action ?? 'WITHDRAWN',
        status: current?.action ?? 'WITHDRAWN',
        timestamp: current?.timestamp ?? null,
        current_hash: current?.current_hash ?? null,
      };
    });

    const consentLedger = layer1
      .prepare('SELECT * FROM consent_ledger ORDER BY id DESC')
      .all() as ConsentLedgerEntry[];

    const blockedAttempts = layer1
      .prepare('SELECT * FROM blocked_attempts ORDER BY id DESC')
      .all() as BlockedAttemptRecord[];

    const rawCertificates = layer1
      .prepare('SELECT * FROM erasure_certificates ORDER BY created_at DESC')
      .all() as ErasureCertificateRecord[];

    const erasureCertificates = rawCertificates.map((cert) => ({
      ...cert,
      label: 'Guidance only',
      layers_cleared: safeJsonParse<string[]>(cert.layers_cleared, []),
      fields_erased: safeJsonParse<string[]>(cert.fields_erased, []),
      retained_anonymized: safeJsonParse<Record<string, unknown>>(
        cert.retained_anonymized,
        {}
      ),
    }));

    const rawIncidents = layer1
      .prepare('SELECT * FROM incidents ORDER BY detected_at DESC')
      .all() as IncidentRecord[];

    const incidents = rawIncidents.map((inc) => ({
      ...inc,
      affected_users: safeJsonParse<string[]>(inc.affected_users, []),
      fields_exposed: safeJsonParse<string[]>(inc.fields_exposed, []),
      fields_not_exposed: safeJsonParse<string[]>(inc.fields_not_exposed, []),
      regulator_draft: safeJsonParse<Record<string, unknown>>(
        inc.regulator_draft,
        {}
      ),
    }));

    const accessLogs = (
      layer1
        .prepare('SELECT * FROM access_logs ORDER BY timestamp DESC')
        .all() as AccessLogRecord[]
    ).map((log) => ({
      ...log,
      affected_user_ids: safeJsonParse<string[]>(log.affected_user_ids, []),
      fields_accessed: safeJsonParse<string[]>(log.fields_accessed, []),
    }));

    const chainStatus = verifyConsentChain();

    const userStats = layer1
      .prepare(
        `SELECT
          COUNT(*) AS totalUsers,
          COALESCE(SUM(CASE WHEN is_erased = 1 THEN 1 ELSE 0 END), 0) AS erasedUsers
         FROM users`
      )
      .get() as { totalUsers: number; erasedUsers: number };

    const profileStats = layer2
      .prepare('SELECT COUNT(*) AS activeProfiles FROM user_profiles')
      .get() as { activeProfiles: number };

    const userSummary = {
      user_id: user.user_id,
      sha_user_key: user.sha_user_key,
      name: user.name,
      email: user.email,
      phone: user.phone,
      address: user.address,
      retention_expires_at: user.retention_expires_at,
      is_erased: Boolean(user.is_erased),
      masked_email: maskEmail(user.email),
      masked_phone: maskPhone(user.phone),
    };
    const layer2Profile = profileDoc
      ? {
          ...profileDoc,
          location_history: safeJsonParse<string[]>(
            profileDoc.location_history,
            []
          ),
          preferences: safeJsonParse<Record<string, unknown>>(
            profileDoc.preferences,
            {}
          ),
          marketing_tags: safeJsonParse<string[]>(
            profileDoc.marketing_tags,
            []
          ),
        }
      : null;

    return NextResponse.json(
      {
        query,
        found: true,
        user: {
          ...userSummary,
          masked: {
            ...userSummary,
            email: userSummary.masked_email,
            phone: userSummary.masked_phone,
          },
          unmasked: userSummary,
        },
        orders,
        layer2Profile,
        profile: layer2Profile
          ? {
              ...layer2Profile,
              is_wiped: false,
            }
          : null,
        lineage: {
          layer1: {
            storage: 'Primary Relational SQL Database (data/layer1_sql.db)',
            status: user.is_erased === 1 ? 'ERASED_AND_ANONYMIZED' : 'ACTIVE',
            isErased: Boolean(user.is_erased),
            ordersCount: orders.length,
            orders,
          },
          layer2: {
            storage: 'Profile Document Store (data/layer2_profile_store.db)',
            status: layer2Profile ? 'ACTIVE' : 'WIPED',
            documentExists: Boolean(layer2Profile),
            profile: layer2Profile,
          },
        },
        consents,
        consentLedger,
        blockedAttempts,
        erasureCertificates,
        accessLogs,
        incidents,
        chainStatus,
        chainVerification: {
          ...chainStatus,
          checkedAt: new Date().toISOString(),
        },
        stats: {
          totalUsers: userStats.totalUsers,
          erasedUsers: userStats.erasedUsers,
          activeProfilesLayer2: profileStats.activeProfiles,
          totalBlockedAttempts: blockedAttempts.length,
          totalIncidents: incidents.length,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error in GET /api/governance/state:', error);
    return NextResponse.json(
      { error: 'Internal server error while fetching governance state' },
      { status: 500 }
    );
  }
}
