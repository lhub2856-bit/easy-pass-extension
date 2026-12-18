// Easy Pass background: opens the pass page, runs the keyboard shortcut, and makes the
// one outside call the extension can make: "Explain simply" to Groq, with the person's own key.
importScripts("core.js");

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b";

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === "install") chrome.runtime.openOptionsPage().catch(() => {});
});

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  if (!tab?.id) return;
  if (command === "voice-command") return openListener(tab.id).catch(() => {});
  const type = command === "read-page" ? "read-page" : "toggle-comfort";
  chrome.tabs.sendMessage(tab.id, { type }).catch(() => {});
});

/** A small Easy Pass window that listens for one spoken command, then closes. */
async function openListener(tabId) {
  await chrome.windows.create({ url: `listen.html?tab=${tabId}`, type: "popup", width: 520, height: 420, focused: true });
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.type === "open-pass") {
    chrome.runtime.openOptionsPage().catch(() => {});
    reply({ ok: true });
    return false;
  }
  if (msg.type === "listen" && (msg.tabId || _sender.tab?.id)) {
    openListener(msg.tabId || _sender.tab.id).catch(() => {});
    reply({ ok: true });
    return false;
  }
  if (msg.type === "voice-result") {
    chrome.tabs.sendMessage(Number(msg.tabId), { type: "voice-command", text: String(msg.text || "").slice(0, 300) }).catch(() => {});
    reply({ ok: true });
    return false;
  }
  if (msg.type === "ask") {
    askAboutPage(String(msg.question || "").slice(0, 300), String(msg.text || "").slice(0, 5000), msg.language).then(reply, (e) => reply({ error: "Something went wrong. Please try again." }));
    return true;
  }
  if (msg.type === "explain") {
    explainSimply(String(msg.text || "").slice(0, 5000), msg.language).then(reply, (e) => reply({ error: "Something went wrong. Please try again." }));
    return true;
  }
  return false;
});

function explainSimply(text, language) {
  const langName = EasyPassCore.LANGUAGES[language] || "English";
  return callGroq(`You help an older person who finds websites hard. Explain the text below in ${langName}, in very simple words. ` +
    "Use at most 6 short sentences. Say what the page is for and what the person can do next. " +
    "Never invent prices, dates or facts that are not in the text. If something is important, like a price or a deadline, say it clearly.", text);
}

function askAboutPage(question, text, language) {
  const langName = EasyPassCore.LANGUAGES[language] || "English";
  return callGroq(`You help an older or blind person use a website by voice. Answer their question in ${langName}, in at most 4 short, simple sentences. ` +
    "Use only the page text below. If the answer is not in the page, say so kindly and suggest a voice command such as: list links, or read the page. " +
    "Never invent prices, dates or facts.", `Question: ${question}\n\nPage text:\n${text}`);
}

async function callGroq(systemPrompt, userText) {
  const { groqKey } = await chrome.storage.local.get("groqKey");
  if (!groqKey) {
    return { error: "To use Explain simply or ask questions, add your free Groq key in Easy Pass > Edit my pass > AI helper. Read to me works without a key." };
  }
  const body = {
    model: MODEL,
    temperature: 0.3,
    max_tokens: 700,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userText },
    ],
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(GROQ_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${groqKey}` },
        body: JSON.stringify(body),
      });
      if (res.status === 429 && attempt === 0) { await new Promise((r) => setTimeout(r, 4000)); continue; }
      if (res.status === 401) return { error: "Your Groq key did not work. Please check it in Edit my pass." };
      if (!res.ok) return { error: `The AI helper is busy (error ${res.status}). Please try again in a minute.` };
      const json = await res.json();
      const out = json.choices?.[0]?.message?.content?.trim();
      return out ? { text: out } : { error: "The AI helper gave no answer. Please try again." };
    } catch {
      return { error: "Could not reach the AI helper. Check your internet and try again." };
    }
  }
  return { error: "The AI helper is busy. Please try again in a minute." };
}
