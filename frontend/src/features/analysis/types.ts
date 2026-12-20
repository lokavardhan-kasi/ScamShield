export type RiskLevel = 'Low' | 'Medium' | 'High';

export type FindingId =
  | 'otp-request'
  | 'kyc-threat'
  | 'payment-pressure'
  | 'suspicious-link'
  | 'remote-access'
  | 'digital-arrest'
  | 'bank-impersonation';

export type AnalysisFinding = {
  id: FindingId;
  phrase: string;
  title: string;
  explanation: string;
};

export type SafetyStep = {
  title: string;
  description: string;
};

export type MessageAnalysis = {
  score: number;
  riskLevel: RiskLevel;
  category: string;
  summary: string;
  reasons: string[];
  findings: AnalysisFinding[];
  recommendations: SafetyStep[];
};
