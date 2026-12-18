// The toolbar popup: what Easy Pass is doing on this website, with big clear buttons.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function button(label, onClick, ghost = false) {
  const b = document.createElement("button");
  b.textContent = label;
  if (ghost) b.className = "ghost";
  b.addEventListener("click", onClick);
  $("buttons").appendChild(b);
}

async function send(type) {
  const tab = await activeTab();
  await chrome.tabs.sendMessage(tab.id, { type }).catch(() => {});
  setTimeout(render, 300);
}

async function render() {
  $("buttons").innerHTML = "";
  const { pass } = await chrome.storage.local.get("pass");
  if (pass?.name) $("title").textContent = `Easy Pass · ${pass.name}`;
  const tab = await activeTab();
  const status = tab?.id ? await chrome.tabs.sendMessage(tab.id, { type: "status" }).catch(() => null) : null;

  if (!pass) {
    $("status").textContent = "You have no Easy Pass yet. Make one in one minute.";
    button("Make my Easy Pass", () => chrome.runtime.openOptionsPage());
    return;
  }
  if (!status) {
    $("status").textContent = "Easy Pass cannot work on this page (browser pages are protected). Open a normal website, or reload this page.";
    button("Edit my pass", () => chrome.runtime.openOptionsPage(), true);
    return;
  }
  if (status.ready) {
    $("status").innerHTML = status.shared
      ? `<span class="ok">${esc(status.siteName)} is using your Easy Pass.</span> Its page and AI helper follow your needs.`
      : `${esc(status.siteName)} can use Easy Pass. You have not shared it here.`;
    status.shared ? button("Stop sharing with this website", () => send("stop-sharing"), true) : button("Share my pass with this website", () => send("share"));
  } else {
    $("status").innerHTML = `Comfort mode is <b>${status.comfort ? "on" : "off"}</b> on ${esc(status.siteName)}.`;
    button(status.comfort ? "Turn comfort off here" : "Turn comfort on here", () => send("toggle-comfort"), status.comfort);
  }
  status.reading ? button("Stop reading", () => send("stop-reading")) : button("Read this page to me", () => send("read"));
  button("🎤 Speak a command (Alt+Shift+S)", () => { chrome.runtime.sendMessage({ type: "listen", tabId: tab.id }).catch(() => {}); window.close(); });
  button("Explain this page simply", async () => { await send("explain"); window.close(); });
  button("Edit my pass", () => chrome.runtime.openOptionsPage(), true);
}

render();
