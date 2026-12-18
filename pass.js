// The pass maker page: make, change or delete the Easy Pass, and manage websites and the key.
const Core = globalThis.EasyPassCore;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const DEMO = { name: "Ingrid", largeText: true, highContrast: true, simpleWords: true, stepFree: true, budgetEuros: 40, language: "en", currency: "EUR" };
const BOXES = ["largeText", "highContrast", "simpleWords", "stepFree"];

for (const [code, label] of Object.entries(Core.LANGUAGES)) $("language").add(new Option(label, code));
for (const [code, label] of Object.entries(Core.CURRENCIES)) $("currency").add(new Option(label, code));

function readForm() {
  const raw = { name: $("name").value, language: $("language").value, currency: $("currency").value, budgetEuros: $("budgetEuros").value };
  BOXES.forEach((k) => { raw[k] = $(k).checked; });
  return Core.clean(raw);
}

function fillForm(pass, note) {
  $("name").value = pass.name || "";
  BOXES.forEach((k) => { $(k).checked = !!pass[k]; });
  $("budgetEuros").value = typeof pass.budgetEuros === "number" ? pass.budgetEuros : "";
  $("language").value = pass.language;
  $("currency").value = pass.currency;
  if (note !== undefined) $("privateNote").value = note;
  preview();
}

function preview() {
  const items = Core.describe(readForm());
  $("preview").innerHTML = `<b>A website you say yes to sees only:</b><ul>${(items.length ? items : ["No needs chosen yet"]).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
    <p class="small">Not your private note. Not your key.</p>`;
}

function flash(el, text) {
  el.textContent = text;
  setTimeout(() => { el.textContent = ""; }, 4000);
}

async function save(pass, note) {
  await chrome.storage.local.set({ pass, privateNote: String(note || "").slice(0, 200) });
  flash($("saved"), "Saved. Open any website to see it work.");
}

$("maker").addEventListener("input", preview);
$("maker").addEventListener("submit", (e) => { e.preventDefault(); save(readForm(), $("privateNote").value); });
$("demo").addEventListener("click", () => { fillForm(Core.clean(DEMO), ""); save(Core.clean(DEMO), ""); });

async function saveSettings() {
  await chrome.storage.local.set({ settings: {
    comfortEverywhere: $("comfortEverywhere").checked, helperButton: $("helperButton").checked,
    voiceRate: Number($("voiceRate").value), voiceVolume: Number($("voiceVolume").value),
  } });
}
["comfortEverywhere", "helperButton", "voiceRate", "voiceVolume"].forEach((id) => $(id).addEventListener("change", saveSettings));

$("saveKey").addEventListener("click", async () => {
  const key = $("groqKey").value.trim();
  if (!key) return flash($("keySaved"), "Please paste your key first.");
  await chrome.storage.local.set({ groqKey: key });
  $("groqKey").value = "";
  $("groqKey").placeholder = "Key saved (hidden)";
  flash($("keySaved"), "Key saved in this browser.");
});
$("removeKey").addEventListener("click", async () => {
  await chrome.storage.local.remove("groqKey");
  $("groqKey").placeholder = "gsk_...";
  flash($("keySaved"), "Key removed.");
});

$("wipe").addEventListener("click", async () => {
  if (!confirm("Delete your Easy Pass, private note, key and all website permissions from this browser?")) return;
  await chrome.storage.local.clear();
  location.reload();
});

async function renderSites() {
  const { sites = {} } = await chrome.storage.local.get("sites");
  const shared = Object.entries(sites).filter(([, r]) => r.allowed === true);
  $("sites").innerHTML = shared.length
    ? shared.map(([key, r]) => `<li><span><b>${esc(r.siteName || key)}</b><br><span class="small">${esc(key)} · since ${esc(new Date(r.at).toLocaleString())}</span></span>
        <button class="ghost" data-key="${esc(key)}">Stop sharing</button></li>`).join("")
    : `<li class="small">No websites yet.</li>`;
  $("sites").querySelectorAll("button[data-key]").forEach((b) => b.addEventListener("click", async () => {
    const { sites: all = {} } = await chrome.storage.local.get("sites");
    all[b.dataset.key] = { ...all[b.dataset.key], allowed: false, at: new Date().toISOString() };
    await chrome.storage.local.set({ sites: all });
  }));
}

chrome.storage.onChanged.addListener((changes) => { if (changes.sites) renderSites(); });

(async () => {
  const data = await chrome.storage.local.get(["pass", "privateNote", "settings", "groqKey"]);
  fillForm(data.pass ? Core.clean(data.pass) : Core.clean({}), data.privateNote || "");
  const settings = { comfortEverywhere: true, helperButton: true, voiceRate: 0.9, voiceVolume: 1, ...(data.settings || {}) };
  $("voiceRate").value = String(settings.voiceRate);
  $("voiceVolume").value = String(settings.voiceVolume);
  $("comfortEverywhere").checked = settings.comfortEverywhere;
  $("helperButton").checked = settings.helperButton;
  if (data.groqKey) $("groqKey").placeholder = "Key saved (hidden)";
  renderSites();
})();
