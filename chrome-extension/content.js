function getVisibleMessageBodies() {
  return Array.from(document.querySelectorAll(".a3s"))
    .filter((element) => element.getClientRects().length > 0)
    .map((element) => element.innerText.trim())
    .filter(Boolean);
}

function captureOpenEmail() {
  const subjectElement = document.querySelector("h2.hP");
  const subject = subjectElement?.innerText.trim() || "(no subject)";
  const messageBodies = getVisibleMessageBodies();
  const body = messageBodies[messageBodies.length - 1];

  if (!body) {
    throw new Error("Open an email in Gmail before capturing it.");
  }

  return {
    subject,
    text: `Subject: ${subject}\n${body}`
  };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type !== "CAPTURE_OPEN_GMAIL_EMAIL") {
    return false;
  }

  try {
    sendResponse({ email: captureOpenEmail() });
  } catch (error) {
    sendResponse({ error: error.message });
  }

  return false;
});
