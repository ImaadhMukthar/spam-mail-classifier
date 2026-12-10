# Spamcheck Gmail extension

This Chrome extension classifies the currently open Gmail message with the saved model and displays its spam and not-spam probabilities. Use **Download CSV** to save the message in the project dataset format: the unnamed index column, `label`, `text`, and `label_num`. The popup indicates whether the local model is ready.

The `text` field contains the message subject followed by the visible message body. If a Gmail conversation contains several expanded messages, the last visible message body is used.
Email text is sent only to the local inference service on `127.0.0.1`; it is not uploaded to an external server. The popup follows the browser's light or dark color scheme.

## Start the local model service

From the project folder, install the inference dependencies, download NLTK's English stopword list once, and start the service:

```powershell
python -m pip install -r inference-server\requirements.txt
python -m nltk.downloader stopwords
python inference-server\app.py
```

The service loads `models\model.joblib` and `models\vectorizer.joblib` from the project folder and listens on `127.0.0.1:8765`.

## Load in Chrome

1. Open `chrome://extensions` and enable **Developer mode**.
2. Select **Load unpacked** and choose this `chrome-extension` folder.
3. Open a message in Gmail, click the extension, then choose **Classify email**.

The preprocessing matches the notebook: lowercase, remove punctuation, remove NLTK English stopwords, apply Porter stemming, then transform with the saved count vectorizer. The probabilities are estimates from the trained model, not guarantees.
