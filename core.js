// Easy Pass core: the pass format and the helpers every part of the extension shares.
//
// Data lives only in this browser (chrome.storage.local), in three separate places:
//   pass     the shared needs a website may read, only after the person says yes
//   private  a private note that is never given to any website or AI
//   sites    one record per website: allowed or not, comfort on or off, when
// The Groq key (optional, for "Explain simply") is kept apart too and only ever sent to Groq.

(function () {
  const LANGUAGES = {
    en: "English",
    de: "Deutsch (German)",
    fr: "Français (French)",
    es: "Español (Spanish)",
    it: "Italiano (Italian)",
    nl: "Nederlands (Dutch)",
    pl: "Polski (Polish)",
  };

  const CURRENCIES = {
    EUR: "Euro (€)",
    USD: "US dollar ($)",
    GBP: "British pound (£)",
    PKR: "Pakistani rupee (Rs)",
    INR: "Indian rupee (₹)",
    CAD: "Canadian dollar (C$)",
    CHF: "Swiss franc (CHF)",
    PLN: "Polish złoty (zł)",
  };

  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

  /**
   * Keep only the known pass fields, with the right types. Same rules as the
   * Easy Pass sites (easy-pass-store.js), so a pass moves between them unchanged.
   */
  function clean(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    const budget = Number(r.budgetEuros);
    const budgetOk = r.budgetEuros !== null && r.budgetEuros !== "" && r.budgetEuros !== undefined &&
      Number.isFinite(budget) && budget >= 0 && budget <= 1000;
    return {
      name: String(r.name || "").replace(/[^\p{L}\p{M} .'-]/gu, "").trim().slice(0, 40),
      largeText: r.largeText === true,
      highContrast: r.highContrast === true,
      simpleWords: r.simpleWords === true,
      stepFree: r.stepFree === true,
      budgetEuros: budgetOk ? Math.round(budget) : null,
      language: has(LANGUAGES, r.language) ? r.language : "en",
      currency: has(CURRENCIES, r.currency) ? r.currency : "EUR",
    };
  }

  /** Plain-English list of what the pass shares. */
  function describe(pass) {
    if (!pass) return [];
    return [
      pass.name && `First name: ${pass.name}`,
      pass.largeText && "Big text",
      pass.highContrast && "High contrast",
      pass.simpleWords && "Simple words",
      pass.stepFree && "Step-free access",
      typeof pass.budgetEuros === "number" && `Budget €${pass.budgetEuros}`,
      pass.currency && pass.currency !== "EUR" && `Currency: ${CURRENCIES[pass.currency]}`,
      pass.language && pass.language !== "en" && `Language: ${LANGUAGES[pass.language]}`,
    ].filter(Boolean);
  }

  /** Websites that already speak Easy Pass, before they add the meta tag themselves. */
  const KNOWN_SITES = [
    { host: "lhub2856-bit.github.io", path: "/easy-pass/", siteId: "river-rail", siteName: "River Rail" },
    { host: "lhub2856-bit.github.io", path: "/linden-pharmacy/", siteId: "linden-pharmacy", siteName: "Linden Pharmacy" },
  ];

  /** A short, stable key for one website: its host, or host + first folder for known sites. */
  function siteKey(url) {
    try {
      const u = new URL(url);
      const known = KNOWN_SITES.find((s) => u.host === s.host && u.pathname.startsWith(s.path));
      return known ? `${u.host}${known.path}` : u.host;
    } catch {
      return "";
    }
  }

  globalThis.EasyPassCore = { LANGUAGES, CURRENCIES, KNOWN_SITES, clean, describe, siteKey, has };
})();
