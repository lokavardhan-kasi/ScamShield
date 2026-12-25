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

export type TextEngineModelLabel = 0 | 1 | 2 | 3 | 4;

export type TextEngineAnalysis = {
  kind: 'text-engine';
  modelLabel: TextEngineModelLabel;
  containsUrls: boolean;
  urlAnalysis: 'not_executed';
};

export type RuleBasedAnalysis = {
  kind: 'rule-based';
  analysis: MessageAnalysis;
};

export type AnalysisResult = RuleBasedAnalysis | TextEngineAnalysis;

export const TEXT_ENGINE_MODEL_LABELS: Record<TextEngineModelLabel, string> = {
  0: 'Legitimate',
  1: 'Impersonation or threats',
  2: 'Financial scams',
  3: 'Banking or KYC phishing',
  4: 'Romance or extortion',
};
