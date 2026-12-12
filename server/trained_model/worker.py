"""Private trained-model inference worker; one JSON request/response per line."""
import os
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
import sys, json, base64, io
from PIL import Image, ImageOps
import numpy as np
import tensorflow as tf

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.environ.get("GREENSTEPS_TRAINED_MODEL_PATH", os.path.join(HERE, "model.keras"))
with open(os.path.join(os.path.dirname(MODEL_PATH), "labels.json"), encoding="utf-8") as fh:
    labels = json.load(fh)
names = labels["class_names"]
vietnamese = labels["class_names_vi"]
if len(names) != 10 or len(vietnamese) != 10:
    raise RuntimeError("Invalid waste labels")
model = tf.keras.models.load_model(MODEL_PATH, compile=False)

MATERIALS = {
    "battery": "battery", "biological": "organic", "cardboard": "carton",
    "clothes": "clothes", "glass": "glass", "paper": "paper",
    "plastic": "plastic", "metal": "unknown", "shoes": "unknown", "trash": "unknown",
}
for line in sys.stdin:
    request = None
    try:
        request = json.loads(line)
        encoded = request["image"]
        if not isinstance(encoded, str) or len(encoded) > 4 * 1024 * 1024 + 32:
            raise ValueError("invalid_image")
        raw = base64.b64decode(encoded, validate=True)
        if len(raw) > 3 * 1024 * 1024:
            raise ValueError("image_too_large")
        with Image.open(io.BytesIO(raw)) as photo:
            if photo.format not in ("JPEG", "PNG", "WEBP") or photo.width * photo.height > 24000000:
                raise ValueError("image_invalid")
            rgb = ImageOps.exif_transpose(photo).convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
            image = np.asarray(rgb, dtype=np.float32)[None, ...] # model includes normalization
        scores = np.asarray(model(image, training=False))[0]
        if scores.shape != (10,) or not np.isfinite(scores).all():
            raise ValueError("prediction_invalid")
        index = int(np.argmax(scores))
        score = float(scores[index])
        material = MATERIALS.get(names[index], "unknown")
        identified = material != "unknown" and score >= 0.75
        answer = {
            "status": "identified" if identified else "uncertain",
            "itemName": vietnamese[index] if identified else "Chưa xác định rõ loại rác",
            "materialId": material if identified else "unknown",
            "confidence": ("high" if score >= 0.95 else "medium") if identified else "low",
            "reason": "Dự đoán từ mô hình đã huấn luyện; hãy kiểm tra trước khi xác nhận.",
            "instructions": [], "warnings": [],
        }
        output = {"id": request["id"], "ok": True, "result": answer}
    except Exception:
        output = {"id": request.get("id") if isinstance(request, dict) else None, "ok": False, "error": "prediction_failed"}
    print(json.dumps(output, ensure_ascii=False), flush=True)
