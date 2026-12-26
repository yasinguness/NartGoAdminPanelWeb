export type MismatchType = 'PAID_NOT_RECORDED' | 'STALE_PENDING' | 'PROVIDER_DB_DRIFT' | 'DUPLICATE_TRANSACTION';
export type Severity = 'low' | 'medium' | 'high';
export type ResolveAction = 'VERIFY' | 'FORCE_FAILED' | 'MARK_REFUNDED' | 'IGNORE';

export interface Mismatch {
  paymentId: string;
  orderId?: string;
  transactionId?: string;
  type: MismatchType | string;
  severity: Severity | string;
  dbStatus?: string;
  providerStatus?: string;
  providerResponseCode?: string;
  providerResponseMsg?: string;
  dbAmount?: number | string;
  currency?: string;
  createdAt?: string;
  paymentDate?: string;
  ageMinutes?: number;
  suggestedAction?: string;
}

export interface ReconciliationSummary {
  /** Eski ödeme servisinde yok. */
  paidNotRecorded?: number;
  stalePending: number;
  providerDbStatusDrift: number;
  duplicateTransactions: number;
  criticalCount: number;
  warningCount: number;
  totalAtRiskAmount?: number | string;
  oldestMismatchAt?: string;
}

export interface ReconciliationResponse {
  range: string;
  generatedAt: string;
  totalMismatches: number;
  summary?: ReconciliationSummary;
  mismatches: Mismatch[];
}

export interface ResolveRequest {
  action: ResolveAction;
  reason: string;
}
