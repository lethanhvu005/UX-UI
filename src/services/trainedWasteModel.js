let registeredModel = null;

/** Integration point for a model supplied later. No model is bundled yet.
 * Register only after loading a real runtime and its label mapping:
 *   registerTrainedWasteModel({ id: 'waste-model-v1', predict })
 * predict({ photo: { uri }, image: { mimeType, data, width, height } },
 *         { signal, requestId }) returns the same result object as /api/scan.
 * The recognition service calls this model only when Gemini is unavailable or
 * returns invalid output. A valid Gemini response always wins. The caller must
 * translate its labels into GreenSteps material IDs and honor cancellation. */
export function registerTrainedWasteModel(model) {
  if (!model || typeof model.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(model.id) || typeof model.predict !== 'function') {
    throw new TypeError('Mô hình nhận diện cần có định danh và hàm dự đoán hợp lệ.');
  }
  const registration = Object.freeze({ id: model.id, predict: model.predict });
  registeredModel = registration;
  return () => { if (registeredModel === registration) registeredModel = null; };
}

export function getTrainedWasteModel() {
  return registeredModel;
}
