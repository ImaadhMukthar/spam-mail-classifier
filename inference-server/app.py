import re
import string
from pathlib import Path

import joblib
from flask import Flask, jsonify, request
from nltk.corpus import stopwords
from nltk.stem import PorterStemmer
from werkzeug.exceptions import RequestEntityTooLarge


PROJECT_ROOT = Path(__file__).resolve().parent.parent
MODEL_PATH = PROJECT_ROOT / "models" / "model.joblib"
VECTORIZER_PATH = PROJECT_ROOT / "models" / "vectorizer.joblib"
SPAM_CLASS = 1
EXTENSION_ORIGIN = re.compile(r"^chrome-extension://[a-p]{32}$")


def load_stopwords():
    try:
        return set(stopwords.words("english"))
    except LookupError as error:
        raise RuntimeError(
            "NLTK English stopwords are missing. Install them with "
            "`python -m nltk.downloader stopwords`."
        ) from error


if not MODEL_PATH.is_file():
    raise FileNotFoundError(f"Trained model not found: {MODEL_PATH}")
if not VECTORIZER_PATH.is_file():
    raise FileNotFoundError(f"Text vectorizer not found: {VECTORIZER_PATH}")

model = joblib.load(MODEL_PATH)
vectorizer = joblib.load(VECTORIZER_PATH)
stopwords_set = load_stopwords()
stemmer = PorterStemmer()

if SPAM_CLASS not in model.classes_ or 0 not in model.classes_:
    raise ValueError(
        f"Expected model classes 0 (ham) and 1 (spam); got {model.classes_.tolist()}."
    )
if not hasattr(model, "predict_proba"):
    raise TypeError("The loaded model does not support probability predictions.")

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 2 * 1024 * 1024


@app.errorhandler(RequestEntityTooLarge)
def handle_large_email(error):
    return jsonify({"error": "Email text must be smaller than 2 MB."}), 413


def preprocess_email(text):
    words = text.lower().translate(
        str.maketrans("", "", string.punctuation)
    ).split()
    words = [
        stemmer.stem(word)
        for word in words
        if word not in stopwords_set
    ]
    return " ".join(words)


@app.after_request
def add_extension_cors_headers(response):
    origin = request.headers.get("Origin", "")
    if EXTENSION_ORIGIN.fullmatch(origin):
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Methods"] = "POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        response.headers["Vary"] = "Origin"
    return response


@app.route("/health", methods=["GET", "OPTIONS"])
def health():
    if request.method == "OPTIONS":
        return "", 204
    return jsonify({"status": "ok"})


@app.route("/predict", methods=["POST", "OPTIONS"])
def predict():
    if request.method == "OPTIONS":
        return "", 204

    origin = request.headers.get("Origin", "")
    if origin and not EXTENSION_ORIGIN.fullmatch(origin):
        return jsonify({"error": "Requests must come from the Chrome extension."}), 403

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Expected a JSON object containing email text."}), 400

    text = payload.get("text")
    if not isinstance(text, str) or not text.strip():
        return jsonify({"error": "Email text must be a non-empty string."}), 400

    cleaned_text = preprocess_email(text)
    features = vectorizer.transform([cleaned_text])
    prediction = int(model.predict(features)[0])
    probabilities = model.predict_proba(features)[0]
    classes = list(model.classes_)

    spam_probability = float(probabilities[classes.index(SPAM_CLASS)])
    ham_probability = float(probabilities[classes.index(0)])
    return jsonify({
        "label": "spam" if prediction == SPAM_CLASS else "ham",
        "label_num": prediction,
        "spam_probability": spam_probability,
        "ham_probability": ham_probability,
    })


if __name__ == "__main__":
    print("Spam classifier listening on http://127.0.0.1:8765")
    app.run(host="127.0.0.1", port=8765, debug=False, use_reloader=False)
