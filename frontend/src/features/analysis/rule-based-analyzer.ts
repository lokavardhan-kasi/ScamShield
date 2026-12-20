import type { AnalysisFinding, FindingId, MessageAnalysis, SafetyStep } from './types';

type IndicatorRule = {
  id: FindingId;
  title: string;
  category: string;
  explanation: string;
  score: number;
  patterns: RegExp[];
};

const indicatorRules: IndicatorRule[] = [
  {
    id: 'otp-request',
    title: 'Requests a one-time code',
    category: 'Credential theft',
    explanation: 'Scammers may use an OTP or verification code to access your account.',
    score: 35,
    patterns: [
      /\b(?:share|send|provide|tell|give|enter|verify|confirm)\b.{0,32}\b(?:your\s+)?(?:otp|one[-\s]?time password|verification code)\b/i,
      /\b(?:otp|one[-\s]?time password|verification code)\b.{0,24}\b(?:immediately|right now|share|send|provide)\b/i,
    ],
  },
  {
    id: 'kyc-threat',
    title: 'Threatens account or KYC action',
    category: 'Fake KYC / account threat',
    explanation: 'Threats to block an account unless you act urgently are a common impersonation tactic.',
    score: 28,
    patterns: [
      /\b(?:your\s+)?(?:(?:sbi|bank)\s+)?(?:account|card|kyc)\s+(?:(?:will|may)\s+be\s+)?(?:blocked|suspended|frozen|deactivated|disabled|restricted|terminated)\b/i,
      /\b(?:kyc|know your customer)\b.{0,36}\b(?:expire|suspend|block|update|verify|urgent)\b/i,
    ],
  },
  {
    id: 'payment-pressure',
    title: 'Pressures you to make a payment',
    category: 'Urgent payment demand',
    explanation: 'Urgent payment demands, especially to personal accounts, should be verified independently.',
    score: 26,
    patterns: [
      /\b(?:pay|transfer|send)\s+(?:₹|rs\.?\s*)[\d,]+(?:\.\d{1,2})?\b/i,
      /\b(?:pay|transfer|send money|make a payment)\b.{0,45}\b(?:immediately|right now|today|urgent|within \d+ (?:minutes|hours))\b/i,
      /\b(?:urgent|immediate)\s+(?:payment|transfer|fee)\b/i,
    ],
  },
  {
    id: 'suspicious-link',
    title: 'Contains an unexpected link',
    category: 'Suspicious link',
    explanation: 'Links in unsolicited messages can lead to fake login or payment pages.',
    score: 24,
    patterns: [/\b(?:https?:\/\/|www\.)[^\s<>()]+/i],
  },
  {
    id: 'remote-access',
    title: 'Requests remote access or screen sharing',
    category: 'Remote-access scam',
    explanation: 'Remote-access apps can let another person view or control your device.',
    score: 32,
    patterns: [
      /\b(?:install|download)\b.{0,32}\b(?:anydesk|teamviewer|remote[- ]?access app)\b/i,
      /\b(?:anydesk|teamviewer|remote access|screen sharing|share your screen)\b/i,
    ],
  },
  {
    id: 'digital-arrest',
    title: 'Uses a digital-arrest or law-enforcement threat',
    category: 'Digital arrest threat',
    explanation: 'Law enforcement does not arrest people over video calls or demand money to end a case.',
    score: 34,
    patterns: [
      /\b(?:digital arrest|under arrest|arrested|cbi officer|police officer|customs officer)\b/i,
      /\b(?:video call|video conference)\b.{0,40}\b(?:police|cbi|arrest|officer)\b/i,
    ],
  },
  {
    id: 'bank-impersonation',
    title: 'May be impersonating a bank',
    category: 'Bank impersonation',
    explanation: 'A message naming a bank does not prove it came from that bank.',
    score: 12,
    patterns: [
      /\b(?:sbi|rbi|hdfc|icici|axis bank|state bank of india)\b.{0,36}\b(?:account|kyc|blocked|suspend|verify|otp)\b/i,
    ],
  },
];

function findRulePhrase(message: string, rule: IndicatorRule) {
  for (const pattern of rule.patterns) {
    const match = pattern.exec(message);
    if (match?.[0]) {
      const contextBeforeMatch = message.slice(Math.max(0, match.index - 32), match.index);
      if (/\b(?:do not|don't|never|not to|avoid|should not|shouldn't|no)\s+(?:[\w'-]+\s+){0,2}$/i.test(contextBeforeMatch)) {
        continue;
      }
      return match[0].trim();
    }
  }
  return undefined;
}

function makeRecommendations(findings: AnalysisFinding[]): SafetyStep[] {
  const ids = new Set(findings.map((finding) => finding.id));
  const steps: SafetyStep[] = [];

  if (ids.has('payment-pressure') || ids.has('digital-arrest')) {
    steps.push({
      title: 'Pause. Do not pay.',
      description: 'Do not transfer money or pay a fee to end a threat or investigation.',
    });
  }
  if (ids.has('otp-request')) {
    steps.push({
      title: 'Keep codes and PINs private.',
      description: 'Never share an OTP, PIN or password with a caller or message sender.',
    });
  }
  if (ids.has('remote-access')) {
    steps.push({
      title: 'Do not grant device access.',
      description: 'Do not install remote-access apps or share your screen with the sender.',
    });
  }
  if (ids.has('suspicious-link')) {
    steps.push({
      title: 'Avoid the link.',
      description: 'Do not open it or enter details. Visit the official service independently.',
    });
  }
  if (ids.has('kyc-threat') || ids.has('bank-impersonation')) {
    steps.push({
      title: 'Verify with your bank directly.',
      description: 'Use the number on your card or the bank’s official app—not contact details in the message.',
    });
  }
  if (ids.has('digital-arrest')) {
    steps.push({
      title: 'End the call and get support.',
      description: 'There is no legitimate “digital arrest”. Contact someone you trust and report the incident.',
    });
  }
  if (steps.length === 0) {
    steps.push({
      title: 'Verify before acting.',
      description: 'Contact the organisation through its official app or published phone number.',
    });
  }

  steps.push({
    title: 'Save evidence and report if needed.',
    description: 'Keep the message, phone number and payment details. If money was lost, call 1930 promptly.',
  });
  return steps;
}

export function analyzeMessage(message: string): MessageAnalysis {
  const findings = indicatorRules.flatMap((rule) => {
    const phrase = findRulePhrase(message, rule);
    return phrase
      ? [
          {
            id: rule.id,
            phrase,
            title: rule.title,
            explanation: rule.explanation,
          },
        ]
      : [];
  });

  const score = Math.min(
    100,
    findings.reduce((total, finding) => {
      const rule = indicatorRules.find((candidate) => candidate.id === finding.id);
      return total + (rule?.score ?? 0);
    }, 0),
  );
  const riskLevel = score >= 55 ? 'High' : score >= 25 ? 'Medium' : 'Low';
  const topFinding = findings.reduce<AnalysisFinding | undefined>((top, finding) => {
    if (!top) return finding;
    const topScore = indicatorRules.find((rule) => rule.id === top.id)?.score ?? 0;
    const findingScore = indicatorRules.find((rule) => rule.id === finding.id)?.score ?? 0;
    return findingScore > topScore ? finding : top;
  }, undefined);
  const findingIds = new Set(findings.map((finding) => finding.id));
  const category =
    findingIds.has('digital-arrest') && findingIds.has('kyc-threat')
      ? 'Digital arrest and fake KYC scam'
      : findingIds.has('digital-arrest') && findingIds.has('payment-pressure')
        ? 'Digital arrest and payment demand'
        : topFinding
          ? indicatorRules.find((rule) => rule.id === topFinding.id)?.category ??
            'Potential scam'
          : 'No clear pattern detected';

  let summary: string;
  if (findings.length === 0) {
    summary = 'No common warning signs were matched. This does not prove the message is safe.';
  } else if (riskLevel === 'High') {
    summary = 'Several common warning signs were found. Do not pay, reply, or share sensitive details.';
  } else {
    summary = 'This message contains warning signs. Verify it independently before taking action.';
  }

  return {
    score,
    riskLevel,
    category,
    summary,
    reasons: findings.map((finding) => finding.title),
    findings,
    recommendations: makeRecommendations(findings),
  };
}
