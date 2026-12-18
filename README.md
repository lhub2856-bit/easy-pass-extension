# Easy Pass browser extension

**Your own accessibility pass, on every website.**

Easy Pass is a small "pass" that a person keeps in their own browser: bigger text, strong
contrast, simple words, step-free travel, a budget, and a language. Websites never see it
unless the person says yes. This extension brings the pass to every website, and hands it
(only after a yes) to websites whose AI agents speak the Easy Pass format.

Built for the **Open Agentic Web Challenge** on Devpost.

- Demo video: https://www.youtube.com/watch?v=4ApzuUeAbhM
- Live demo site 1 (train tickets, River Rail): https://lhub2856-bit.github.io/easy-pass/
- Live demo site 2 (pharmacy, Linden Pharmacy): https://lhub2856-bit.github.io/linden-pharmacy/

## What it does

**On every website**
- **Comfort mode:** bigger text, strong contrast, calm pages, clear links.
- **Read to me:** reads the page like a screen reader. It first says what is on the page
  (top bar, menus, side panel, footer), then reads only the main part, heading by heading.
- **Voice commands for blind users:** press **Alt + Shift + S** and say a command, for
  example "read the page", "next heading", "where am I", "click delivery times", or ask a
  question about the page. Risky buttons (buy, pay, send, delete) need a spoken "yes" first.
- **Explain simply:** an AI explains the page in simple words (needs your own free Groq key).

**On websites that speak Easy Pass** (the two demo sites, or any site with the Easy Pass meta tag)
- The extension **asks first**. Only after a yes, it gives the pass to the website,
  so the page and its AI agent adapt.
- **Stop sharing** works from the website, the Easy Pass button, or the pass page.
- The **private note** and the **AI key never go to any website**.

## Try it (2 minutes, free)

1. On this page, click the green **Code** button, then **Download ZIP**.
2. Unzip it. You get a folder (for example `easy-pass-extension-main`).
3. Open Chrome and go to `chrome://extensions`.
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked** and choose the unzipped folder (the one with `manifest.json` inside).
6. The "My Easy Pass" page opens. Click **Use the demo pass (Ingrid, 78)**.
7. Open any website, or the two demo sites above. Click the green **Easy Pass** button
   in the bottom left corner.

Keyboard (no mouse needed):
- **Alt + Shift + S**: speak a command. Say "help" to hear them all.
- **Alt + Shift + R**: read this page to me.
- **Alt + Shift + E**: comfort mode on or off for this website.

## Privacy

- Permissions: `storage` (to keep your pass in your own browser) and `activeTab`.
  The only outside address is `api.groq.com`, used only when you press "Explain simply"
  or ask a question, and only if you added your own key.
- The microphone is used only after you press Alt + Shift + S, for one command at a time.
  Chrome asks you first, and Easy Pass explains why before Chrome asks.
- No accounts, no tracking, no servers of our own.
- Easy Pass helps people read and use websites. It does not make a website accessible
  or legally compliant by itself.

## For website builders

The open pass format (fields, the meta tag, and the message your page receives) is in
[PASS-FORMAT.md](PASS-FORMAT.md). Add one meta tag and a few lines of JavaScript, and your
site and its AI agent can adapt to each visitor's own pass, with their consent.

## Files

| File | What it is |
| --- | --- |
| `manifest.json` | Extension settings (Chrome Manifest V3) |
| `core.js` | Pass format, languages, known demo sites |
| `content.js` | Comfort mode, Easy Pass button, Read to me, voice commands, consent and sharing |
| `background.js` | Keyboard shortcuts, AI calls to Groq with the person's own key |
| `pass.html`, `pass.js` | "My Easy Pass" page: make the pass, settings, sites, key |
| `popup.html`, `popup.js` | The small window from the toolbar icon |
| `listen.html`, `listen.js` | The small window that hears one spoken command |
| `style.css` | Styles for the pages above |
| `icon16.png`, `icon48.png`, `icon128.png` | Icons |
| `PASS-FORMAT.md` | The open Easy Pass format |
