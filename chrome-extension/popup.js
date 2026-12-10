const captureButton = document.querySelector("#capture");
const captureLabel = document.querySelector("#capture-label");
const modelState = document.querySelector("#model-state");
const modelStateLabel = document.querySelector("#model-state-label");
const feedback = document.querySelector("#feedback");
const resultCard = document.querySelector("#result");
const predictionLabel = document.querySelector("#prediction-label");
const spamProbability = document.querySelector("#spam-probability");
const hamProbability = document.querySelector("#ham-probability");
const probabilityMeter = document.querySelector("#probability-meter");
const probabilityFill = document.querySelector("#probability-fill");
const downloadButton = document.querySelector("#download-csv");
let capturedEmail = null;
let classificationResult = null;

const INFERENCE_URL = "http://127.0.0.1:8765/predict";
const HEALTH_URL = "http://127.0.0.1:8765/health";

function setModelState(state, label) {
  modelState.dataset.state = state;
  modelStateLabel.textContent = label;
}

function setFeedback(state, message) {
  feedback.dataset.state = state;
  feedback.textContent = message;
  feedback.hidden = !message;
}

async function checkModel() {
  try {
    const response = await fetch(HEALTH_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Local model health check failed.");
    }

    const result = await response.json();
    if (result.status !== "ok") {
      throw new Error("Local model is not ready.");
    }

    setModelState("ready", "Model ready");
  } catch (error) {
    setModelState("offline", "Model offline");
    setFeedback(
      "error",
      "Start the model with `python inference-server\\app.py` from the project folder."
    );
  }
}

function escapeCsvCell(value) {
  const text = String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function createDatasetCsv(email, result) {
  const header = ["", "label", "text", "label_num"];
  const row = ["", result.label, email.text, result.label_num];

  return [header, row]
    .map((cells) => cells.map(escapeCsvCell).join(","))
    .join("\r\n") + "\r\n";
}

async function downloadEmailCsv(email, result) {
  const csv = `\uFEFF${createDatasetCsv(email, result)}`;
  const url = URL.createObjectURL(new Blob([csv], {
    type: "text/csv;charset=utf-8"
  }));

  try {
    await chrome.downloads.download({
      url,
      filename: "email-capture.csv",
      saveAs: true
    });
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

async function classifyEmail(text) {
  let response;
  try {
    response = await fetch(INFERENCE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    });
  } catch (error) {
    if (error instanceof TypeError) {
      setModelState("offline", "Model offline");
      throw new Error(
        "Can't reach the model. Start `python inference-server\\app.py` from the project folder."
      );
    }
    throw error;
  }

  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error("The local model returned an unreadable response.");
  }

  if (!response.ok) {
    throw new Error(result.error || "The local model could not classify this email.");
  }

  if (
    !["ham", "spam"].includes(result.label) ||
    result.label_num !== (result.label === "spam" ? 1 : 0) ||
    !Number.isFinite(result.spam_probability) ||
    !Number.isFinite(result.ham_probability) ||
    result.spam_probability < 0 ||
    result.spam_probability > 1 ||
    result.ham_probability < 0 ||
    result.ham_probability > 1 ||
    Math.abs(result.spam_probability + result.ham_probability - 1) > 0.001
  ) {
    throw new Error("The local model returned an invalid prediction.");
  }

  setModelState("ready", "Model ready");
  return result;
}

function showClassification(result) {
  const spamPercent = result.spam_probability * 100;
  const hamPercent = result.ham_probability * 100;

  predictionLabel.textContent = result.label === "spam" ? "Spam" : "Not spam";
  predictionLabel.dataset.outcome = result.label;
  spamProbability.textContent = `${spamPercent.toFixed(1)}%`;
  hamProbability.textContent = `${hamPercent.toFixed(1)}%`;
  probabilityMeter.setAttribute("aria-valuenow", spamPercent.toFixed(1));
  probabilityMeter.setAttribute(
    "aria-valuetext",
    `Spam ${spamPercent.toFixed(1)}%, not spam ${hamPercent.toFixed(1)}%`
  );
  probabilityFill.style.width = `${spamPercent}%`;
  resultCard.hidden = false;
}

checkModel();

downloadButton.addEventListener("click", async () => {
  if (!capturedEmail || !classificationResult) {
    return;
  }

  downloadButton.disabled = true;
  try {
    await downloadEmailCsv(capturedEmail, classificationResult);
    setFeedback("success", "CSV downloaded.");
  } catch (error) {
    setFeedback("error", error.message || "Could not download the CSV row.");
  } finally {
    downloadButton.disabled = false;
  }
});

captureButton.addEventListener("click", async () => {
  captureButton.disabled = true;
  captureLabel.textContent = "Classifying...";
  resultCard.hidden = true;
  capturedEmail = null;
  classificationResult = null;
  setFeedback("", "");

  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true
    });

    if (!tab?.id || !tab.url?.startsWith("https://mail.google.com/")) {
      throw new Error("Open Gmail and select an email before capturing it.");
    }

    const response = await chrome.tabs.sendMessage(tab.id, {
      type: "CAPTURE_OPEN_GMAIL_EMAIL"
    });

    if (response?.error) {
      throw new Error(response.error);
    }
    if (!response?.email?.text) {
      throw new Error("Gmail did not return an email message.");
    }

    const email = response.email;
    const prediction = await classifyEmail(email.text);
    capturedEmail = email;
    classificationResult = prediction;
    showClassification(prediction);
    setFeedback("", "");
  } catch (error) {
    setFeedback(
      "error",
      error.message || "Could not capture this email. Reload Gmail and try again."
    );
  } finally {
    captureButton.disabled = false;
    captureLabel.textContent = "Classify open email";
  }
});
