const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

require("../web/static/model-data.js");
const browserModel = require("../web/static/browser-model.js");
const webInspection = require("../web/static/web-inspection.js");

test("browser features retain the Python model's ordered schema", () => {
  const features = browserModel.extractFeatures("https://one.two.example.co.uk/login?next=home");

  assert.deepEqual(Object.keys(features), globalThis.safewebModel.features);
  assert.equal(features.url_length, 45);
  assert.equal(features.num_subdomains, 2);
  assert.equal(features.has_https, 1);
  assert.equal(features.keyword_login, 1);
});

test("browser features handle IP hosts, paths, queries, and Unicode", () => {
  const ipv4 = browserModel.extractFeatures("http://192.0.2.10/a//b?x=1");
  const ipv6 = browserModel.extractFeatures("https://[2001:db8::1]/signin");
  const unicode = browserModel.extractFeatures("https://пример.рф/подтвердить?x=1");

  assert.equal(ipv4.has_ip, 1);
  assert.equal(ipv4.has_double_slash, 1);
  assert.equal(ipv4.has_query, 1);
  assert.equal(ipv6.has_ip, 1);
  assert.equal(unicode.domain_length, Array.from("пример.рф").length);
  assert.equal(browserModel.extractFeatures("https://a.b.ck/").num_subdomains, 0);
  assert.equal(browserModel.extractFeatures("https://x.www.ck/").num_subdomains, 1);
});

test("www prefixes are removed before all feature extraction", () => {
  const apex = browserModel.extractFeatures("https://divineskins.gg");
  const www = browserModel.extractFeatures("https://www.divineskins.gg");

  assert.deepEqual(www, apex);
  assert.equal(www.phishvn_suspicious_tld, 0);
});

test("experimental browser features are opt-in and preserve the default schema", () => {
  const defaultFeatures = browserModel.extractFeatures("https://example.com/login?next=home");
  const experimentalFeatures = browserModel.extractFeatures(
    "https://example.com/login?next=home",
    true,
  );

  assert.equal(Object.keys(defaultFeatures).length, 55);
  assert.equal(Object.keys(experimentalFeatures).length, 67);
  assert.equal(experimentalFeatures.query_parameter_count, 1);
  assert.equal(experimentalFeatures.hostname_depth, 2);
  assert.equal(experimentalFeatures.has_unusual_port, 0);
});

test("browser PhiUSIIL obfuscation features match Python percent-encoding semantics", () => {
  const features = browserModel.extractFeatures("https://example.com/%2F%41");

  assert.equal(features.phiusiil_has_obfuscation, 1);
  assert.equal(features.phiusiil_obfuscated_char_count, 6);
  assert.equal(features.phiusiil_obfuscation_ratio, 6 / "https://example.com/%2F%41".length);
  assert.equal(features.phiusiil_has_obfuscation, 1);
});

test("browser model returns a four-tier risk score and transparent signal status", () => {
  const result = browserModel.assessUrl("https://example.com/login");

  assert.ok(["phishing", "legitimate"].includes(result.prediction));
  assert.ok(result.probability >= 0 && result.probability <= 1);
  assert.ok(["LOW", "CAUTION", "HIGH", "VERY HIGH"].includes(result.risk_level));
  assert.ok(Number.isInteger(result.risk_score));
  assert.ok(result.risk_score >= 0 && result.risk_score <= 100);
  assert.ok(Array.isArray(result.reasons));
  assert.equal(result.available_signals.dns_resolution, "Not checked");
  assert.equal(Object.keys(result.features).length, 55);
  assert.equal(result.available_signals.url_obfuscation, "Checked");
  assert.equal(result.verification_stages.machine_learning, "evaluated");
});

test("browser ensemble uses exactly three models and divides by three", () => {
  const features = browserModel.extractFeatures("https://example.com/login");
  const assessment = browserModel.predict(features);
  assert.deepEqual(Object.keys(assessment.models).sort(), [
    "gradient_boosting",
    "logistic_regression",
    "random_forest",
  ]);
  const average = (assessment.models.gradient_boosting.probability
    + assessment.models.random_forest.probability
    + assessment.models.logistic_regression.probability) / 3;
  assert.equal(assessment.probability, average);
});

test("lookalike brands keep real model consensus and enforce high-risk verdict", () => {
  const result = browserModel.assessUrl("https://faceboook.com");

  assert.equal(result.brand_impersonation, "Facebook");
  assert.equal(result.prediction, "phishing");
  assert.equal(result.risk_level, "VERY HIGH");
  assert.equal(result.risk_theme, "danger");
  assert.equal(result.risk_score, 100);
  assert.ok(result.reasons.includes("Potential brand lookalike detected: Facebook."));
  assert.equal(result.available_signals.brand_lookalike, "Warning");
  assert.equal(result.model_consensus_bypassed, false);
  assert.ok(result.model_ensemble.probability > 0);
  assert.equal(Object.keys(result.models).length, 3);
});

test("fake company typosquats, subdomain spoofs, and *t.com classifications work accurately", () => {
  const ms = browserModel.classifyUrl("https://www.microsoft.com", "Microsoft");
  assert.equal(ms.category_id, "general");
  assert.equal(ms.brand, "Microsoft");

  const shortener = browserModel.classifyUrl("https://t.co/abc123");
  assert.equal(shortener.category_id, "url_shortener");

  for (const [url, expectedBrand, expectedSpoof] of [
    ["http://micros0ft-career-portal.xyz/login", "Microsoft", "typosquat_homoglyph"],
    ["https://paypa1-company-verify.top/auth", "PayPal", "typosquat_homoglyph"],
    ["https://apple.support-verify-account.com", "Apple", "subdomain_spoof"],
  ]) {
    const assessment = browserModel.assessUrl(url);
    assert.equal(assessment.brand_impersonation, expectedBrand);
    assert.equal(assessment.company_authenticity.status, "impersonation_detected");
    assert.equal(assessment.company_authenticity.spoof_type, expectedSpoof);
    assert.equal(assessment.risk_level, "VERY HIGH");
    assert.equal(assessment.risk_score, 100);
    assert.notEqual(assessment.url_category.category_id, "url_shortener");
  }
});

test("Vietnamese airline and financial brand lookalikes normalize leetspeak", () => {
  for (const [url, brand] of [
    ["https://v1etjeta1r.com", "Vietjet Air"],
    ["https://vietjet-login.example", "Vietjet Air"],
    ["https://v13tcombank.com", "Vietcombank"],
    ["https://paypa1-company-verify.top", "PayPal"],
    ["https://vietnamairl1nes.com", "Vietnam Airlines"],
  ]) {
    assert.equal(browserModel.analyzeCompanyAuthenticity(url).brand, brand, url);
  }
  for (const url of ["https://vietjetair.com", "https://vietnamairlines.com", "https://paypal.com"]) {
    assert.equal(browserModel.analyzeCompanyAuthenticity(url).status, "verified_official", url);
  }
});

test("three-layer asset-theft gate covers required false-positive and spoof scenarios", () => {
  const youtube = browserModel.assessUrl("https://www.youtube.com/shorts/GpccQK9yYBw");
  assert.equal(youtube.risk_level, "LOW");
  assert.equal(youtube.risk_score, 0);

  const government = browserModel.assessUrl("https://dichvucong.gov.vn");
  assert.equal(government.risk_level, "LOW");
  assert.equal(government.risk_score, 0);

  const sharedHosting = browserModel.assessUrl("https://sites.google.com/view/vietcombank-xacminh-otp");
  assert.ok(["HIGH", "VERY HIGH"].includes(sharedHosting.risk_level));
  assert.ok(sharedHosting.risk_score >= 50);

  const lookalike = browserModel.assessUrl("https://micros0ft-tuyendung-nhanthuong.xyz/login");
  assert.equal(lookalike.brand_impersonation, "Microsoft");
  assert.ok(["HIGH", "VERY HIGH"].includes(lookalike.risk_level));
});

test("neutral brand and TLD signals do not raise the legitimate DivineSkins URL", () => {
  const result = browserModel.assessUrl("https://www.divineskins.gg");

  assert.equal(result.brand_impersonation, null);
  assert.equal(result.risk_level, "LOW");
  assert.equal(result.features.phishvn_suspicious_tld, 0);
});

test("official Google Drive URL overrides the model-only false positive transparently", () => {
  const result = browserModel.assessUrl("https://drive.google.com/drive/my-drive");
  const components = result.risk_score_components;

  assert.equal(result.prediction, "legitimate");
  assert.equal(result.risk_level, "LOW");
  assert.equal(result.url_category.category_id, "cloud_hosting");
  assert.equal(result.url_category.brand, "Google");
  assert.equal(result.brand_impersonation, null);
  assert.equal(result.model_ensemble.probability, 0);
  assert.equal(components.official_brand_adjustment, 0);
  assert.equal(components.url_category, 0);
  assert.equal(components.total, result.risk_score);
  assert.equal(
    components.model
      + components.url_structure
      + components.brand
      + components.official_brand_adjustment
      + components.url_category
      + components.database,
    result.risk_score,
  );
  assert.equal(result.available_signals.official_brand_domain, "Verified brand domain");
  assert.equal(result.available_signals.url_category, "Informational only");
  assert.ok(result.reasons.some((reason) =>
    reason.includes("no brand impersonation")
    || reason.includes("official")
    || reason.includes("No configured URL")
    || reason.includes("Tên miền chính thức")));
});

test("official brand adjustment does not suppress URL obfuscation warnings", () => {
  const result = browserModel.assessUrl("https://drive.google.com/drive/my-drive?next=%2Flogin");

  assert.equal(result.prediction, "legitimate");
  assert.equal(result.available_signals.url_obfuscation, "Warning");
  assert.equal(result.risk_score_components.official_brand_adjustment, 0);
});

test("known PhishVN hosts contribute a silent phishing prior", () => {
  const result = browserModel.assessUrl("http://tiktokshopseller-vn.com");

  assert.equal(result.database_match.matched, true);
  assert.equal(result.database_match.type, "exact_url");
  assert.equal(result.direct_database_verdict.label, "Phishing");
  assert.equal(result.database_match.provenance, "Silent calibration prior");
  assert.equal(result.prediction, "phishing");
  assert.equal(result.risk_level, "VERY HIGH");
  assert.equal(result.verification_stages.machine_learning, "evaluated");
  assert.ok(result.model_ensemble.probability > 0);
});

test("comparison examples require a high-confidence phishing record and 80% host similarity", () => {
  browserModel.setDatabaseRecords([
    {
      url: "https://pinteresst.com/login",
      url_key: "pinteresst.com/login",
      label: "Phishing",
      detected_at: "2025-04-03",
      tier: "Silver",
      category_id: "social_messaging",
      category: "Social Media",
      provider: "Custom domain",
      brand: "Pinterest",
    },
    {
      url: "https://unrelated.example/login",
      url_key: "unrelated.example/login",
      label: "Phishing",
      detected_at: "2025-04-03",
      tier: "Gold",
    },
    {
      url: "https://pinterest-login.example/verify",
      url_key: "pinterest-login.example/verify",
      label: "Phishing",
      detected_at: "2025-04-03",
      tier: "Silver",
    },
    {
      url: "https://pinteresst.com/offer",
      url_key: "pinteresst.com/offer",
      label: "Phishing",
      detected_at: "2025-04-03",
      tier: "Bronze",
    },
  ]);

  const examples = browserModel.getPhishingExamples("https://pinterest.com", 5);

  assert.equal(examples.length, 1);
  assert.equal(examples[0].url, "https://pinteresst.com/login");
  assert.ok(examples[0].similarity >= 0.8);
});

test("exact PhishVN benign records decide the verdict and bypass model consensus", () => {
  browserModel.setDatabaseRecords([{
    url: "https://verified.example/account",
    url_key: "verified.example/account",
    label: "Benign",
    detected_at: "2025-01-02",
    tier: "Gold",
    category_id: "banking_finance",
    category: "Banking & Finance",
    provider: "Custom domain",
    brand: "Example Bank",
    key_features: {},
  }]);

  const result = browserModel.assessUrl("https://verified.example/account");

  assert.equal(result.database_match.type, "exact_url");
  assert.equal(result.direct_database_verdict.label, "Benign");
  assert.equal(result.prediction, "legitimate");
  assert.equal(result.risk_level, "LOW");
  assert.equal(result.model_ensemble.prediction, "legitimate");
  assert.equal(result.model_ensemble.probability, 0);
  assert.equal(Object.keys(result.models).length, 3);
  assert.equal(result.models.random_forest.probability, 0);
});

  test("known phishing host matches attach their PhishVN source record", () => {
    browserModel.setDatabaseRecords([{
      url: "http://tiktokshopseller-vn.com/login",
      url_key: "tiktokshopseller-vn.com/login",
      label: "Phishing",
      detected_at: "2025-04-03",
      tier: "Silver",
      category_id: "social_messaging",
      category: "Social Media",
      provider: "Custom domain",
      brand: "TikTok",
      key_features: {},
    }]);
    const result = browserModel.assessUrl("http://tiktokshopseller-vn.com");

    assert.equal(result.database_match.type, "exact_url");
    assert.equal(result.direct_database_verdict.record.tier, "Silver");
  });

test("SafeWeb URL variants trigger the easter egg and URL intelligence", () => {
  for (const url of [
    "https://jerryishere.github.io/safeweb",
    "http://JERRYISHERE.github.io/safeweb/?ref=check",
    "jerryishere.github.io/safeweb/",
  ]) {
    assert.equal(browserModel.isSafeWebUrl(browserModel.validateUrl(url)), true);
  }
  const identity = browserModel.classifyUrl("https://vietcombank-login.github.io/verify");
  assert.equal(identity.category_id, "banking_finance");
  assert.equal(identity.provider, "GitHub Pages");
  assert.equal(identity.brand, "Vietcombank");
  const safeweb = browserModel.assessUrl("https://jerryishere.github.io/safeweb");
  assert.equal(safeweb.brand_impersonation, null);
  assert.equal(safeweb.risk_level, "LOW");
  assert.equal(safeweb.model_consensus_bypassed, false);
});

test("official .gov.vn domains are forced to safe and bypass model consensus", () => {
  const result = browserModel.assessUrl("https://dichvucong.gov.vn/portal");

  assert.equal(result.prediction, "legitimate");
  assert.equal(result.probability, 0);
  assert.equal(result.risk_level, "LOW");
  assert.equal(result.model_consensus_bypassed, false);
  assert.equal(result.model_ensemble.probability, 0);
  assert.equal(result.models.gradient_boosting.probability, 0);
  assert.ok(result.reasons.some((reason) => reason.includes("Official Vietnamese government domain (.gov.vn)")
    || reason.includes("Tên miền chính thức")));
});

test("browser validation rejects empty, malformed, and non-HTTP URLs", () => {
  for (const value of ["", "   ", "ftp://example.com", "https://bad host.test", "http://[bad"]) {
    assert.throws(() => browserModel.validateUrl(value));
  }
});

test("browser validation heals bare names, domains, default ports, and trailing slashes", () => {
  assert.equal(browserModel.validateUrl("divineskins.gg"), "https://divineskins.gg");
  assert.equal(browserModel.validateUrl("vietcombank"), "https://vietcombank.com");
  assert.equal(browserModel.validateUrl("vietcombank/login?next=home"), "https://vietcombank.com/login?next=home");
  assert.equal(browserModel.validateUrl("HTTP://WWW.Example.COM:80/path/"), "http://www.example.com/path");
});

test("redirect and DNS inspection distinguish nested targets, NXDOMAIN, and resolver failures", () => {
  assert.equal(
    webInspection.unwrapRedirectParameters("https://short.example/?next=https%3A%2F%2Fexample.org%2Flogin"),
    "https://example.org/login",
  );
  assert.equal(
    webInspection.summarizeDnsReplies([
      ["A", { status: 3, answers: [] }],
      ["AAAA", { status: 3, answers: [] }],
    ]).domainExists,
    false,
  );
  assert.equal(
    webInspection.summarizeDnsReplies([["A", { status: 2, answers: [] }]]).domainExists,
    null,
  );
  assert.equal(
    webInspection.summarizeDnsReplies([
      ["A", { status: 3, answers: [] }],
      ["AAAA", null],
    ]).domainExists,
    false,
  );
  const resolved = webInspection.summarizeDnsReplies([
    ["A", { status: 0, answers: [{ type: 1, data: "192.0.2.5" }] }],
  ]);
  assert.equal(resolved.domainExists, true);
  assert.deepEqual(resolved.addresses, ["192.0.2.5"]);
  assert.equal(webInspection.summarizeDnsReplies([
    ["A", { status: 0, answers: [] }],
    ["AAAA", { status: 0, answers: [] }],
    ["CNAME", { status: 0, answers: [] }],
  ]).domainExists, false);
  assert.equal(webInspection.summarizeDnsReplies([
    ["A", { status: 0, answers: [{ type: 5, data: "target.example." }] }],
    ["AAAA", null],
    ["CNAME", null],
  ]).domainExists, true);
  assert.equal(webInspection.summarizeDnsReplies([
    ["A", { status: 0, answers: [] }],
    ["AAAA", null],
    ["CNAME", { status: 0, answers: [] }],
  ]).domainExists, null);
});

test("live requests are gated by explicit consent after local assessment", () => {
  const clientScript = fs.readFileSync(
    path.join(__dirname, "../web/static/script.js"),
    "utf8",
  );

  const reachabilityGate = clientScript.indexOf("const reachability = await resolveDns");
  const localAssessment = clientScript.indexOf("latestResult = assessUrl(url)");
  const liveRequest = clientScript.indexOf("latestResult = await inspectLive(url)");
  assert.ok(reachabilityGate >= 0 && localAssessment > reachabilityGate);
  assert.match(clientScript, /https:\/\/dns\.google\/resolve/);
  assert.match(clientScript, /https:\/\/cloudflare-dns\.com\/dns-query/);
  assert.match(clientScript, /2500/);
  assert.match(clientScript, /https:\/\/api\.microlink\.io/);
  assert.doesNotMatch(clientScript, /XMLHttpRequest|sendBeacon/);
});

test("all four language dictionaries include local model states", () => {
  const context = { window: {} };
  const translationsPath = path.join(__dirname, "../web/static/translations.js");
  vm.runInNewContext(fs.readFileSync(translationsPath, "utf8"), context);
  const dictionaries = context.window.safewebTranslations;
  const flattenKeys = (dictionary, prefix = "") => Object.entries(dictionary).flatMap(([key, value]) => {
    const name = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === "object" ? flattenKeys(value, name) : [name];
  });
  const englishKeys = flattenKeys(dictionaries.en).sort();

  for (const language of ["vi", "en", "fr", "de"]) {
    const dictionary = dictionaries[language];
    assert.ok(dictionary.modelReady);
    assert.ok(dictionary.modelLoading);
    assert.ok(dictionary.modelLoadFailed);
    assert.ok(dictionary.errorModelUnavailable);
    assert.deepEqual(flattenKeys(dictionary).sort(), englishKeys);
  }

  const template = fs.readFileSync(path.join(__dirname, "../web/templates/index.html"), "utf8");
  const referencedKeys = [...template.matchAll(/data-i18n(?:-attr)?="([^"]+)"/g)]
    .flatMap(([, declaration]) => declaration.split(";").map((entry) => entry.split(":").at(-1).trim()));
  const clientScript = fs.readFileSync(path.join(__dirname, "../web/static/script.js"), "utf8");
  const dynamicKeys = [...clientScript.matchAll(/\btranslation\(["']([^"']+)["']/g)].map(([, key]) => key);
  const dictionaryKeys = new Set(englishKeys);
  referencedKeys.forEach((key) => assert.ok(dictionaryKeys.has(key), `Missing translation key: ${key}`));
  dynamicKeys.forEach((key) => assert.ok(dictionaryKeys.has(key), `Missing dynamic translation key: ${key}`));
  const resultStateKeys = [
    "riskLevelUnknown",
    "riskLevelLow",
    "riskLevelCaution",
    "riskLevelHigh",
    "riskLevelVeryHigh",
    "verdictLow",
    "verdictCaution",
    "verdictHigh",
    "verdictVeryHigh",
    "recommendationVeryHigh1",
    "consensusBypassed",
    "directPhishingTitle",
    "signalObfuscation",
    "features.phishvn_entropy",
  ];
  const valueAt = (dictionary, key) => key.split(".").reduce((value, part) => value?.[part], dictionary);
  for (const key of resultStateKeys) {
    const englishValue = valueAt(dictionaries.en, key);
    for (const language of ["vi", "fr", "de"]) {
      const localizedValue = valueAt(dictionaries[language], key);
      assert.equal(typeof localizedValue, "string", `${language}.${key} must be a translated string`);
      assert.ok(localizedValue.trim(), `${language}.${key} must not be empty`);
      assert.notEqual(localizedValue, englishValue, `${language}.${key} must not fall back to English`);
    }
  }
  for (const language of ["vi", "en", "fr", "de"]) {
    assert.match(dictionaries[language].signalObfuscation, /\{count\}/);
    assert.match(dictionaries[language].consensusBypassedBrandRule, /\{brand\}/);
  }
  assert.equal(dictionaries.vi.heroTitle, "Phân tích bảo mật chuyên sâu cho mọi đường dẫn");
  assert.equal(dictionaries.en.heroTitle, "In-Depth Security Analysis for Web Links");
  assert.equal(dictionaries.fr.heroTitle, "Analyse de sécurité approfondie pour les liens Web");
  assert.equal(dictionaries.de.heroTitle, "Tiefgehende Sicherheitsanalyse für Web-Links");
});

test("result states, recommendations, and .gov.vn model bypass render in all languages", async () => {
  let assessmentCount = 0;
  const context = {
    window: {
      safewebTranslations: {},
      SafewebBrowserModel: {
        ...browserModel,
        assessUrl(...args) {
          assessmentCount += 1;
          return browserModel.assessUrl(...args);
        },
      },
      SafewebWebInspection: webInspection,
      safewebModel: globalThis.safewebModel,
    },
    document: {},
    localStorage: {},
    URL,
    AbortController,
    AbortSignal,
    setTimeout(callback, delay) { if (delay === 220) callback(); return 1; },
    clearTimeout() {},
    Option: class {
      constructor(text, value) { this.textContent = text; this.value = value; }
    },
    fetch: async () => ({
      ok: true,
      json: async () => ({
        records: [[
          "https://bank.example/login",
          0,
          "2025-01-02",
          "gold",
          "banking_finance",
          "Custom domain",
          "Example Bank",
          23,
          0,
          0,
          0,
          2.5,
        ]],
        categories: { banking_finance: "Banking and finance" },
      }),
    }),
  };
  const elementMap = new Map();
  const makeElement = () => ({
    textContent: "",
    className: "",
    style: {},
    dataset: {},
    classList: {
      toggle() {},
      add() {},
      remove() {},
    },
    items: [],
    listeners: {},
    value: "",
    replaceChildren(...items) { this.items = items; },
    append(...items) { this.items.push(...items); },
    addEventListener(type, callback) { this.listeners[type] = callback; },
    add(option) { this.items.push(option); },
    setAttribute() {},
    removeAttribute() {},
    showModal() {},
    hidden: false,
    scrollIntoView() {},
    focus() {},
    requestSubmit() {},
    querySelector() { return makeElement(); },
    querySelectorAll() { return []; },
  });

  context.document.querySelector = (selector) => {
    if (!elementMap.has(selector)) {
      const element = makeElement();
      if (selector === "#database-explorer") element.hidden = true;
      if (["#database-label-filter", "#database-category-filter", "#database-tier-filter"].includes(selector)) {
        element.value = "all";
      }
      elementMap.set(selector, element);
    }
    return elementMap.get(selector);
  };
  const languageOption = (language) => ({
    dataset: { language },
    listeners: {},
    addEventListener(type, callback) { this.listeners[type] = callback; },
    focus() {},
    setAttribute() {},
  });
  const options = ["vi", "en", "fr", "de"].map(languageOption);
  context.document.querySelectorAll = (selector) => {
    if (selector === ".language-option") return options;
    if (selector === "button:not([hidden]):not([disabled])") return options;
    if (selector === "[data-i18n]" || selector === "[data-i18n-attr]") return [];
    return [];
  };
  context.document.documentElement = { lang: "en", classList: { remove() {} } };
  context.document.baseURI = "https://safeweb.test/";
  context.document.body = makeElement();
  context.document.body.dataset = {};
  context.document.body.classList = { add() {}, remove() {} };
  context.document.activeElement = options[0];
  context.document.createElement = (tagName) => ({
    tagName,
    textContent: "",
    style: {},
    classList: { toggle() {} },
    items: [],
    listeners: {},
    append(...items) { this.items.push(...items); },
    appendChild(item) { this.items.push(item); },
    replaceChildren(...items) { this.items = items; },
    addEventListener(type, callback) { this.listeners[type] = callback; },
    setAttribute(name, value) { this[name] = value; },
    focus() {},
  });
  context.requestAnimationFrame = (callback) => callback();

  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../web/static/translations.js"), "utf8"), context);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../web/static/script.js"), "utf8"), context);

  const dictionaries = context.window.safewebTranslations;
  const assessment = {
    risk_level: "HIGH",
    risk_score: 80,
    verdict: "This URL shows multiple suspicious characteristics.",
    recommendations: [
      "Do not log in or provide personal information on this URL.",
      "Verify the site through an official channel before you trust it.",
    ],
    disclaimer: "This is a dataset-backed risk assessment, not proof that a destination is safe or malicious.",
    reasons: [],
    available_signals: {},
    explanations: [],
    features: {},
    prediction: "phishing",
  };
  for (const language of ["vi", "en", "fr", "de"]) {
    context.renderResult(assessment, language);
    const dictionary = dictionaries[language];
    assert.equal(elementMap.get("#result-title").textContent, dictionary.verdictHigh);
    assert.equal(elementMap.get("#risk-verdict").textContent, dictionary.verdictHigh);
    assert.equal(
      elementMap.get("#risk-badge").textContent,
      `${dictionary.riskLevelHigh} · 80% ${dictionary.riskScoreLabel}`,
    );
    assert.equal(elementMap.get("#result-limitations").textContent, dictionary.disclaimer);
    assert.deepEqual(
      elementMap.get("#recommendation-list").items.map((item) => item.textContent),
      [dictionary.recommendationHigh1, dictionary.recommendationHigh2],
    );
  }

  const governmentAssessment = browserModel.assessUrl("https://dichvucong.gov.vn/portal");
  assert.equal(governmentAssessment.risk_score, 0);
  assert.equal(governmentAssessment.model_consensus_bypassed, false);
  for (const language of ["vi", "en", "fr", "de"]) {
    context.renderResult(governmentAssessment, language);
    const dictionary = dictionaries[language];
    assert.equal(
      elementMap.get("#ensemble-summary").textContent,
      `${dictionary.ensembleBenign} · 0%`,
    );
    assert.equal(elementMap.get("#identity-government").textContent, dictionary.identityOfficialGovernment);
    assert.equal(elementMap.get("#identity-domain").textContent, "dichvucong.gov.vn");
    const modelCards = elementMap.get("#model-consensus").items;
    assert.equal(modelCards.length, 3);
    assert.deepEqual(
      modelCards.map((card) => card.items[2]?.textContent),
      Array(3).fill(`0% ${dictionary.phishingRisk}`),
    );
  }

  const ipAssessment = browserModel.assessUrl("http://185.220.101.1/admin");
  context.renderResult(ipAssessment, "en");
  assert.equal(elementMap.get("#identity-domain").textContent, "185.220.101.1");

  await elementMap.get("#database-toggle").listeners.click();
  const databaseRows = elementMap.get("#database-rows");
  for (const language of ["vi", "en", "fr", "de"]) {
    options.find((option) => option.dataset.language === language).listeners.click();
    const dictionary = dictionaries[language];
    assert.deepEqual(
      elementMap.get("#database-stats").items.map((stat) => stat.items[1].textContent),
      [
        dictionary.databaseStatTotal,
        dictionary.databaseStatPhishing,
        dictionary.databaseStatBenign,
        dictionary.databaseStatCategories,
        dictionary.databaseStatBrands,
      ],
    );
    const row = databaseRows.items[0];
    assert.equal(row.items[1].textContent, dictionary.databaseFilterBenign);
    assert.equal(row.items[3].textContent, dictionary.tierGold);
    assert.equal(row.items[4].textContent, `${dictionary.categories.banking_finance} · Example Bank`);
    assert.equal(elementMap.get("#database-category-filter").items[1].textContent, dictionary.categories.banking_finance);
  }

  const requests = [];
  context.fetch = async (url) => {
    requests.push(String(url));
    if (String(url).includes("dns.google") || String(url).includes("cloudflare-dns.com")) {
      const missing = String(url).includes("v1etjeta1r.com");
      return {
        ok: true,
        json: async () => ({
          Status: missing ? 3 : 0,
          Answer: !missing && String(url).includes("type=A&") ? [{ type: 1, data: "192.0.2.1" }]
            : !missing && String(url).endsWith("type=A") ? [{ type: 1, data: "192.0.2.1" }] : [],
        }),
      };
    }
    if (String(url).includes("api.microlink.io")) {
      return { ok: true, json: async () => ({ data: {} }) };
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  const progress = elementMap.get("#scan-progress") || context.document.querySelector("#scan-progress");
  progress.querySelectorAll = () => [];
  const submitButton = makeElement();
  submitButton.querySelector = () => makeElement();
  elementMap.get("#analysis-form").querySelector = () => submitButton;
  const liveToggle = context.document.querySelector("#live-inspection-toggle");
  liveToggle.checked = true;
  context.document.querySelector("#screenshot-toggle").checked = true;
  const urlInput = elementMap.get("#url-input");
  const submit = elementMap.get("#analysis-form").listeners.submit;
  urlInput.value = "v1etjeta1r.com";
  await submit({ preventDefault() {} });
  let latest = vm.runInNewContext("latestResult", context);
  assert.equal(latest.status, "unreachable");
  assert.equal(latest.risk_score, null);
  assert.equal(latest.brand_impersonation, "Vietjet Air");
  assert.equal(assessmentCount, 0);
  assert.equal(context.document.body.dataset.verdictState, "verdict-unreachable");
  assert.equal(elementMap.get("#risk-badge").textContent, dictionaries.vi.badgeUnreachable);
  assert.equal(elementMap.get("#company-authenticity-card").hidden, false);
  assert.match(elementMap.get("#company-card-title").textContent, /Vietjet Air/);
  assert.equal(elementMap.get("#consensus-card").hidden, true);
  assert.equal(elementMap.get("#screenshot-card").hidden, true);
  assert.equal(elementMap.get("#screenshot-toggle").disabled, true);
  assert.ok(requests.every((url) => url.includes("dns.google")));

  requests.length = 0;
  urlInput.value = "https://www.wikipedia.org/wiki/Special:Random";
  await submit({ preventDefault() {} });
  latest = vm.runInNewContext("latestResult", context);
  assert.equal(latest.live_inspection.domainExists, true);
  assert.ok(assessmentCount > 0);
  assert.equal(latest.risk_score, 0);
  assert.ok(latest.model_ensemble.probability > 0.9);
  assert.equal(latest.asset_gate_safe_override, true);
  assert.equal(context.document.body.dataset.verdictState, "verdict-safe");
  for (const language of ["vi", "en", "fr", "de"]) {
    context.renderResult(latest, language);
    const dictionary = dictionaries[language];
    assert.equal(elementMap.get("#risk-badge").textContent, `${dictionary.riskLevelLow} · 0% ${dictionary.riskScoreLabel}`);
    assert.deepEqual(
      elementMap.get("#recommendation-list").items.map((item) => item.textContent),
      [dictionary.recommendationLow1, dictionary.recommendationLow2],
    );
    assert.equal(elementMap.get("#ensemble-summary").textContent, dictionary.consensusAssetGateOverride);
    assert.equal(elementMap.get("#model-consensus").hidden, true);
    assert.equal(context.translateUrlIdentity("Custom domain", language), dictionary.customDomain);
    assert.equal(context.translateUrlIdentity("No known brand signature", language), dictionary.noKnownBrandSignature);
    assert.equal(context.translateBackendText("No brand impersonation or asset-theft behavior detected.", language), dictionary.verdictNoBrandRisk);
    assert.doesNotMatch(dictionary.scoreBreakdown, /\{database\}/);
  }
  assert.ok(requests.some((url) => url.includes("api.microlink.io")));
});