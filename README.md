# Spamcheck

A Gmail Chrome extension that classifies emails as spam or not-spam using a local machine learning model. Open an email, click **Classify email**, and you get spam/not-spam probabilities plus an option to export the result as CSV.

> **This is a prototype — version one.** It works, but a real deployment would need better data, a more robust model, and a lot more polish.

## Privacy

Everything runs locally. Your email text never leaves your machine — it goes from Gmail → the extension → a local Flask server on `127.0.0.1:8765` → the model → back to the extension. No external APIs, no logging, no telemetry.

## Limitations

- **Small, generic dataset** — trained on a public spam/ham CSV, not university emails
- **Random forest + count vectorizer** — decent baseline, but not state-of-the-art
- **No active learning** — misclassifications don't feed back into the model
- **English only** — preprocessing assumes English stopwords and stemming
- **Gmail-only** — the content script targets Gmail's DOM structure specifically
- **UI is rough** — functional but not something you'd want to show anyone

## Future Plans

- **University-localized model** — retrain on emails from my student inbox. The goal: a classifier tuned to the actual spam, phishing, and promo emails hitting our university addresses. What one student flags becomes training data for everyone.
- **Full UI redesign** — the current popup is a placeholder. Planning a clean, professional interface that feels like a legitimate security tool.

## Requirements

- Python 3.9+
- Chrome 100+ (Manifest V3)
- Windows / macOS / Linux (tested on Windows)

## Project Layout

```
data/
  spam_ham_dataset.csv
models/
  model.joblib
  vectorizer.joblib
notebooks/
  Spam_mail_classifier.ipynb
chrome-extension/
  manifest.json
  content.js
  popup.html
  popup.css
  popup.js
inference-server/
  app.py
  requirements.txt
```

The dataset has `label`, `text`, and `label_num` columns. `ham = 0`, `spam = 1`.

## Running It

From the project root:

```powershell
python -m pip install -r inference-server\requirements.txt
python -m nltk.downloader stopwords
python inference-server\app.py
```

Leave that terminal running. The server loads the model and vectorizer from `models\` and listens on `127.0.0.1:8765`.

### Load the Extension

1. Open `chrome://extensions` → enable **Developer mode**
2. **Load unpacked** → select `chrome-extension\`
3. Open an email in Gmail → click the Spamcheck extension → **Classify email**
4. **Download CSV** exports the prediction if you want it

The extension grabs the open message text, sends it to the local server, which runs the same preprocessing as the notebook (lowercase, strip punctuation, remove English stopwords, Porter stem) → count vectorizer → random forest → probabilities back to the popup.

## Retraining

Open `notebooks\Spam_mail_classifier.ipynb` in Google Colab. It reads `data\spam_ham_dataset.csv`, trains, and prompts you to download `model.joblib` and `vectorizer.joblib`. Drop those into this project's `models\` folder and restart the server.
