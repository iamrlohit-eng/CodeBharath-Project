export interface UserRecord {
  user_id: string;
  sha_user_key: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  password_hash: string;
  payment_token: string;
  retention_expires_at: string;
  is_erased: number;
}

export interface OrderRecord {
  order_id: string;
  user_id: string;
  product_name: string;
  amount: number;
  status: string;
  created_at: string;
}

export type ConsentAction = 'GRANTED' | 'WITHDRAWN';

export interface ConsentLedgerEntry {
  id: number;
  user_id: string;
  field: string;
  purpose: string;
  action: ConsentAction;
  timestamp: string;
  prev_hash: string;
  current_hash: string;
}

export interface BlockedAttemptRecord {
  id: number;
  user_id: string;
  action_attempted: string;
  field: string;
  purpose: string;
  timestamp: string;
}

export interface AccessLogRecord {
  log_id: string;
  actor: string;
  endpoint: string;
  record_count: number;
  affected_user_ids: string;
  fields_accessed: string;
  timestamp: string;
}

export type ErasureTriggerType = 'ON_DEMAND' | 'RETENTION_EXPIRY';

export interface ErasureCertificateRecord {
  cert_id: string;
  user_id: string;
  sha_user_key: string;
  trigger_type: ErasureTriggerType;
  layers_cleared: string;
  fields_erased: string;
  retained_anonymized: string;
  hash_proof: string;
  limitation_note: string;
  created_at: string;
}

export interface IncidentRecord {
  incident_id: string;
  detected_at: string;
  incident_type: string;
  affected_count: number;
  affected_users: string;
  fields_exposed: string;
  fields_not_exposed: string;
  containment_action: string;
  user_alert_en: string;
  user_alert_kn: string;
  user_alert_hi: string;
  regulator_draft: string;
  status: string;
}

export interface UserProfileDocument {
  user_id: string;
  location_history: string | null;
  preferences: string | null;
  device_info: string | null;
  marketing_tags: string | null;
  updated_at: string;
}
