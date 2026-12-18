// Easy Pass on every website.
//
// On any website: "comfort mode" makes the page easier to read (bigger text, strong
// contrast, calm pages, clear links), plus "Read to me" and "Explain simply".
// On a website that speaks Easy Pass (it has <meta name="easy-pass">, or it is one of
// the known Easy Pass sites): ask once, and only after a yes, hand the pass to the
// website so its own page and AI agent adapt. The private note never leaves the extension.

(() => {
  if (window.top !== window || window.__easyPassLoaded) return;
  window.__easyPassLoaded = true;

  const Core = globalThis.EasyPassCore;
  const KEY = Core.siteKey(location.href);
  const state = { pass: null, settings: {}, record: {}, ready: null, panelOpen: false, reading: false };

  // ---------- talking to the extension safely ----------

  // After the extension is reloaded or updated, old tabs lose their link to it.
  // These helpers stop quietly instead of filling the Errors page.
  const alive = () => { try { return !!chrome.runtime?.id; } catch (_) { return false; } };
  async function safeSend(message) {
    if (!alive()) return { error: "Easy Pass was updated. Please reload this page." };
    try { return await chrome.runtime.sendMessage(message); }
    catch (_) { return { error: "Easy Pass could not answer. Please reload this page." }; }
  }

  // ---------- storage ----------

  const DEFAULT_SETTINGS = { comfortEverywhere: true, helperButton: true, voiceRate: 0.9, voiceVolume: 1 };

  async function load() {
    const data = await chrome.storage.local.get(["pass", "sites", "settings"]);
    state.pass = data.pass ? Core.clean(data.pass) : null;
    state.settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
    state.record = (data.sites || {})[KEY] || {};
  }

  async function saveRecord(changes) {
    const { sites = {} } = await chrome.storage.local.get("sites");
    sites[KEY] = { ...(sites[KEY] || {}), siteName: siteName(), ...changes, at: new Date().toISOString() };
    await chrome.storage.local.set({ sites });
  }

  function siteName() {
    return state.ready?.siteName || document.title.split(/[|–—-]/)[0].trim().slice(0, 40) || location.host;
  }

  // ---------- which websites speak Easy Pass ----------

  /**
   * The open handshake: a website adds
   *   <meta name="easy-pass" content="v1; site-id=my-shop; site-name=My Shop">
   * and listens for window "message" events of type "easy-pass/v1".
   */
  function detectReady() {
    const known = Core.KNOWN_SITES.find((s) => location.host === s.host && location.pathname.startsWith(s.path));
    if (known) return { ...known, kind: "known" };
    const meta = document.querySelector('meta[name="easy-pass"]');
    if (!meta) return null;
    const parts = Object.fromEntries(String(meta.content || "").split(";").map((p) => p.trim().split("=").map((s) => s.trim())));
    if (!("v1" in parts)) return null;
    return { kind: "meta", siteId: (parts["site-id"] || location.host).slice(0, 60), siteName: (parts["site-name"] || location.host).slice(0, 60) };
  }

  // ---------- giving the pass to a ready website ----------

  const SITE_PASS = "easyPass.v1";
  const SITE_CONSENT = "easyPass.consent.v1";

  function readSiteConsents() {
    try { return JSON.parse(localStorage.getItem(SITE_CONSENT) || "{}") || {}; } catch { return {}; }
  }

  /** Known Easy Pass sites keep the pass in their own storage; write it there and wake the page. */
  function shareWithKnownSite(pass) {
    try {
      localStorage.setItem(SITE_PASS, JSON.stringify(pass));
      const all = readSiteConsents();
      all[state.ready.siteId] = { siteName: state.ready.siteName, at: new Date().toISOString(), fields: Core.describe(pass), via: "Easy Pass extension" };
      localStorage.setItem(SITE_CONSENT, JSON.stringify(all));
    } catch { return; }
    wakeSite();
  }

  function unshareKnownSite() {
    try {
      const all = readSiteConsents();
      delete all[state.ready.siteId];
      localStorage.setItem(SITE_CONSENT, JSON.stringify(all));
    } catch { return; }
    wakeSite();
  }

  // The Easy Pass sites re-check their pass when the window gets focus.
  function wakeSite() {
    window.dispatchEvent(new Event("focus"));
  }

  function postToSite(pass) {
    window.postMessage({ type: "easy-pass/v1", pass: pass || null, from: "easy-pass-extension" }, location.origin);
  }

  function isShared() {
    return state.ready && state.record.allowed === true && !!state.pass;
  }

  function applyShare() {
    if (!state.ready) return;
    if (state.ready.kind === "known") {
      const consented = !!readSiteConsents()[state.ready.siteId];
      if (isShared()) shareWithKnownSite(state.pass);
      else if (consented && state.record.allowed === false) unshareKnownSite();
    } else {
      postToSite(isShared() ? state.pass : null);
    }
  }

  // A meta-tag website can ask again (for example after it reloads its agent).
  window.addEventListener("message", (event) => {
    if (event.source !== window || event.data?.type !== "easy-pass/v1-request") return;
    if (state.ready?.kind === "meta") postToSite(isShared() ? state.pass : null);
  });

  // The person pressed the website's own "Stop sharing": remember it here too.
  let lastSeenConsent = null;
  function watchSiteStop() {
    if (!alive()) return;
    if (state.ready?.kind !== "known") return;
    const consented = !!readSiteConsents()[state.ready.siteId];
    if (lastSeenConsent === true && !consented && state.record.allowed === true) {
      saveRecord({ allowed: false }).catch(() => {});
    }
    if (!consented && state.record.allowed !== true) lastSeenConsent = false;
    if (consented) lastSeenConsent = true;
  }

  // ---------- comfort mode ----------

  function comfortOn() {
    if (!state.pass) return false;
    if (isShared()) return false; // the website adapts itself, better than we can
    if (state.ready && state.record.allowed === undefined) return false; // wait for the yes or no first
    if (state.record.comfort === true) return true;
    if (state.record.comfort === false) return false;
    return state.settings.comfortEverywhere && (state.pass.largeText || state.pass.highContrast);
  }

  function comfortCss(pass) {
    const out = [`
      html.ep-comfort *, html.ep-comfort *::before, html.ep-comfort *::after {
        animation-duration: 0.001s !important; animation-iteration-count: 1 !important;
        transition: none !important; scroll-behavior: auto !important; }
      html.ep-comfort body :is(p, li, dd, td, blockquote) { line-height: 1.6 !important; }
      html.ep-comfort body a { text-decoration: underline !important; text-underline-offset: 2px !important; }
      html.ep-comfort body :focus-visible { outline: 4px solid #e89b3b !important; outline-offset: 2px !important; }
    `];
    const zoom = Number(state.record.zoom) || (pass.largeText ? 1.25 : 1);
    if (zoom !== 1) out.push(`html.ep-comfort { zoom: ${zoom} !important; }`);
    if (pass.highContrast) out.push(`
      html.ep-comfort, html.ep-comfort body { background: #ffffff !important; }
      html.ep-comfort body *:not(img):not(video):not(svg):not(svg *):not(canvas):not(picture):not(iframe) {
        color: #000000 !important; text-shadow: none !important; box-shadow: none !important; }
      /* Empty elements are often icons drawn with a background colour: leave them alone. */
      html.ep-comfort body *:not(:empty):not(img):not(video):not(svg):not(svg *):not(canvas):not(picture):not(iframe) {
        background-color: transparent !important; }
      html.ep-comfort body a, html.ep-comfort body a * { color: #0000c8 !important; }
      html.ep-comfort body :is(button, input, select, textarea, [role="button"]) {
        border: 2px solid #000000 !important; background-color: #ffffff !important; }
    `);
    return out.join("\n");
  }

  function applyComfort() {
    let style = document.getElementById("easy-pass-comfort");
    const on = comfortOn();
    document.documentElement.classList.toggle("ep-comfort", on);
    if (!on) { style?.remove(); return; }
    if (!style) {
      style = document.createElement("style");
      style.id = "easy-pass-comfort";
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = comfortCss(state.pass);
    // Calm page: stop videos that play by themselves.
    document.querySelectorAll("video[autoplay]").forEach((v) => { try { v.pause(); } catch { /* ignore */ } });
  }

  async function setComfort(on) {
    await saveRecord({ comfort: on });
  }

  // ---------- read to me ----------
  //
  // A screen-reader-style reading order: first say what the page is and which parts it
  // has (menu, side panel, footer), then read only the main content, top to bottom,
  // saying "Heading" before headings. The part being read gets a bright frame, so a
  // person with low vision can follow along. Selected text is read on its own.

  const SKIP_OUTSIDE_MAIN = "nav, aside, header, footer, [role=navigation], [role=banner], [role=contentinfo], [role=complementary], [role=menu], [role=menubar], [role=toolbar], [role=dialog]";
  const SKIP_ALWAYS = "script, style, noscript, template, svg, button, select, textarea, [aria-hidden=true], [hidden], #easy-pass-host, nav, [role=navigation], aside, [role=complementary]";
  const BLOCKS = "h1, h2, h3, h4, h5, h6, p, li, blockquote, figcaption, dd, dt, td, th, pre";

  function visible(el) {
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none";
  }

  function cleanText(el) {
    return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  }

  /** The element that holds the page's main content. */
  function findMain() {
    const marked = [...document.querySelectorAll("main, [role=main]")].filter(visible);
    const best = marked.sort((a, b) => cleanText(b).length - cleanText(a).length)[0];
    if (best && cleanText(best).length > 80) return best;
    const articles = [...document.querySelectorAll("article")].filter(visible);
    if (articles.length === 1 && cleanText(articles[0]).length > 200) return articles[0];
    // No marked main part: pick the container with the most real sentences.
    const scores = new Map();
    for (const el of document.querySelectorAll("p, h1, h2, h3, pre, blockquote")) {
      if (!visible(el) || el.closest(SKIP_OUTSIDE_MAIN)) continue;
      const len = cleanText(el).length;
      if (len < 25) continue;
      let node = el.parentElement;
      for (let depth = 0; node && node !== document.documentElement && depth < 4; depth++, node = node.parentElement) {
        scores.set(node, (scores.get(node) || 0) + len / (depth + 1));
      }
    }
    let top = null;
    let topScore = 0;
    for (const [node, score] of scores) if (score > topScore) { top = node; topScore = score; }
    return top || document.body;
  }

  /** Main content as an ordered list of readable pieces: { el, text }. */
  function mainBlocks(root) {
    const out = [];
    for (const el of root.querySelectorAll(BLOCKS)) {
      if (out.length >= 200) break;
      if (!visible(el) || el.closest(SKIP_ALWAYS)) continue;
      // Read the innermost block only (a <p> inside an <li> is read once).
      if (el.querySelector(BLOCKS)) continue;
      const text = cleanText(el);
      if (text.length < 2) continue;
      // Skip lines that are only links in a row, like small menus inside the page.
      const linkText = [...el.querySelectorAll("a")].map(cleanText).join(" ").length;
      if (el.tagName === "LI" && linkText >= text.length * 0.9 && text.length < 40) continue;
      out.push({ el, text: /^H[1-6]$/.test(el.tagName) ? `Heading: ${text}` : text });
    }
    const covered = out.reduce((n, b) => n + b.text.length, 0);
    if (covered >= cleanText(root).length * 0.5) return out;
    // Pages built mostly from boxes (cards, chat apps): read each smallest box, and join
    // the boxes of one card (a train, a product) into one piece, in page order.
    return boxBlocks(root);
  }

  const inlineDisplay = (el) => getComputedStyle(el).display.startsWith("inline") || getComputedStyle(el).display === "contents";

  function boxBlocks(root) {
    const out = [];
    let lastCard = null;
    const all = root.querySelectorAll("*");
    // Very big pages: look at the first 4,000 boxes only, so reading starts fast.
    for (let i = 0; i < all.length && i < 4000 && out.length < 150; i++) {
      const el = all[i];
      if (inlineDisplay(el) || !visible(el) || el.closest(SKIP_ALWAYS)) continue;
      const hasBoxChild = [...el.children].some((c) => !inlineDisplay(c) && visible(c) && cleanText(c));
      if (hasBoxChild) continue;
      let text = cleanText(el);
      if (text.length < 2) continue;
      if (/^H[1-6]$/.test(el.tagName)) text = `Heading: ${text}`;
      const card = el.closest("article, li, [role=listitem], [role=article], [class*=card i]");
      const inRoot = card && root.contains(card) && card !== root ? card : null;
      if (inRoot && inRoot === lastCard && !text.startsWith("Heading: ")) {
        out[out.length - 1].text += `. ${text}`;
      } else {
        out.push({ el: inRoot || el, text });
      }
      lastCard = inRoot;
    }
    return out;
  }

  /** What else the page has, in words, so a person who cannot see knows the layout. */
  function pageParts(root) {
    const parts = [];
    const outside = (sel) => [...document.querySelectorAll(sel)].filter((el) => visible(el) && !root.contains(el) && !el.contains(root));
    if (outside("header, [role=banner]").length) parts.push("a top bar");
    const menus = outside("nav, [role=navigation]");
    if (menus.length) parts.push(menus.length === 1 ? "a menu" : `${menus.length} menus`);
    if (outside("aside, [role=complementary]").length) parts.push("a side panel");
    if (outside("footer, [role=contentinfo]").length) parts.push("a footer");
    return parts;
  }

  function readingIntro(root, blocks) {
    const title = document.title.trim() || location.host;
    const parts = pageParts(root);
    const headings = blocks.filter((b) => b.text.startsWith("Heading: ")).length;
    const lines = [`Page: ${title}.`];
    if (parts.length) lines.push(`This page has ${parts.join(", ").replace(/, ([^,]*)$/, " and $1")}. I will skip them.`);
    lines.push(headings ? `Reading the main part. It has ${headings} heading${headings === 1 ? "" : "s"}.` : "Reading the main part.");
    return lines.join(" ");
  }

  function readingPlan() {
    const picked = String(window.getSelection() || "").trim();
    if (picked) return [{ el: null, text: picked }];
    const root = findMain();
    const blocks = mainBlocks(root).slice(0, 150);
    if (!blocks.length) return [{ el: null, text: "I could not find any text to read on this page." }];
    return [{ el: null, text: readingIntro(root, blocks) }, ...blocks, { el: null, text: "End of the main part." }];
  }

  /** Plain text of the main content, for Explain simply. */
  function pageText() {
    return readingPlan().map((b) => b.text).join("\n");
  }

  let framed = null;
  function frame(el) {
    framed?.classList.remove("ep-reading-now");
    framed = el && el !== document.body ? el : null;
    if (!framed) return;
    framed.classList.add("ep-reading-now");
    framed.scrollIntoView({ block: "center", behavior: "auto" });
  }

  function ensureReaderStyle() {
    if (document.getElementById("easy-pass-reader")) return;
    const style = document.createElement("style");
    style.id = "easy-pass-reader";
    style.textContent = ".ep-reading-now { outline: 4px solid #e89b3b !important; outline-offset: 4px !important; background-color: #fff4d6 !important; color: #000 !important; }";
    (document.head || document.documentElement).appendChild(style);
  }

  // The page being read: its pieces and which one is being read now (for "next heading").
  const reader = { plan: [], pos: 0 };

  function voiceFor(lang) {
    return speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang)) || null;
  }

  /** Say pieces of text one after another. `from` lets "next heading" start in the middle. */
  function speakPlan(plan, from = 0) {
    stopReading();
    ensureReaderStyle();
    reader.plan = plan;
    const lang = state.pass?.language || "en";
    const voice = voiceFor(lang);
    const utterances = [];
    plan.forEach((block, index) => {
      if (index < from) return;
      // Short pieces: some browsers stop long speech after about 15 seconds.
      const pieces = (block.text.match(/[^.!?]+[.!?]*\s*/g) || [block.text]).map((t) => t.trim()).filter(Boolean);
      pieces.forEach((piece, i) => utterances.push({ piece, el: i === 0 ? block.el : undefined, index }));
    });
    if (!utterances.length) return;
    state.reading = true;
    utterances.forEach(({ piece, el, index }, i) => {
      const u = new SpeechSynthesisUtterance(piece);
      u.rate = Number(state.settings.voiceRate) || 0.9;
      u.volume = Number(state.settings.voiceVolume) || 1;
      if (voice) u.voice = voice;
      u.lang = voice?.lang || lang;
      u.onstart = () => { reader.pos = index; if (el !== undefined) frame(el); };
      if (i === utterances.length - 1) u.onend = () => { frame(null); state.reading = false; renderPanel(); };
      speechSynthesis.speak(u);
    });
    renderPanel();
  }

  /** Say a short message (an answer to a voice command). */
  function say(text) {
    const { plan, pos } = reader;
    speakPlan([{ el: null, text }]);
    reader.plan = plan;
    reader.pos = pos;
  }

  function readAloud(text) {
    speakPlan([{ el: null, text }]);
  }

  function readPage() {
    speakPlan(readingPlan());
  }

  // ---------- voice commands ----------
  //
  // The person presses Alt+Shift+S (or the Speak button) and says a command. A small
  // Easy Pass window listens, then sends the words here. Nothing is heard before the
  // key is pressed, and listening stops after one command.

  const RISKY = /\b(buy|pay|order|checkout|check out|purchase|book|send|submit|delete|remove|confirm|subscribe|sign up|log ?out)\b/i;
  let pendingClick = null; // { el, label, until }

  const HELP = "You can say: read the page. Stop. Next heading. Previous heading. Repeat. Where am I. " +
    "List headings. List links. Click, then the name of a link or button. Bigger text. Smaller text. " +
    "Scroll down. Scroll up. Go back. Explain simply. Or ask any question about this page.";

  function headingIndexes() {
    return reader.plan.map((b, i) => (b.text.startsWith("Heading: ") ? i : -1)).filter((i) => i >= 0);
  }

  function ensurePagePlan() {
    if (!reader.plan.length || !reader.plan.some((b) => b.el)) reader.plan = readingPlan();
    return reader.plan;
  }

  function moveHeading(step) {
    const plan = ensurePagePlan();
    const marks = headingIndexes();
    if (!marks.length) return say("This page has no headings. Say read the page to hear it all.");
    const target = step > 0 ? marks.find((i) => i > reader.pos) : [...marks].reverse().find((i) => i < reader.pos);
    if (target === undefined) return say(step > 0 ? "There are no more headings. That was the last part." : "This is the first heading.");
    speakPlan(plan, target);
  }

  function nameOf(el) {
    return (el.getAttribute("aria-label") || cleanText(el) || el.getAttribute("title") || el.value || "").trim();
  }

  function clickables() {
    return [...document.querySelectorAll("a[href], button, [role=button], [role=link], input[type=submit], input[type=button], summary")]
      .filter((el) => visible(el) && !el.closest("#easy-pass-host") && nameOf(el));
  }

  /** The link or button whose name best matches what the person said. */
  function findClickable(spoken) {
    const want = spoken.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").trim();
    if (!want) return null;
    const words = want.split(/\s+/);
    let best = null;
    let bestScore = 0;
    for (const el of clickables()) {
      const name = nameOf(el).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ");
      let score = name.trim() === want ? 100 : name.includes(want) ? 60 : words.filter((w) => w.length > 2 && name.includes(w)).length * 10;
      if (score && findMain().contains(el)) score += 5;
      if (score > bestScore) { best = el; bestScore = score; }
    }
    return best;
  }

  function doClick(el, label) {
    say(`Opening ${label}.`);
    setTimeout(() => el.click(), 600);
  }

  async function setZoom(step) {
    const now = Number(state.record.zoom) || (state.pass?.largeText ? 1.25 : 1);
    const next = Math.min(2, Math.max(1, Math.round((now + step) * 4) / 4));
    await saveRecord({ zoom: next, comfort: true });
    say(next === now ? (step > 0 ? "The text is already as big as it goes." : "The text is already at normal size.") : `Text size is now ${Math.round(next * 100)} percent.`);
  }

  function whereAmI() {
    const plan = ensurePagePlan();
    const heads = plan.filter((b) => b.text.startsWith("Heading: ")).map((b) => b.text.slice(9));
    const intro = plan[0]?.el === null ? plan[0].text.replace(/ Reading the main part.*$/, "") : `Page: ${document.title}.`;
    say(`${intro} ${heads.length ? `The headings are: ${heads.slice(0, 8).join(". ")}.` : "The main part has no headings."}`);
  }

  function listLinks() {
    const root = findMain();
    const links = clickables().filter((el) => root.contains(el)).map(nameOf).filter((n, i, all) => n.length < 60 && all.indexOf(n) === i).slice(0, 10);
    say(links.length ? `Links and buttons in the main part: ${links.join(". ")}. Say click, then a name.` : "I found no links in the main part.");
  }

  async function askAboutPage(question) {
    say("Let me check.");
    const reply = await safeSend({ type: "ask", question, text: pageText().slice(0, 5000), language: state.pass?.language || "en" });
    const text = reply?.text || reply?.error || "Something went wrong. Please try again.";
    showAnswer(text);
    say(text);
  }

  /** Understand one spoken command and do it. Returns a short label for tests. */
  async function runVoiceCommand(raw) {
    const said = String(raw || "").trim();
    const t = said.toLowerCase().replace(/[.!?,]/g, "").trim();
    if (!t) { say("I did not hear anything. Press Alt Shift S and try again."); return "empty"; }

    if (pendingClick && Date.now() < pendingClick.until) {
      const target = pendingClick;
      pendingClick = null;
      if (/^(yes|yes please|ok|okay|confirm|do it)$/.test(t)) { doClick(target.el, target.label); return "confirmed"; }
      say(`Okay, I did not press ${target.label}.`);
      return "cancelled";
    }
    pendingClick = null;

    if (/^(help|what can i say|commands?)$/.test(t)) { say(HELP); return "help"; }
    if (/^(stop|stop reading|be quiet|quiet|pause)$/.test(t)) { stopReading(); renderPanel(); return "stop"; }
    if (/^(read|read (the |this )?page|read to me|start reading|read it)$/.test(t)) { readPage(); return "read"; }
    if (/^(repeat|again|say (that|it) again)$/.test(t)) { speakPlan(ensurePagePlan(), reader.pos || 0); return "repeat"; }
    if (/^(next|next heading|next part|skip)$/.test(t)) { moveHeading(1); return "next"; }
    if (/^(previous|previous heading|back a heading|go back a part)$/.test(t)) { moveHeading(-1); return "previous"; }
    if (/^(where am i|what is (on )?this page|what page is this)$/.test(t)) { whereAmI(); return "where"; }
    if (/^(list )?headings$/.test(t) || t === "list the headings") { whereAmI(); return "headings"; }
    if (/^(list )?(the )?links$/.test(t) || t === "what can i click") { listLinks(); return "links"; }
    if (/^(bigger|larger) text$|^(make it |zoom )(bigger|in)$/.test(t)) { await setZoom(0.25); return "bigger"; }
    if (/^smaller text$|^(make it |zoom )(smaller|out)$/.test(t)) { await setZoom(-0.25); return "smaller"; }
    if (/^comfort (mode )?on$/.test(t)) { await setComfort(true); say("Comfort mode is on."); return "comfort-on"; }
    if (/^comfort (mode )?off$/.test(t)) { await setComfort(false); say("Comfort mode is off."); return "comfort-off"; }
    if (/^scroll down$|^page down$/.test(t)) { window.scrollBy(0, innerHeight * 0.8); say("Scrolled down."); return "down"; }
    if (/^scroll up$|^page up$/.test(t)) { window.scrollBy(0, -innerHeight * 0.8); say("Scrolled up."); return "up"; }
    if (/^go back$|^back$/.test(t)) { say("Going back."); setTimeout(() => history.back(), 600); return "back"; }
    if (/^(explain|explain simply|explain (this|the) page( simply)?)$/.test(t)) { await explain(true); return "explain"; }
    if (/^(share my pass|share)$/.test(t) && state.ready) { await saveRecord({ allowed: true }); say(`Your Easy Pass is now shared with ${state.ready.siteName}.`); return "share"; }
    if (/^stop sharing$/.test(t) && state.ready) { await saveRecord({ allowed: false }); say(`${state.ready.siteName} can no longer read your Easy Pass.`); return "stop-sharing"; }

    const click = t.match(/^(click|press|open|choose|select|tap)\s+(on\s+)?(the\s+)?(.+)$/);
    if (click) {
      const el = findClickable(click[4]);
      if (!el) { say(`I could not find ${click[4]}. Say list links to hear what you can click.`); return "click-missing"; }
      const label = nameOf(el).slice(0, 60);
      if (RISKY.test(label)) {
        pendingClick = { el, label, until: Date.now() + 30000 };
        say(`${label}. This may spend money or send something. Do you want me to press it? Press Alt Shift S and say yes, or say no.`);
        return "click-confirm";
      }
      doClick(el, label);
      return "click";
    }

    // Anything else is a question about this page.
    await askAboutPage(said);
    return "ask";
  }

  function stopReading() {
    speechSynthesis.cancel();
    frame(null);
    state.reading = false;
  }

  // ---------- explain simply (AI, optional key) ----------

  async function explain(speak = false) {
    const text = pageText().slice(0, 5000);
    if (!text) return showAnswer("There is no text to explain on this page.");
    showAnswer("Thinking…");
    if (speak) say("Let me explain this page.");
    const reply = await safeSend({ type: "explain", text, language: state.pass?.language || "en" });
    const out = reply?.text || reply?.error || "Something went wrong. Please try again.";
    showAnswer(out);
    if (speak) say(out);
  }

  // ---------- the on-page helper (Shadow DOM, so websites cannot restyle it) ----------

  let host = null;
  let root = null;
  let answer = "";

  function ensureHost() {
    if (host) return;
    host = document.createElement("div");
    host.id = "easy-pass-host";
    host.style.cssText = "all: initial; position: fixed; z-index: 2147483646; left: 16px; bottom: 16px;";
    root = host.attachShadow({ mode: "open" });
    document.documentElement.appendChild(host);
  }

  const PANEL_CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
    .pill { display: inline-flex; align-items: center; gap: 8px; border: 0; border-radius: 999px; cursor: pointer;
      background: #1f4d3f; color: #fff8e6; font-size: 16px; font-weight: 700; padding: 10px 16px;
      box-shadow: 0 4px 14px rgba(0,0,0,.25); }
    .pill:focus-visible, button:focus-visible { outline: 4px solid #e89b3b; outline-offset: 2px; }
    .dot { width: 12px; height: 12px; border-radius: 50%; background: #e89b3b; }
    .card { width: min(360px, calc(100vw - 32px)); background: #fffaf0; color: #1d1d1b; border-radius: 16px;
      padding: 16px; margin-bottom: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.25); border: 2px solid #1f4d3f;
      font-size: 16px; line-height: 1.45; max-height: 70vh; overflow: auto; }
    h2 { font-size: 19px; margin: 0 0 6px; color: #1f4d3f; }
    p { margin: 6px 0; }
    ul { margin: 6px 0 10px; padding-left: 20px; }
    .row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    button.b { border: 2px solid #1f4d3f; border-radius: 10px; padding: 9px 12px; font-size: 15px; font-weight: 600;
      cursor: pointer; background: #1f4d3f; color: #fff; }
    button.g { background: #fff; color: #1f4d3f; }
    .small { font-size: 13px; color: #5a5a55; }
    .answer { white-space: pre-wrap; background: #fff; border: 1px solid #d8cfbf; border-radius: 10px; padding: 10px; margin-top: 10px; }
    .ok { color: #1f6b3a; font-weight: 700; }
  `;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function consentHtml() {
    const fields = Core.describe(state.pass);
    const who = state.pass.name ? `${esc(state.pass.name)}'s Easy Pass` : "your Easy Pass";
    return `
      <div class="card" role="dialog" aria-labelledby="ep-t">
        <h2 id="ep-t">Let ${esc(state.ready.siteName)} read your Easy Pass?</h2>
        <p>This website and its AI helper will see only this part of ${who}:</p>
        <ul>${(fields.length ? fields : ["No needs chosen"]).map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
        <p class="small">Your private note is never shared. You can stop sharing at any time.</p>
        <div class="row">
          <button class="b" data-do="allow">Yes, share</button>
          <button class="b g" data-do="deny">No, thanks</button>
        </div>
      </div>`;
  }

  function panelHtml() {
    if (!state.pass) {
      return `<div class="card"><h2>Easy Pass</h2><p>You have no Easy Pass yet. Make one in one minute.</p>
        <div class="row"><button class="b" data-do="make">Make my Easy Pass</button><button class="b g" data-do="close">Close</button></div></div>`;
    }
    const shared = isShared();
    const lines = [];
    if (state.ready) {
      lines.push(shared
        ? `<p class="ok">${esc(state.ready.siteName)} is using your Easy Pass.</p><p class="small">It sees: ${esc(Core.describe(state.pass).join(", ") || "no needs")}.</p>`
        : `<p>${esc(state.ready.siteName)} can use Easy Pass, but you have not shared it here.</p>`);
    } else {
      lines.push(`<p>Comfort mode is <b>${comfortOn() ? "on" : "off"}</b> on this website.</p>`);
    }
    const buttons = [];
    if (state.ready) buttons.push(shared ? `<button class="b g" data-do="deny">Stop sharing</button>` : `<button class="b" data-do="allow">Share my pass here</button>`);
    if (!shared) buttons.push(`<button class="b ${comfortOn() ? "g" : ""}" data-do="comfort">${comfortOn() ? "Turn comfort off" : "Turn comfort on"}</button>`);
    buttons.push(state.reading ? `<button class="b" data-do="stop">Stop reading</button>` : `<button class="b" data-do="read">Read to me</button>`);
    buttons.push(`<button class="b" data-do="explain">Explain simply</button>`);
    buttons.push(`<button class="b" data-do="listen">🎤 Speak a command</button>`);
    return `
      <div class="card" role="dialog" aria-labelledby="ep-t">
        <h2 id="ep-t">Easy Pass${state.pass.name ? ` · ${esc(state.pass.name)}` : ""}</h2>
        ${lines.join("")}
        <div class="row">${buttons.join("")}</div>
        <p class="small">Read to me says what the page has, then reads only the main part. Tip: select some text first to read only that.</p>
        ${answer ? `<div class="answer" aria-live="polite">${esc(answer)}</div>
          <div class="row"><button class="b g" data-do="read-answer">Read the answer</button></div>` : ""}
        <div class="row"><button class="b g" data-do="edit">Edit my pass</button><button class="b g" data-do="close">Close</button></div>
      </div>`;
  }

  function needsConsent() {
    return state.ready && state.pass && state.record.allowed === undefined;
  }

  function renderPanel() {
    const wantButton = state.settings.helperButton || state.ready;
    if (!wantButton && !state.panelOpen) { host?.remove(); host = null; return; }
    ensureHost();
    const body = needsConsent() ? consentHtml() : state.panelOpen ? panelHtml() : "";
    root.innerHTML = `<style>${PANEL_CSS}</style>${body}
      <button class="pill" data-do="toggle" aria-expanded="${state.panelOpen}"><span class="dot"></span>Easy Pass</button>`;
    root.querySelectorAll("[data-do]").forEach((el) => el.addEventListener("click", () => { act(el.dataset.do).catch(() => {}); }));
  }

  function showAnswer(text) {
    answer = text;
    state.panelOpen = true;
    renderPanel();
  }

  async function act(what) {
    switch (what) {
      case "toggle": state.panelOpen = !state.panelOpen; renderPanel(); break;
      case "close": state.panelOpen = false; answer = ""; renderPanel(); break;
      case "allow": await saveRecord({ allowed: true }); break;
      case "deny": await saveRecord({ allowed: false }); break;
      case "comfort": await setComfort(!comfortOn()); break;
      case "read": readPage(); break;
      case "read-answer": readAloud(answer); break;
      case "stop": stopReading(); renderPanel(); break;
      case "explain": await explain(); break;
      case "listen": safeSend({ type: "listen" }); break;
      case "edit":
      case "make": safeSend({ type: "open-pass" }); break;
    }
  }

  // ---------- messages from the toolbar popup and the keyboard shortcut ----------

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    (async () => {
      try {
      if (msg.type === "status") {
        reply({ key: KEY, siteName: siteName(), ready: !!state.ready, shared: isShared(), comfort: comfortOn(), hasPass: !!state.pass, reading: state.reading });
        return;
      }
      if (msg.type === "voice-command") { reply({ did: await runVoiceCommand(msg.text) }); return; }
      if (msg.type === "voice-hello") { stopReading(); reply({ lang: state.pass?.language || "en" }); return; }
      if (msg.type === "read-page") readPage();
      if (msg.type === "reading-plan") { reply({ plan: readingPlan().map((b) => b.text) }); return; }
      if (msg.type === "toggle-comfort") await setComfort(!comfortOn());
      if (msg.type === "share") await saveRecord({ allowed: true });
      if (msg.type === "stop-sharing") await saveRecord({ allowed: false });
      if (msg.type === "read") readPage();
      if (msg.type === "stop-reading") { stopReading(); renderPanel(); }
      if (msg.type === "explain") await explain();
      reply({ ok: true });
      } catch (e) { try { reply({ ok: false }); } catch (_) {} }
    })();
    return true;
  });

  // ---------- start ----------

  async function refresh() {
    await load();
    applyShare();
    applyComfort();
    renderPanel();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes.pass || changes.sites || changes.settings)) refresh().catch(() => {});
  });

  state.ready = detectReady();
  refresh().catch(() => {}).then(() => {
    if (state.ready?.kind === "known") {
      lastSeenConsent = !!readSiteConsents()[state.ready.siteId];
      setInterval(watchSiteStop, 1500);
    }
  });
})();
