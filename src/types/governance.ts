export type Language = 'en' | 'kn';

export type MaskMode = 'masked' | 'revealed';

export type DashboardTab = 'consent' | 'erasure' | 'incidents';

export type ConsentStatus = 'GRANTED' | 'WITHDRAWN';

export interface ConsentRecord {
  id: number;
  user_id: string;
  sha_user_key: string;
  field: 'email' | 'phone' | 'location';
  purpose_key: string;
  purpose_label_en: string;
  purpose_label_kn: string;
  status: ConsentStatus;
  updated_at: string;
}

export interface AuditChainEntry {
  id: number;
  user_id: string;
  sha_user_key: string;
  field: string;
  purpose: string;
  action: string;
  timestamp: string;
  prev_hash: string;
  current_hash: string;
}

export interface ChainVerification {
  valid: boolean;
  totalEntries: number;
  brokenAtId: number | null;
  reason: string | null;
  checkedAt: string;
}

export interface BlockedAttempt {
  id: number;
  user_id: string;
  sha_user_key: string;
  action_type: string;
  endpoint: string;
  field: string;
  purpose_key: string;
  status_code: number;
  reason: string;
  timestamp: string;
}

export interface UserRecord {
  user_id: string;
  sha_user_key: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  password_hash: string;
  payment_token: string;
  is_erased: boolean;
  erased_at: string | null;
  created_at: string;
}

export interface OrderRecord {
  order_id: string;
  user_id: string;
  original_sha_key: string;
  product_name: string;
  amount: number;
  status: string;
  ordered_at: string;
}

export interface ProfileDocument {
  user_id: string;
  sha_user_key: string;
  location_history: string[] | null;
  preferences: string[] | null;
  device_info: Record<string, string> | null;
  marketing_tags: string[] | null;
  updated_at: string;
  is_wiped: boolean;
}

export interface ErasureCertificate {
  certificate_id: string;
  user_id: string;
  sha_user_key: string;
  trigger_type: 'ON_DEMAND' | 'RETENTION_EXPIRY';
  timestamp: string;
  layers_cleared: string[];
  fields_erased: string[];
  records_retained_anonymized: string;
  proof_hash: string;
  limitations: string;
}

export interface RetentionNotice {
  notice_id: string;
  user_id: string;
  sha_user_key: string;
  simulated_days_elapsed: number;
  notice_sent_at: string;
  scheduled_erasure_at: string;
  message_en: string;
  message_kn: string;
}

export interface AccessLogEntry {
  id: number;
  actor: string;
  endpoint: string;
  record_count: number;
  fields_accessed: string[];
  ip_address: string;
  timestamp: string;
}

export interface IncidentReport {
  incident_id: string;
  detected_at: string;
  rule_triggered: string;
  status: string;
  affected_count: number;
  affected_users: { user_id: string; sha_user_key: string; name: string }[];
  fields_exposed: string[];
  fields_not_exposed: string[];
  containment_action: string;
  limitations: string;
}

export interface UserSummaryDirectoryItem {
  user_id: string;
  sha_user_key: string;
  name: string;
  is_erased: boolean;
}

export interface GovernanceStateResponse {
  query: string;
  found: boolean;
  error?: string;
  user: UserRecord | null;
  orders: OrderRecord[];
  profile: ProfileDocument | null;
  consents: ConsentRecord[];
  auditChain: AuditChainEntry[];
  chainVerification: ChainVerification;
  blockedAttempts: BlockedAttempt[];
  erasureCertificates: ErasureCertificate[];
  retentionNotices: RetentionNotice[];
  incidents: IncidentReport[];
  accessLogs: AccessLogEntry[];
  directory: UserSummaryDirectoryItem[];
  totalUsersCount: number;
  kpis: {
    activeConsents: number;
    totalConsents: number;
    blockedAttemptsCount: number;
    mappedLayersCount: number;
    layersStatus: 'ACTIVE' | 'ERASED';
    incidentsCount: number;
  };
}
