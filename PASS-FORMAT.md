# Easy Pass format, version 1 (open, free to use)

Easy Pass is a small accessibility pass that **the person owns**. It lives in their browser.
A website only gets it after the person says yes, and the person can stop sharing at any time.

## The pass

```json
{
  "name": "Ingrid",
  "largeText": true,
  "highContrast": true,
  "simpleWords": true,
  "stepFree": true,
  "budgetEuros": 40,
  "language": "en",
  "currency": "EUR"
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `name` | text, up to 40 letters | First name only, optional |
| `largeText` | true / false | Show bigger text |
| `highContrast` | true / false | Use strong contrast |
| `simpleWords` | true / false | AI helpers use short, plain sentences |
| `stepFree` | true / false | Only offer options without stairs or steps |
| `budgetEuros` | whole number 0 to 1000, or null | Most the person wants to spend on one item; warn before going over |
| `language` | `en` `de` `fr` `es` `it` `nl` `pl` | Language for AI answers |
| `currency` | `EUR` `USD` `GBP` `PKR` `INR` `CAD` `CHF` `PLN` | Show prices also in this currency |

Websites must ignore any other field. A private note exists in the person's pass, but it is
**never** shared with any website, AI or agent.

## How a website supports Easy Pass (3 steps)

1. Add one line to the page `<head>`:

   ```html
   <meta name="easy-pass" content="v1; site-id=my-shop; site-name=My Shop">
   ```

2. Listen for the pass. The Easy Pass extension sends it only after the person says yes,
   and sends `pass: null` when they stop sharing:

   ```js
   window.addEventListener("message", (event) => {
     if (event.source !== window || event.data?.type !== "easy-pass/v1") return;
     const pass = event.data.pass; // null = the person stopped sharing
     // Adapt your page, and give the pass to your AI agent as context.
   });
   // Ask again at any time (for example after your agent restarts):
   window.postMessage({ type: "easy-pass/v1-request" }, location.origin);
   ```

3. Respect it: use only what you need, keep nothing after the visit, and stop using it
   the moment `pass` becomes `null`.

## Rules for honest use

- The person decides. No yes, no pass.
- Easy Pass helps a website and its AI agent understand a visitor. It does **not** make a
  website accessible or legally compliant by itself. Websites still need to fix their own pages.

Made for the Open Agentic Web Challenge. Free to copy and use.
