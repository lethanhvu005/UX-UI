import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as image from '../src/services/scanImage.js';
import * as models from '../src/services/trainedWasteModel.js';

// Replace only native runtime adapters; execute the actual production pipeline.
let source = await readFile(new URL('../src/services/wasteRecognition.js', import.meta.url), 'utf8');
source = source
  .replace("import Constants from 'expo-constants';", "const Constants = {expoConfig:{hostUri:'192.168.1.10:8081'}};")
  .replace("import { Platform } from 'react-native';", "const Platform = {OS:'ios'};");
for (const file of ['gemini.js', 'scanImage.js', 'trainedWasteModel.js', 'itemName.js']) {
  source = source.replace(`'./${file}'`, JSON.stringify(new URL(`../src/services/${file}`, import.meta.url).href));
  source = source.replace(`'./${file.replace(/\\.js$/, '')}'`, JSON.stringify(new URL(`../src/services/${file}`, import.meta.url).href));
}
const client = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const jpeg = (await readFile(new URL('../assets/figma/bin_green.jpg', import.meta.url))).toString('base64');
const prepared = { mimeType: 'image/jpeg', data: jpeg, width: 120, height: 150 };
const photo = { uri: 'file:///selected-photo.jpg', width: 4000, height: 3000, exif: { private: 'source metadata' } };
const requestId = 'scan-test-1';
const result = { status: 'identified', itemName: 'Chai nhựa', materialId: 'plastic', confidence: 'high', reason: 'Vật có thân chai bằng nhựa.', instructions: ['Làm sạch và để khô.'], warnings: [] };
const reply = extra => ({ requestId, provider: 'gemini', model: 'gemini-3.5-flash-lite', result, ...extra });
const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, text: async () => JSON.stringify(body) });
const options = extra => ({ requestId, baseUrl: 'https://gateway.example.com', prepareImage: async () => prepared, fetchImpl: async () => response(reply()), ...extra });
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const never = () => new Promise(() => {});
const flush = () => new Promise(resolve => setImmediate(resolve));

test('Selected image is sent only as bounded JPEG to the gateway and valid Gemini output wins over a conflicting model', async () => {
  let request, predictions = 0;
  const actual = await client.recognizeWastePhoto(photo, options({
    trainedModel: { id: 'future-v1', predict: async () => { predictions++; return { ...result, materialId: 'organic' }; } },
    fetchImpl: async (url, init) => { request = { url, init }; return response(reply({ extraPrivate: 'drop-this', result: { ...result, rawImage: 'drop-this' } })); },
  }));
  assert.equal(request.url, 'https://gateway.example.com/api/scan');
  assert.deepEqual(JSON.parse(request.init.body), { requestId, image: { mimeType: 'image/jpeg', data: jpeg } });
  assert.deepEqual(request.init.headers, { 'Content-Type': 'application/json', Accept: 'application/json' });
  assert.equal(request.init.credentials, 'omit'); assert.equal(request.init.redirect, 'error');
  assert.equal(request.init.body.includes(photo.uri), false); assert.equal(request.init.body.includes('metadata'), false);
  assert.deepEqual(actual, reply()); assert.equal(predictions, 0);
  assert.equal(JSON.stringify(actual).includes('drop-this'), false);
});

test('Uncertain and not-waste Gemini answers remain authoritative; low-confidence classification is never promoted', async () => {
  let predictions = 0;
  const trainedModel = { id: 'future-v1', predict: async () => { predictions++; return result; } };
  for (const status of ['uncertain', 'not_waste']) {
    const actual = await client.recognizeWastePhoto(photo, options({ trainedModel, fetchImpl: async () => response(reply({ result: { ...result, status, materialId: 'unknown' } })) }));
    assert.equal(actual.provider, 'gemini'); assert.equal(actual.result.status, status); assert.equal(actual.result.materialId, 'unknown');
  }
  assert.equal(predictions, 0);
  assert.equal(client.normalizeWasteRecognitionResult({ ...result, confidence: 'low' }).status, 'uncertain');
  assert.equal(client.normalizeWasteRecognitionResult({ ...result, materialId: 'unknown' }).status, 'uncertain');
  assert.equal(client.normalizeWasteRecognitionResult({ ...result, status: 'not_waste' }).materialId, 'unknown');
});

test('No model is invented; a registered model can provide a validated fallback when Gemini is unavailable', async () => {
  assert.equal(models.getTrainedWasteModel(), null);
  await assert.rejects(client.recognizeWastePhoto(photo, options({ fetchImpl: async () => { throw new Error('private transport diagnostics'); } })), e => e.code === 'NETWORK' && !e.message.includes('private'));
  let inputs;
  const removeFirst = models.registerTrainedWasteModel({ id: 'old-model', predict: async () => result });
  const removeCurrent = models.registerTrainedWasteModel({ id: 'waste-v1', predict: async (input, context) => { inputs = { input, context }; return { ...result, materialId: 'organic', itemName: 'Vỏ chuối' }; } });
  removeFirst(); assert.equal(models.getTrainedWasteModel().id, 'waste-v1');
  try {
    const actual = await client.recognizeWastePhoto(photo, options({ fetchImpl: async () => response({ error: { code: 'RATE_LIMITED' } }, 429) }));
    assert.equal(actual.provider, 'trained-model'); assert.equal(actual.model, 'waste-v1'); assert.equal(actual.result.materialId, 'organic');
    assert.deepEqual(inputs.input, { photo: { uri: photo.uri }, image: prepared }); assert.equal(inputs.context.requestId, requestId);
    assert.ok(inputs.context.signal instanceof AbortSignal);
  } finally { removeCurrent(); }
  assert.equal(models.getTrainedWasteModel(), null);
  assert.throws(() => models.registerTrainedWasteModel({ id: 'bad model / path', predict() {} }));
});

test('Bad images, invalid requests and blocked content do not invoke Gemini or the model fallback', async () => {
  let requests = 0, predictions = 0;
  const trainedModel = { id: 'future-v1', predict: async () => { predictions++; return result; } };
  const fetchImpl = async () => { requests++; return response(reply()); };
  for (const bad of [{ uri: 'https://private.example.com/image.jpg' }, { uri: 'data:image/svg+xml;base64,PHN2Zz4=' }, { uri: '' }]) {
    await assert.rejects(client.recognizeWastePhoto(bad, options({ fetchImpl, trainedModel })), e => e.code === 'INVALID_IMAGE');
  }
  await assert.rejects(client.recognizeWastePhoto(photo, options({ requestId: '', fetchImpl, trainedModel })), e => e.code === 'INVALID_REQUEST');
  await assert.rejects(client.recognizeWastePhoto(photo, options({ prepareImage: async () => ({ ...prepared, width: 1601 }), fetchImpl, trainedModel })), e => e.code === 'INVALID_IMAGE');
  assert.equal(requests, 0); assert.equal(predictions, 0);
  for (const [code, status] of [['INVALID_IMAGE', 400], ['IMAGE_TOO_LARGE', 413], ['CONTENT_BLOCKED', 422]]) {
    await assert.rejects(client.recognizeWastePhoto(photo, options({ trainedModel, fetchImpl: async () => response({ error: { code, message: 'raw private message' } }, status) })), e => e.code === code && !e.message.includes('raw'));
  }
  assert.equal(predictions, 0);
});

test('Result validation rejects mismatched, oversized and malformed replies without exposing raw provider errors', async () => {
  const malformed = [
    reply({ requestId: 'wrong-request' }), reply({ provider: 'another-provider' }), reply({ model: 'bad model' }),
    reply({ result: { ...result, materialId: 'made-up-material' } }),
    reply({ result: { ...result, itemName: 'x'.repeat(121) } }),
    reply({ result: { ...result, instructions: ['x'.repeat(301)] } }),
    reply({ result: { ...result, warnings: Array(5).fill('warning') } }),
  ];
  for (const body of malformed) await assert.rejects(client.recognizeWastePhoto(photo, options({ fetchImpl: async () => response(body) })), e => e.code === 'BAD_RESPONSE');
  await assert.rejects(client.recognizeWastePhoto(photo, options({ fetchImpl: async () => ({ ok: true, status: 200, text: async () => 'x'.repeat(32769) }) })), e => e.code === 'BAD_RESPONSE');
  await assert.rejects(client.recognizeWastePhoto(photo, options({ fetchImpl: async () => response({ error: { code: 'AUTH_FAILED', message: 'secret-key private-image-data' } }, 401) })), e => e.code === 'AUTH_FAILED' && !JSON.stringify(e).includes('secret-key') && !e.message.includes('private-image'));
  for (const predict of [async () => ({ ...result, materialId: 'invalid' }), async () => { throw new Error('local tensor secret'); }]) {
    await assert.rejects(client.recognizeWastePhoto(photo, options({ trainedModel: { id: 'future-v1', predict }, fetchImpl: async () => { throw new Error('upstream'); } })), e => e.code === 'NETWORK' && !e.message.includes('tensor'));
  }
});

test('Whole operation and gateway deadlines settle hung preparation, fetch, response bodies and model inference', { timeout: 2500 }, async () => {
  for (const patch of [{ prepareImage: never }, { fetchImpl: never }, { fetchImpl: async () => ({ ok: true, status: 200, text: never }) }]) {
    await assert.rejects(client.recognizeWastePhoto(photo, options({ ...patch, timeoutMs: 15, geminiTimeoutMs: 10 })), e => e.code === 'TIMEOUT');
  }
  const fallback = await client.recognizeWastePhoto(photo, options({ timeoutMs: 200, geminiTimeoutMs: 5, fetchImpl: never, trainedModel: { id: 'future-v1', predict: async () => result } }));
  assert.equal(fallback.provider, 'trained-model');
  await assert.rejects(client.recognizeWastePhoto(photo, options({ timeoutMs: 20, geminiTimeoutMs: 5, fetchImpl: never, trainedModel: { id: 'future-v1', predict: never } })), e => e.code === 'TIMEOUT');
});

test('Cancellation during preparation, provider or fallback ignores late results and never starts the next stage', async () => {
  let requests = 0, predictions = 0;
  const preparedLater = deferred(), controller = new AbortController();
  const pending = client.recognizeWastePhoto(photo, options({ signal: controller.signal, prepareImage: () => preparedLater.promise, fetchImpl: async () => { requests++; return response(reply()); } }));
  await flush(); controller.abort(); await assert.rejects(pending, e => e.code === 'CANCELLED');
  preparedLater.resolve(prepared); await flush(); assert.equal(requests, 0);
  const responseLater = deferred(), duringFetch = new AbortController();
  const fetching = client.recognizeWastePhoto(photo, options({ signal: duringFetch.signal, fetchImpl: () => responseLater.promise, trainedModel: { id: 'future-v1', predict: async () => { predictions++; return result; } } }));
  await flush(); duringFetch.abort(); await assert.rejects(fetching, e => e.code === 'CANCELLED');
  responseLater.resolve(response(reply())); await flush(); assert.equal(predictions, 0);
  const predictionLater = deferred(), entered = deferred(), duringModel = new AbortController();
  const predicting = client.recognizeWastePhoto(photo, options({ signal: duringModel.signal, fetchImpl: async () => { throw new Error('offline'); }, trainedModel: { id: 'future-v1', predict: () => { entered.resolve(); return predictionLater.promise; } } }));
  await entered.promise; duringModel.abort(); await assert.rejects(predicting, e => e.code === 'CANCELLED');
  predictionLater.resolve(result); await flush();
});

function manipulatorFixture({ width = 120, height = 150, save, render } = {}) {
  const calls = { load: 0, rendered: 0, saved: [], resized: [], discarded: [], imageReleases: 0, contextReleases: 0 };
  const rendered = { width, height, release: () => calls.imageReleases++, saveAsync: async opts => { calls.saved.push(opts); return save ? save(opts, calls) : { base64: jpeg, width, height, uri: 'blob:temporary-prepared' }; } };
  const context = { renderAsync: async () => { calls.rendered++; return render ? render(calls, rendered) : rendered; }, resize: size => calls.resized.push(size), release: () => calls.contextReleases++ };
  return { calls, loadImpl: async () => { calls.load++; return { SaveFormat: { JPEG: 'jpeg' }, ImageManipulator: { manipulate: (uri, bounds) => { calls.uri = uri; calls.bounds = bounds; return context; } } }; }, discardImpl: async (uri, original) => calls.discarded.push({ uri, original }) };
}

test('Image preparation uses bounded decode and JPEG re-encoding, cleans temporary images and keeps the original intact', async () => {
  const fixture = manipulatorFixture();
  const actual = await image.prepareScanImage(photo, fixture); await flush();
  assert.deepEqual(actual, prepared);
  assert.deepEqual(fixture.calls.bounds, { maxWidth: 1600, maxHeight: 1600 });
  assert.equal(fixture.calls.uri, photo.uri); assert.deepEqual(fixture.calls.saved, [{ format: 'jpeg', compress: 0.78, base64: true }]);
  assert.deepEqual(fixture.calls.discarded, [{ uri: 'blob:temporary-prepared', original: photo.uri }]);
  assert.equal(fixture.calls.contextReleases, 1); assert.equal(fixture.calls.imageReleases, 1);
  for (const uri of ['blob:selected-original', 'data:image/png;base64,aGVsbG8=', 'content://selected/image']) {
    const next = manipulatorFixture(); await image.prepareScanImage({ uri }, next); assert.equal(next.calls.uri, uri);
  }
});

test('Image preparation enforces output dimensions, size and signature rather than trusting hints or encoder success', async () => {
  const resized = manipulatorFixture({ width: 3200, height: 1800, render: (calls, original) => calls.rendered === 1 ? original : { width: 1600, height: 900, release() {}, saveAsync: async () => ({ base64: jpeg, width: 1600, height: 900 }) } });
  const actual = await image.prepareScanImage({ ...photo, width: 10, height: 10 }, resized);
  assert.equal(actual.width, 1600); assert.equal(actual.height, 900); assert.deepEqual(resized.calls.resized, [{ width: 1600 }]);
  const tooLarge = '/9j/' + 'A'.repeat(4 * 1024 * 1024);
  const retries = manipulatorFixture({ save: (_, calls) => ({ base64: calls.saved.length === 1 ? tooLarge : jpeg, width: 120, height: 150 }) });
  await image.prepareScanImage(photo, retries); assert.deepEqual(retries.calls.saved.map(x => x.compress), [0.78, 0.55]);
  await assert.rejects(image.prepareScanImage(photo, manipulatorFixture({ save: () => ({ base64: tooLarge, width: 120, height: 150 }) })), e => e.code === 'IMAGE_TOO_LARGE');
  await assert.rejects(image.prepareScanImage(photo, manipulatorFixture({ save: () => ({ base64: 'aGVsbG8=', width: 120, height: 150 }) })), e => e.code === 'INVALID_IMAGE');
  await assert.rejects(image.prepareScanImage({ uri: 'https://example.com/remote.jpg' }, manipulatorFixture()), e => e.code === 'INVALID_IMAGE');
});

test('Preparation timeout and cancellation settle even when native loading ignores the signal', { timeout: 1500 }, async () => {
  await assert.rejects(image.prepareScanImage(photo, { loadImpl: never, timeoutMs: 5 }), e => e.code === 'IMAGE_PREPARATION');
  const loaded = deferred(), controller = new AbortController(), fixture = manipulatorFixture();
  const pending = image.prepareScanImage(photo, { signal: controller.signal, loadImpl: () => loaded.promise });
  controller.abort(); await assert.rejects(pending, e => e.code === 'CANCELLED');
  loaded.resolve(await fixture.loadImpl()); await flush(); assert.equal(fixture.calls.rendered, 0);
});
