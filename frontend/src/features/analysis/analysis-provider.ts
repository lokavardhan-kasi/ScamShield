import { analyzeMessage } from './rule-based-analyzer';
import type { AnalysisResult, MessageAnalysis } from './types';

export interface AnalysisProvider {
  analyze(message: string): Promise<AnalysisResult>;
}

type RuleAnalyzer = (message: string) => MessageAnalysis;

export class RuleBasedAnalysisProvider implements AnalysisProvider {
  constructor(private readonly analyzer: RuleAnalyzer = analyzeMessage) {}

  async analyze(message: string): Promise<AnalysisResult> {
    return {
      kind: 'rule-based',
      analysis: this.analyzer(message),
    };
  }
}

export const analysisProvider: AnalysisProvider = new RuleBasedAnalysisProvider();
