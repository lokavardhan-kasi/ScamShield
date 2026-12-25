import type { AnalysisProvider } from './analysis-provider';
import type { TextEngineAnalysis, TextEngineModelLabel } from './types';

export const TEXT_ENGINE_REQUEST_TIMEOUT_MS = 120_000;
const TEXT_ENGINE_ENDPOINT = '/api/v1/analyze/text';

export type TextEngineProviderErrorCode =
  | 'configuration'
  | 'timeout'
  | 'unavailable'
  | 'http'
  | 'invalid-response';

export class TextEngineProviderError extends Error {
  constructor(
    readonly code: TextEngineProviderErrorCode,
    message: string,
    readonly status?: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'TextEngineProviderError';
  }
}

type TextEngineResponse = {
  model_label: TextEngineModelLabel;
  contains_urls: boolean;
  url_analysis: 'not_executed';
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isTextEngineModelLabel(value: unknown): value is TextEngineModelLabel {
  return value === 0 || value === 1 || value === 2 || value === 3 || value === 4;
}

function isTextEngineResponse(value: unknown): value is TextEngineResponse {
  return (
    isObject(value) &&
    Object.keys(value).length === 3 &&
    isTextEngineModelLabel(value.model_label) &&
    typeof value.contains_urls === 'boolean' &&
    value.url_analysis === 'not_executed'
  );
}

export class TextEngineAnalysisProvider implements AnalysisProvider {
  constructor(
    private readonly baseUrl: string | undefined = process.env.EXPO_PUBLIC_API_BASE_URL,
    private readonly timeoutMs = TEXT_ENGINE_REQUEST_TIMEOUT_MS,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async analyze(message: string): Promise<TextEngineAnalysis> {
    const endpoint = this.getEndpoint();
    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);

    try {
      let response: Response;
      try {
        response = await this.fetcher(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: message }),
          signal: controller.signal,
        });
      } catch (error) {
        if (timedOut) {
          throw this.createTimeoutError(error);
        }
        throw new TextEngineProviderError(
          'unavailable',
          'Could not reach the Text Engine service.',
          undefined,
          { cause: error },
        );
      }

      if (!response.ok) {
        throw new TextEngineProviderError(
          'http',
          `Text Engine request failed with HTTP ${response.status}.`,
          response.status,
        );
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch (error) {
        if (timedOut) {
          throw this.createTimeoutError(error);
        }
        throw new TextEngineProviderError(
          'invalid-response',
          'Text Engine returned invalid JSON.',
          undefined,
          { cause: error },
        );
      }

      if (!isTextEngineResponse(payload)) {
        throw new TextEngineProviderError(
          'invalid-response',
          'Text Engine returned an unsupported response.',
        );
      }

      return {
        kind: 'text-engine',
        modelLabel: payload.model_label,
        containsUrls: payload.contains_urls,
        urlAnalysis: payload.url_analysis,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  private getEndpoint(): string {
    const baseUrl = this.baseUrl?.trim().replace(/\/+$/, '');
    if (!baseUrl) {
      throw new TextEngineProviderError(
        'configuration',
        'Text Engine service URL is not configured.',
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(baseUrl);
    } catch (error) {
      throw new TextEngineProviderError(
        'configuration',
        'Text Engine service URL is invalid.',
        undefined,
        { cause: error },
      );
    }

    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      !parsed.host ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      throw new TextEngineProviderError(
        'configuration',
        'Text Engine service URL must be an HTTP(S) origin without credentials or a path.',
      );
    }

    return `${baseUrl}${TEXT_ENGINE_ENDPOINT}`;
  }

  private createTimeoutError(cause: unknown): TextEngineProviderError {
    return new TextEngineProviderError(
      'timeout',
      'Text Engine request timed out.',
      undefined,
      { cause },
    );
  }
}

export function getTextEngineErrorMessage(error: unknown): string {
  if (!(error instanceof TextEngineProviderError)) {
    return 'Could not analyze or save this message. Please try again.';
  }

  if (error.code === 'configuration') {
    return 'Text Engine is not configured for this app build.';
  }
  if (error.code === 'timeout') {
    return 'Text Engine is taking longer than expected. Please try again.';
  }
  if (error.code === 'unavailable') {
    return 'Could not reach Text Engine. Check your connection and try again.';
  }
  if (error.code === 'http' && error.status === 422) {
    return 'Text Engine could not accept this message. Check its length and try again.';
  }
  if (error.code === 'http' && error.status === 503) {
    return 'Text Engine is temporarily unavailable. Please try again shortly.';
  }
  if (error.code === 'http' && error.status === 500) {
    return 'Text Engine could not analyze this message. Please try again.';
  }
  return 'Text Engine returned an invalid response. Please try again later.';
}

export const textEngineAnalysisProvider: AnalysisProvider =
  new TextEngineAnalysisProvider();
