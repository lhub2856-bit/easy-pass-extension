// The listening window: hears one spoken command, sends the words to the page, closes.
const $ = (id) => document.getElementById(id);
const tabId = Number(new URLSearchParams(location.search).get("tab"));
const LOCALES = { en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-ES", it: "it-IT", nl: "nl-NL", pl: "pl-PL" };
const Recognition = self.SpeechRecognition || self.webkitSpeechRecognition;
let done = false;

function finish(text) {
  if (done) return;
  done = true;
  chrome.runtime.sendMessage({ type: "voice-result", tabId, text: text || "" }).catch(() => {});
  setTimeout(() => window.close(), 300);
}

function beep(up = true) {
  try {
    const ctx = new AudioContext();
    [0, 0.14].forEach((delay, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = up ? [660, 880][i] : [880, 660][i];
      gain.gain.value = 0.15;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.11);
    });
  } catch { /* no sound */ }
}

/** Use speech recognition on this computer when Chrome offers it; otherwise Chrome's online service. */
async function makeRecognizer(locale) {
  const rec = new Recognition();
  rec.lang = locale;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  let local = false;
  try {
    if ("processLocally" in rec && Recognition.available) {
      local = (await Recognition.available({ langs: [locale], processLocally: true })) === "available";
      if (local) rec.processLocally = true;
    }
  } catch { local = false; }
  return { rec, local };
}

async function listen(lang) {
  const { rec, local } = await makeRecognizer(LOCALES[lang] || "en-US");
  let finalText = "";
  rec.onstart = () => {
    $("mic").classList.add("on");
    $("title").textContent = "Listening… speak now";
    $("help").textContent = local
      ? "Your voice is turned into text on this computer. Press Escape to close."
      : "Your voice is turned into text by Chrome's speech service (Google). Press Escape to close.";
    beep(true);
  };
  rec.onresult = (event) => {
    const text = [...event.results].map((r) => r[0].transcript).join(" ").trim();
    $("heard").textContent = `“${text}”`;
    if (event.results[event.results.length - 1].isFinal) finalText = text;
  };
  rec.onerror = (event) => {
    if (event.error === "not-allowed" || event.error === "service-not-allowed") return showBlocked();
    if (event.error === "network") $("title").textContent = "No internet for speech. Please try again.";
  };
  rec.onend = () => {
    $("mic").classList.remove("on");
    beep(false);
    if (!$("why").hidden) return;
    $("title").textContent = finalText ? "Got it." : "I did not hear anything.";
    finish(finalText);
  };
  rec.start();
  setTimeout(() => { try { rec.stop(); } catch { /* already stopped */ } }, 12000);
}

function showBlocked() {
  $("why").hidden = false;
  $("title").textContent = "The microphone is blocked";
  $("privacy-line").textContent = "To allow it later: click the lock or settings icon next to the address bar of this window, set Microphone to Allow, then try again.";
  $("allow").hidden = true;
}

async function start() {
  if (!Recognition) {
    $("title").textContent = "This browser cannot listen. Please use Google Chrome.";
    return setTimeout(() => finish(""), 4000);
  }
  const hello = await chrome.tabs.sendMessage(tabId, { type: "voice-hello" }).catch(() => null);
  if (!hello) {
    $("title").textContent = "Easy Pass cannot work on that page. Open a normal website and try again.";
    return setTimeout(() => window.close(), 4000);
  }
  const perm = await navigator.permissions.query({ name: "microphone" }).catch(() => ({ state: "prompt" }));
  if (perm.state === "granted") return listen(hello.lang);
  if (perm.state === "denied") return showBlocked();
  // First time: explain, and ask only when the person clicks.
  $("why").hidden = false;
  $("title").textContent = "One question first";
  $("privacy-line").textContent = "Chrome will now ask: \"Easy Pass wants to use your microphone\". Choose Allow if you are happy with this.";
  $("allow").onclick = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      $("why").hidden = true;
      listen(hello.lang);
    } catch {
      showBlocked();
    }
  };
  $("cancel").onclick = () => window.close();
}

document.addEventListener("keydown", (e) => { if (e.key === "Escape") window.close(); });
start();
