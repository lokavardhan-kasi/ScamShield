const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const test = require('node:test');

require.extensions['.ts'] = function loadTypeScript(module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  module._compile(output, filename);
};

const {
  TextEngineAnalysisProvider,
  TextEngineProviderError,
} = require('../src/features/analysis/text-engine-provider.ts');

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return payload;
    },
  };
}

test('provider posts the exact backend request and preserves model output', async () => {
  let request;
  const provider = new TextEngineAnalysisProvider(
    'https://scamshield.example/',
    100,
    async (url, options) => {
      request = { url, options };
      return jsonResponse({
        model_label: 4,
        contains_urls: true,
        url_analysis: 'not_executed',
      });
    },
  );

  assert.deepEqual(await provider.analyze('Check this link: https://example.com'), {
    kind: 'text-engine',
    modelLabel: 4,
    containsUrls: true,
    urlAnalysis: 'not_executed',
  });
  assert.equal(request.url, 'https://scamshield.example/api/v1/analyze/text');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(request.options.body), {
    text: 'Check this link: https://example.com',
  });
});

test('provider reports missing or invalid API configuration', async () => {
  for (const baseUrl of [
    undefined,
    'not-a-url',
    'https://scamshield.example/api/v1',
  ]) {
    const provider = new TextEngineAnalysisProvider(baseUrl, 100, async () => {
      assert.fail('Fetch must not run with invalid configuration.');
    });
    await assert.rejects(
      provider.analyze('message'),
      (error) =>
        error instanceof TextEngineProviderError && error.code === 'configuration',
    );
  }
});

test('provider distinguishes unavailable, timeout and HTTP failures', async () => {
  const unavailableProvider = new TextEngineAnalysisProvider(
    'https://scamshield.example',
    100,
    async () => {
      throw new Error('network down');
    },
  );
  await assert.rejects(
    unavailableProvider.analyze('message'),
    (error) =>
      error instanceof TextEngineProviderError && error.code === 'unavailable',
  );

  const timeoutProvider = new TextEngineAnalysisProvider(
    'https://scamshield.example',
    1,
    async (_url, options) =>
      new Promise((_resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  );
  await assert.rejects(
    timeoutProvider.analyze('message'),
    (error) => error instanceof TextEngineProviderError && error.code === 'timeout',
  );

  const httpProvider = new TextEngineAnalysisProvider(
    'https://scamshield.example',
    100,
    async () => jsonResponse({ detail: 'model unavailable' }, 503),
  );
  await assert.rejects(
    httpProvider.analyze('message'),
    (error) =>
      error instanceof TextEngineProviderError &&
      error.code === 'http' &&
      error.status === 503,
  );
});

test('provider rejects response values outside the backend contract', async () => {
  for (const payload of [
    { model_label: 5, contains_urls: false, url_analysis: 'not_executed' },
    { model_label: 2, contains_urls: false, url_analysis: 'unavailable' },
    { model_label: 2, contains_urls: 'false', url_analysis: 'not_executed' },
    {
      model_label: 2,
      contains_urls: false,
      url_analysis: 'not_executed',
      risk_score: 80,
    },
  ]) {
    const provider = new TextEngineAnalysisProvider(
      'https://scamshield.example',
      100,
      async () => jsonResponse(payload),
    );
    await assert.rejects(
      provider.analyze('message'),
      (error) =>
        error instanceof TextEngineProviderError && error.code === 'invalid-response',
    );
  }
});
