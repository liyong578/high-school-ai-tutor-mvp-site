export type AccessCodeRecord = {
  code: string;
  max_uses: number;
  used_count: number;
  per_phone_limit: number;
  expires_at: string | null;
  organization_name: string;
};

export type AuthSession = {
  phone: string;
  studentName: string;
  grade: string;
  code: string;
  organizationName: string;
  issuedAt: number;
};

export type VerifyAccessInput = {
  phone: string;
  studentName: string;
  grade: string;
  code: string;
  ip?: string;
  userAgent?: string;
};

export type ReportRecordInput = {
  subject: string;
  question: string;
  report: unknown;
};
