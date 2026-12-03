const translations = window.safewebTranslations || { en: {} };
const {
  analyzeCompanyAuthenticity,
  assessUrl,
  classifyUrl,
  getPhishingExamples,
  setDatabaseRecords,
  setModelData,
  validateUrl,
} = window.SafewebBrowserModel || {};
const supportedLanguages = ["vi", "en", "fr", "de"];
const storageKey = "safeweb.language";
const form = document.querySelector("#analysis-form");
const input = document.querySelector("#url-input");
const message = document.querySelector("#form-message");
const dialog = document.querySelector("#language-dialog");
const languageSwitcher = document.querySelector("#language-switcher");
const languageCode = document.querySelector("#language-code");
const languageOptions = [...document.querySelectorAll(".language-option")];
const confirmLanguage = document.querySelector("#language-confirm");
const cancelLanguage = document.querySelector("#language-cancel");
let currentLanguage = "vi";
let selectedLanguage = "vi";
let hasConfirmedLanguage = false;
let returnFocusElement = null;
let latestResult = null;
let latestEnteredUrl = null;
let latestNormalizedUrl = null;
let currentMessageKey = null;
let databaseRecords = [];
let databaseRecordsPromise = null;
let modelLoadPromise = null;
let modelLoadFailed = false;
let databasePage = 0;
const databasePageSize = 25;

function translation(key, language = currentLanguage) {
  const parts = key.split(".");
  const read = (value) => parts.reduce((entry, part) => entry?.[part], value);
  return read(translations[language]) ?? read(translations.en) ?? key;
}

function translateUrlIdentity(value, language) {
  const keys = {
    "Custom domain": "customDomain",
    "No known brand signature": "noKnownBrandSignature",
  };
  return keys[value] ? translation(keys[value], language) : value;
}

function setTranslatedAttributes(element, declarations, language) {
  declarations.split(";").forEach((declaration) => {
    const [attribute, key] = declaration.split(":").map((part) => part.trim());
    if (attribute && key) element.setAttribute(attribute, translation(key, language));
  });
}

function isBrowserModelReady() {
  return Boolean(
    window.safewebModel?.trees?.length
    || window.safewebModel?.models?.random_forest?.trees?.length,
  );
}

function applyLanguage(language) {
  const locale = supportedLanguages.includes(language) ? language : "en";
  document.documentElement.lang = locale;
  document.title = translation("pageTitle", locale);
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = translation(element.dataset.i18n, locale);
  });
  document.querySelectorAll("[data-i18n-attr]").forEach((element) => {
    setTranslatedAttributes(element, element.dataset.i18nAttr, locale);
  });
  languageCode.textContent = locale.toUpperCase();
  const modelState = document.querySelector(".model-state");
  if (modelState) {
    const stateKey = isBrowserModelReady()
      ? "modelReady"
      : modelLoadFailed
        ? "modelLoadFailed"
        : modelLoadPromise
          ? "modelLoading"
          : "modelMissing";
    modelState.textContent = translation(stateKey, locale);
  }
  if (currentMessageKey) message.textContent = translation(currentMessageKey, locale);
  if (latestNormalizedUrl) {
    const normalizedNote = document.querySelector("#normalized-note");
    normalizedNote.hidden = latestNormalizedUrl === latestEnteredUrl;
    normalizedNote.textContent = normalizedNote.hidden
      ? ""
      : `${translation("normalizedUrl", locale)} ${latestNormalizedUrl}`;
  }
  const themeNextKey = {
    dark: "themeContrast",
    "high-contrast": "themeLight",
    light: "themeDark",
  }[document.body.dataset.theme || "dark"];
  const themeButton = document.querySelector("#theme-switcher");
  if (themeButton) {
    themeButton.textContent = translation(themeNextKey, locale);
    themeButton.setAttribute("aria-label", `${translation("themeControl", locale)}: ${translation(themeNextKey, locale)}`);
  }
  if (latestResult) renderResult(latestResult, locale);
  if (databaseRecords.length && !document.querySelector("#database-explorer").hidden) {
    renderDatabaseExplorer(locale);
  }
}

function loadBrowserModel() {
  if (isBrowserModelReady()) {
    setModelData(window.safewebModel);
    return Promise.resolve();
  }
  if (modelLoadPromise) return modelLoadPromise;

  modelLoadFailed = false;
  applyLanguage(currentLanguage);
  const script = document.createElement("script");
  script.async = true;
  script.src = new URL("static/model-data.js?v=v3-pipeline", document.baseURI).href;
  modelLoadPromise = new Promise((resolve, reject) => {
    script.addEventListener("load", () => {
      try {
        setModelData(window.safewebModel);
        applyLanguage(currentLanguage);
        resolve();
      } catch (error) {
        reject(error);
      }
    }, { once: true });
    script.addEventListener("error", () => {
      reject(new Error("The browser model could not be downloaded."));
    }, { once: true });
    document.head.append(script);
  }).catch((error) => {
    modelLoadPromise = null;
    modelLoadFailed = true;
    applyLanguage(currentLanguage);
    throw error;
  });
  return modelLoadPromise;
}

function scheduleBrowserModelLoad() {
  if (!hasConfirmedLanguage) return;
  window.setTimeout(() => {
    loadBrowserModel().catch((error) => {
      console.error("SafeWeb model loading failed.", error);
    });
  }, 100);
}

function setMessage(key) {
  currentMessageKey = key;
  message.textContent = key ? translation(key) : "";
}

function updateLanguageOptions() {
  languageOptions.forEach((option) => {
    const selected = option.dataset.language === selectedLanguage;
    option.setAttribute("aria-checked", String(selected));
  });
}

function selectLanguage(language) {
  if (!supportedLanguages.includes(language)) return;
  selectedLanguage = language;
  updateLanguageOptions();
  applyLanguage(language);
}

function openLanguageDialog(trigger = null) {
  returnFocusElement = trigger;
  selectedLanguage = currentLanguage;
  cancelLanguage.hidden = !hasConfirmedLanguage;
  updateLanguageOptions();
  dialog.removeAttribute("open");
  dialog.showModal();
  document.body.classList.add("language-open");
  applyLanguage(selectedLanguage);
  requestAnimationFrame(() => {
    const selectedOption = languageOptions.find((option) => option.dataset.language === selectedLanguage);
    (selectedOption || languageOptions[0]).focus();
  });
}

function readPreference() {
  try {
    const value = localStorage.getItem(storageKey);
    const valid = supportedLanguages.includes(value);
    return { exists: value !== null, valid, language: valid ? value : "vi" };
  } catch {
    return { exists: false, valid: false, language: "vi" };
  }
}

function savePreference(language) {
  try {
    localStorage.setItem(storageKey, language);
  } catch {
    // Keep the current selection for this visit when storage is unavailable.
  }
}

function translateExplanation(explanation, language) {
  const explanationKeys = {
    "The URL is unusually long, a signal considered by the model.": "signalLong",
    "The hostname contains several subdomain levels.": "signalSubdomains",
    "The hostname is an IP address rather than a domain name.": "signalIp",
    "The URL contains many non-alphanumeric characters.": "signalSpecial",
    "The URL has relatively high character entropy.": "signalEntropy",
    "No configured URL signals stood out; this is not proof of safety.": "signalNone",
    "No strong URL-only signals were detected.": "signalNone",
    "URL contains user info or authentication-style syntax.": "reasonUrlUserInfo",
    "URL includes percent-encoded content.": "reasonUrlPercentEncoded",
    "Risk indicators support a silent calibration prior.": "reasonSilentPrior",
    "URL and AI risk indicators support a phishing calibration prior.": "reasonPhishingPrior",
    "No brand impersonation or asset-theft behavior detected.": "verdictNoBrandRisk",
    "No brand impersonation or asset-theft behavior was detected; high entropy or URL length alone does not establish phishing.": "reasonNoBrandRisk",
    "The URL has no confirmed brand impersonation or asset-theft behavior.": "reasonNoAssetTheftRisk",
    "No configured URL asset-theft risk signals were detected.": "verdictNoAssetTheftRisk",
  };

  if (typeof explanation === "string") {
    if (explanationKeys[explanation]) return translation(explanationKeys[explanation], language);
    const officialBrand = explanation.match(/^Official (.+) domain recognized; the URL-only model warning was adjusted\.$/);
    if (officialBrand) {
      return translation("officialDomainAdjusted", language).replace("{brand}", officialBrand[1]);
    }
    const trustedBrand = explanation.match(/^Official (.+) domain recognized; page content is not verified\.$/);
    if (trustedBrand) {
      return translation("officialDomainRecognized", language).replace("{brand}", trustedBrand[1]);
    }
    const brandLookalike = explanation.match(/^Potential brand lookalike detected: (.+)\.$/);
    if (brandLookalike) {
      return translation("signalBrandLookalike", language).replace("{brand}", brandLookalike[1]);
    }
    if (explanation === "Official Vietnamese government domain (.gov.vn) recognized.") {
      return translation("signalGovVnOfficial", language);
    }
    if (explanation === "Official Vietnamese government domain (.gov.vn) has high trust; the URL structure shows no brand impersonation or asset-theft behavior.") {
      return translation("reasonGovernmentTrusted", language);
    }
    if (explanation === "The official domain has high trust; the URL structure shows no brand impersonation or asset-theft behavior."
      || explanation === "Tên miền chính thức có độ tin cậy cao, cấu trúc URL không có dấu hiệu giả mạo thương hiệu hoặc chiếm đoạt tài sản.") {
      return translation("reasonOfficialDomainTrusted", language);
    }
    if (explanation === "Custom rule applied: official Vietnamese government domain (.gov.vn).") {
      return translation("consensusBypassedGov", language);
    }
    const bypassBrandRule = explanation.match(/^Custom rule applied: potential brand lookalike \((.+)\)\.$/);
    if (bypassBrandRule) {
      return translation("consensusBypassedBrandRule", language).replace("{brand}", bypassBrandRule[1]);
    }
    if (explanation.startsWith("URL is unusually long:")) return translation("signalLong", language);
    if (explanation.startsWith("Hostname contains")) return translation("signalSubdomains", language);
    if (explanation.startsWith("Hostname uses an IP address")) return translation("signalIp", language);
    if (explanation.startsWith("URL entropy is")) return translation("signalEntropy", language);
    if (explanation.startsWith("PhiUSIIL obfuscation signal:")) {
      const count = explanation.match(/(\d+) encoded characters?\./)?.[1] || "0";
      return translation("signalObfuscation", language).replace("{count}", count);
    }
    if (explanation.startsWith("Suspicious keywords detected")) {
      const keywordSuffix = explanation.replace(/^Suspicious keywords detected:\s*/, "").replace(/\.$/, "");
      return translation("signalKeywords", language).replace("{keywords}", keywordSuffix);
    }
    const suspiciousTld = explanation.match(/^High-risk domain extension \(\.([^)]+)\) detected\.$/);
    if (suspiciousTld) {
      return translation("signalSuspiciousTld", language).replace("{tld}", suspiciousTld[1]);
    }
    if (explanation.startsWith("IDN punycode hostname detected:")) {
      return translation("signalPunycode", language);
    }
    if (explanation.startsWith("No strong URL-only signals")) return translation("signalNone", language);
  }

  const keywordPrefix = "The URL contains configured keyword signals: ";
  if (typeof explanation === "string" && explanation.startsWith(keywordPrefix)) {
    const keywords = explanation.slice(keywordPrefix.length).replace(/\.$/, "");
    return translation("signalKeywords", language).replace("{keywords}", keywords);
  }
  return translation("signalUnknown", language);
}

function riskTheme(level) {
  const themes = {
    LOW: "safe",
    CAUTION: "caution",
    HIGH: "high-risk",
    "VERY HIGH": "danger",
  };
  return themes[level] || "safe";
}

function riskClass(level) {
  const classes = {
    LOW: "low",
    CAUTION: "caution",
    HIGH: "high",
    "VERY HIGH": "danger",
  };
  return classes[level] || "low";
}

function riskLabel(level, language = currentLanguage) {
  const labels = {
    LOW: "riskLevelLow",
    CAUTION: "riskLevelCaution",
    HIGH: "riskLevelHigh",
    "VERY HIGH": "riskLevelVeryHigh",
  };
  return translation(labels[level] || "riskLevelLow", language);
}

function translateBackendText(text, language = currentLanguage) {
  const verbatimText = text || "";
  const textKeys = {
    "No strong URL-only warning was detected.": "verdictLow",
    "The URL shows some risky characteristics and deserves caution.": "verdictCaution",
    "This URL shows multiple suspicious characteristics.": "verdictHigh",
    "This URL shows strong phishing indicators and should not be trusted.": "verdictVeryHigh",
    "The official domain has high trust; the URL structure shows no brand impersonation or asset-theft behavior.": "verdictOfficialDomainTrusted",
    "Tên miền chính thức có độ tin cậy cao, cấu trúc URL không có dấu hiệu giả mạo thương hiệu hoặc chiếm đoạt tài sản.": "verdictOfficialDomainTrusted",
    "No brand impersonation or asset-theft behavior detected.": "verdictNoBrandRisk",
    "No configured URL asset-theft risk signals were detected.": "verdictNoAssetTheftRisk",
    "The URL has no confirmed brand impersonation or asset-theft behavior.": "reasonNoAssetTheftRisk",
    "No brand impersonation or asset-theft behavior was detected; high entropy or URL length alone does not establish phishing.": "reasonNoBrandRisk",
    "Official Vietnamese government domain (.gov.vn) has high trust; the URL structure shows no brand impersonation or asset-theft behavior.": "reasonGovernmentTrusted",
    "URL contains user info or authentication-style syntax.": "reasonUrlUserInfo",
    "URL includes percent-encoded content.": "reasonUrlPercentEncoded",
    "Risk indicators support a silent calibration prior.": "reasonSilentPrior",
    "URL and AI risk indicators support a phishing calibration prior.": "reasonPhishingPrior",
    "No strong URL-only warning was detected. Still review the sender before sharing sensitive details.": "recommendationLow1",
    "Verify the domain through an official source before entering credentials.": "recommendationLow2",
    "Check the domain and sender carefully before continuing.": "recommendationCaution1",
    "Do not enter passwords or payment details unless the destination has been verified separately.": "recommendationCaution2",
    "Do not log in or provide personal information on this URL.": "recommendationHigh1",
    "Verify the site through an official channel before you trust it.": "recommendationHigh2",
    "Do not continue to this page or enter credentials, banking details, or MFA codes.": "recommendationVeryHigh1",
    "Close the page and reach the service through the official website or app.": "recommendationVeryHigh2",
    "This URL uses an official Vietnamese government domain suffix (.gov.vn).": "recommendationGovVn1",
    "This assessment uses only URL text and local model features. Domain age, DNS status, reputation feeds, and page content are not checked unless a trusted client-side source is available.": "disclaimer",
    "This is a dataset-backed risk assessment, not proof that a destination is safe or malicious.": "disclaimer",
    "Official Vietnamese government domain (.gov.vn) recognized.": "signalGovVnOfficial",
  };
  const brandMatch = verbatimText.match(/^Potential brand lookalike detected: (.+)\.$/);
  if (brandMatch) {
    return translation("signalBrandLookalike", language).replace("{brand}", brandMatch[1]);
  }
  return translation(textKeys[verbatimText] || verbatimText, language);
}

function renderResult(result, language = currentLanguage) {
  const level = result.risk_level || "LOW";
  const analysisGrid = document.querySelector(".analysis-grid");
  analysisGrid.hidden = false;
  analysisGrid.dataset.hasLive = result.live_inspection ? "true" : "false";
  document.body.classList.add("has-result");
  const unreachable = result.status === "unreachable";
  document.body.dataset.riskState = unreachable ? "unreachable" : riskTheme(level);
  const verdictState = unreachable
    ? "verdict-unreachable"
    : result.easter_egg
    ? "verdict-easter-egg"
    : result.direct_database_verdict?.label === "Phishing" || level === "VERY HIGH"
      ? "verdict-danger"
      : result.direct_database_verdict?.label === "Benign" || level === "LOW"
        ? "verdict-safe"
        : "verdict-warning";
  document.body.dataset.verdictState = verdictState;
  document.querySelector("#reset-result").hidden = false;

  const predictionKey = result.prediction === "phishing"
    ? "predictionSuspicious"
    : "predictionLegitimate";
  const directLabel = result.direct_database_verdict?.label;
  const directTitle = null;
  const verdictKey = unreachable
    ? "verdictDomainMissing"
    : result.easter_egg
    ? "easterEggHeadline"
    : directTitle
      ? null
      : result.live_inspection?.domainExists === false
    ? "verdictDomainMissing"
    : predictionKey;
  const translatedVerdict = unreachable
    ? (result.brand_impersonation
      ? `${translation("verdictDomainMissing", language)} — ${translation("brandWarningNote", language)}`
      : translation("verdictDomainMissing", language))
    : result.live_inspection?.domainExists === false
      ? translation(verdictKey, language)
    : result.easter_egg
      ? translation("easterEggHeadline", language)
      : directTitle || translateBackendText(result.verdict || translation(verdictKey, language), language);
  document.querySelector("#result-title").textContent = translatedVerdict;

  const badge = document.querySelector("#risk-badge");
  badge.textContent = unreachable
    ? translation("badgeUnreachable", language)
    : result.easter_egg
    ? translation("easterEggBadge", language)
    : `${riskLabel(level, language)} · ${result.risk_score ?? Math.round((result.probability || 0) * 100)}% ${translation("riskScoreLabel", language)}`;
  badge.className = `risk-badge risk-${unreachable ? "unreachable" : result.easter_egg ? "easter" : riskClass(level)}`;

  const levelLabel = document.querySelector("#risk-level-label");
  levelLabel.textContent = unreachable ? translation("badgeUnreachable", language) : result.easter_egg
    ? translation("easterEggBadge", language)
    : directLabel === "Phishing"
      ? translation("directPhishingShort", language)
      : directLabel === "Benign"
        ? translation("directBenignShort", language)
        : riskLabel(level, language);
  const verdict = document.querySelector("#risk-verdict");
  verdict.textContent = result.easter_egg ? translation("easterEggHeadline", language) : translatedVerdict;
  document.querySelector("#verdict-icon").textContent = unreachable ? "?" : ({
    LOW: "✓", CAUTION: "!", HIGH: "!", "VERY HIGH": "×",
  })[level] || "?";
  const meter = document.querySelector("#signal-meter");
  meter.hidden = unreachable;
  const severity = ({ LOW: 1, CAUTION: 2, HIGH: 3, "VERY HIGH": 4 })[level] || 0;
  meter.replaceChildren(...[1, 2, 3, 4].map((step) => {
    const segment = document.createElement("span");
    segment.className = step <= severity ? `meter-segment ${riskClass(level)}` : "meter-segment";
    return segment;
  }));
  meter.setAttribute("aria-label", riskLabel(level, language));
  const scoreParts = result.risk_score_components;
  document.querySelector("#risk-score-breakdown").textContent = scoreParts
    ? translation("scoreBreakdown", language)
      .replace("{model}", String(scoreParts.model))
      .replace("{structure}", String(scoreParts.url_structure))
      .replace("{brand}", String(scoreParts.brand))
      .replace("{category}", String(scoreParts.url_category))
      .replace("{total}", String(scoreParts.total))
      .replace("{adjustment}", String(scoreParts.official_brand_adjustment))
    : "";
  renderIdentity(result, language);

  const sources = document.querySelector("#verification-sources");
  sources.replaceChildren();
  const sourceLabels = [
    ["machine_learning", "mlChecked"],
  ];
  sourceLabels.forEach(([name, key]) => {
    const badge = document.createElement("span");
    const matchVariant = name === "database" && result.database_match?.matched
      ? (result.direct_database_verdict?.label === "Benign" ? " matched-safe" : " matched")
      : "";
    badge.className = `source-pill${matchVariant}`;
    badge.textContent = translation(key, language);
    sources.append(badge);
  });
  if (result.live_inspection) {
    const badge = document.createElement("span");
    badge.className = "source-pill live";
    badge.textContent = translation("liveChecked", language);
    sources.append(badge);
  }

  renderModelConsensus(result, language);
  renderCompanyAuthenticity(result, language);
  renderDirectVerdict(result, language);
  renderUrlIntelligence(result, language);
  renderEasterEgg(result, language);
  renderCounterexamples(result, language);

  const reasons = Array.isArray(result.reasons) && result.reasons.length
    ? result.reasons
    : Array.isArray(result.explanations)
      ? result.explanations
      : [];
  const reasonList = document.querySelector("#reason-list");
  reasonList.replaceChildren();
  reasons.forEach((explanation) => {
    const item = document.createElement("li");
    item.textContent = translateExplanation(explanation, language);
    reasonList.append(item);
  });

  const availableSignals = result.available_signals || {};
  const signalSummary = document.querySelector("#signal-summary");
  signalSummary.replaceChildren();
  Object.entries(availableSignals).forEach(([name, value]) => {
    const item = document.createElement("li");
    item.className = `criterion ${value === "Not checked" ? "unchecked" : ["Risk prior", "Warning", "HTTP detected", "Domain not found"].includes(value) ? "warning" : "checked"}`;
    const label = document.createElement("span");
    const status = document.createElement("span");
    label.textContent = translation(`criteria.${name}`, language);
    const statusKeys = {
      Checked: "statusChecked",
      "Not checked": "statusNotChecked",
      "Risk prior": "statusDatabaseMatch",
      Warning: "statusWarning",
      "HTTPS detected": "statusHttps",
      "HTTP detected": "statusHttp",
      "Domain resolves": "statusDomainLive",
      "Domain not found": "statusDomainMissing",
      Inspected: "statusInspected",
      "Not available": "statusUnavailable",
      "Verified brand domain": "statusOfficialDomain",
      "Informational only": "statusInformational",
      Bypassed: "statusBypassed",
    };
    status.textContent = translation(statusKeys[value] || "statusChecked", language);
    status.className = "criterion-status";
    item.append(label, status);
    signalSummary.append(item);
  });

  const recommendations = Array.isArray(result.recommendations) && result.recommendations.length
    ? result.recommendations
    : unreachable
      ? [translation("recommendationUnreachable", language)]
    : [translation("recommendationGeneric", language)];
  const recommendationList = document.querySelector("#recommendation-list");
  recommendationList.replaceChildren();
  recommendations.forEach((itemText) => {
    const item = document.createElement("li");
    item.textContent = translateBackendText(itemText, language);
    recommendationList.append(item);
  });

  const limitations = document.querySelector("#result-limitations");
  limitations.textContent = `${translation("disclaimer", language)}${result.live_inspection ? translation("liveDisclaimer", language) : ""}`;

  const explanations = Array.isArray(result.explanations) ? result.explanations : [];
  const signalList = document.querySelector("#signal-list");
  signalList.replaceChildren();
  explanations.forEach((explanation) => {
    const item = document.createElement("li");
    item.textContent = translateExplanation(explanation, language);
    signalList.append(item);
  });
  document.querySelector("#signal-count").textContent = String(explanations.length);

  const featureList = document.querySelector("#feature-list");
  featureList.replaceChildren();
  Object.entries(result.features || {}).forEach(([name, value]) => {
    const pair = document.createElement("div");
    const label = document.createElement("dt");
    const amount = document.createElement("dd");
    const featureKey = `features.${name}`;
    const translatedName = translation(featureKey, language);
    label.textContent = translatedName === featureKey ? name.replaceAll("_", " ") : translatedName;
    amount.textContent = typeof value === "number"
      ? value.toFixed(2).replace(/\.00$/, "")
      : String(value);
    pair.append(label, amount);
    featureList.append(pair);
  });
  document.querySelector("#result-disclaimer").textContent = translation("disclaimer", language);
  renderLiveInspection(result.live_inspection, language);
}

function renderModelConsensus(result, language) {
  const modelNames = {
    gradient_boosting: "Gradient Boosting",
    random_forest: "Random Forest",
    logistic_regression: language === "vi" ? "Hồi quy Logistic" : "Logistic Regression",
  };
  const displayOrder = ["gradient_boosting", "random_forest", "logistic_regression"];
  const panel = document.querySelector("#model-consensus");
  document.querySelector("#consensus-card").hidden = result.status === "unreachable";
  panel.replaceChildren();
  if (result.status === "unreachable") return;
  if (result.asset_gate_safe_override) {
    panel.hidden = true;
    document.querySelector("#ensemble-summary").textContent = translation("consensusAssetGateOverride", language);
    return;
  }
  displayOrder.forEach((name) => {
    const assessment = result.models?.[name];
    if (!assessment) return;
    const card = document.createElement("div");
    card.className = `model-score model-score-${assessment.prediction === "phishing" ? "danger" : "safe"}`;
    const title = document.createElement("h4");
    const verdict = document.createElement("strong");
    const score = document.createElement("span");
    const progress = document.createElement("span");
    const bypassed = Boolean(result.model_consensus_bypassed);
    const probability = bypassed ? 0 : Math.round(assessment.probability * 100);
    title.textContent = modelNames[name] || name;
    verdict.textContent = assessment.prediction === "phishing"
      ? translation("predictionSuspicious", language)
      : translation("predictionLegitimate", language);
    score.textContent = `${probability}% ${translation("phishingRisk", language)}`;
    progress.className = "model-score-bar";
    progress.setAttribute("role", "img");
    progress.setAttribute("aria-label", score.textContent);
    const fill = document.createElement("span");
    fill.style.width = `${probability}%`;
    progress.append(fill);
    card.append(title, verdict, score, progress);
    panel.append(card);
  });
  const ensemble = result.model_ensemble || result;
  const bypassed = Boolean(result.model_consensus_bypassed);
  const ensembleText = bypassed
    ? translation("consensusBypassed", language)
    : `${translation(ensemble.prediction === "phishing" ? "ensemblePhishing" : "ensembleBenign", language)} · ${Math.round(ensemble.probability * 100)}%`;
  const brandOverrideText = result.brand_impersonation
    ? `${translation("brandOverrideSummary", language)} (${result.brand_impersonation}) · `
    : "";
  const officialDomainText = result.risk_score_components?.official_brand_adjustment < 0
    ? `${translation("officialDomainAdjustmentSummary", language)} (${result.url_category?.brand || "brand"}) · `
    : "";
  const directLabel = result.direct_database_verdict?.label;
  document.querySelector("#ensemble-summary").textContent = result.easter_egg
    ? translation("easterEggBadge", language)
    : directLabel
      ? `${directLabel === "Phishing" ? translation("directPhishingShort", language) : translation("directBenignShort", language)} · ${brandOverrideText}${ensembleText}`
      : `${brandOverrideText || officialDomainText}${ensembleText}`;
}

function renderCompanyAuthenticity(result, language = currentLanguage) {
  const panel = document.querySelector("#company-authenticity-card");
  if (!panel) return;
  if (result.easter_egg) {
    panel.hidden = true;
    return;
  }
  const auth = result.company_authenticity
    || (typeof analyzeCompanyAuthenticity === "function" && result.url
      ? analyzeCompanyAuthenticity(result.url)
      : null);
  if (!auth || (auth.status === "unverified_domain" && !auth.spoof_type)) {
    panel.hidden = true;
    return;
  }

  panel.hidden = false;
  const titleEl = document.querySelector("#company-card-title");
  const pillEl = document.querySelector("#company-status-pill");
  const summaryEl = document.querySelector("#company-card-summary");
  const compareEl = document.querySelector("#company-domain-compare");
  compareEl.replaceChildren();

  const makeCompareBox = (caption, value, variant) => {
    const box = document.createElement("div");
    box.className = `domain-compare-box ${variant}`;
    const label = document.createElement("span");
    label.className = "domain-compare-label";
    label.textContent = caption;
    const hostCode = document.createElement("code");
    hostCode.className = "domain-compare-value";
    hostCode.textContent = value;
    box.append(label, hostCode);
    return box;
  };

  if (auth.status === "verified_official") {
    panel.className = "company-card company-safe";
    titleEl.textContent = translation("companyVerifiedTitle", language).replace("{brand}", auth.brand);
    pillEl.className = "company-status-pill pill-safe";
    pillEl.textContent = translation("companyStatusOfficial", language);
    summaryEl.textContent = translation("companySummaryOfficial", language).replace("{brand}", auth.brand);
    compareEl.append(
      makeCompareBox(translation("companyScannedHostLabel", language), auth.entered_host, "box-safe"),
      makeCompareBox(
        translation("companyOfficialDomainLabel", language).replace("{brand}", auth.brand),
        (auth.official_domains || [auth.registrable_domain]).join(" · "),
        "box-official",
      ),
    );
    return;
  }

  if (auth.status === "impersonation_detected") {
    panel.className = "company-card company-danger";
    titleEl.textContent = translation("companyImpersonationTitle", language).replace("{brand}", auth.brand);
    pillEl.className = "company-status-pill pill-danger";
    pillEl.textContent = translation("companyStatusImpersonation", language);
    const summaryKey = auth.spoof_type === "subdomain_spoof"
      ? "companySummarySubdomain"
      : auth.spoof_type === "combo_squatting"
        ? "companySummaryCombo"
        : "companySummaryTyposquat";
    summaryEl.textContent = translation(summaryKey, language)
      .replace("{brand}", auth.brand)
      .replace("{token}", auth.matched_token || auth.entered_host)
      .replace("{domain}", auth.registrable_domain);
    compareEl.append(
      makeCompareBox(translation("companyScannedHostLabel", language), auth.entered_host, "box-danger"),
      makeCompareBox(
        translation("companyOfficialDomainLabel", language).replace("{brand}", auth.brand),
        (auth.official_domains || []).join(" · "),
        "box-official",
      ),
    );
    return;
  }

  panel.className = "company-card company-warn";
  titleEl.textContent = translation("companyWarningHostTitle", language);
  pillEl.className = "company-status-pill pill-warn";
  pillEl.textContent = translation("companyStatusSuspiciousHost", language);
  summaryEl.textContent = translation(
    auth.spoof_type === "ip_host" ? "companySummaryIpHost" : "companySummaryPunycode",
    language,
  );
  compareEl.append(
    makeCompareBox(translation("companyScannedHostLabel", language), auth.entered_host, "box-warn"),
    makeCompareBox(translation("companyActualRootLabel", language), auth.registrable_domain, "box-neutral"),
  );
}

function renderIdentity(result, language) {
  let url;
  try {
    url = new URL(result.url);
  } catch {
    return;
  }
  const hostname = url.hostname.toLowerCase().replace(/^www\./u, "").replace(/^\[|\]$/gu, "");
  const isIpv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
  const isIpv6 = hostname.includes(":");
  const labels = hostname.split(".");
  const multiLabelSuffixes = new Set([
    "gov.vn", "com.vn", "co.uk", "org.uk", "ac.uk", "gov.uk", "com.au",
    "net.au", "org.au", "co.nz", "org.nz", "co.jp", "co.kr", "com.br",
    "com.cn", "com.sg", "com.tw", "co.in", "co.za",
  ]);
  const suffix = labels.slice(-2).join(".");
  const rootDomain = (isIpv4 || isIpv6)
    ? hostname
    : labels.length > 2 && multiLabelSuffixes.has(suffix)
      ? labels.slice(-3).join(".")
      : suffix;
  const directLabel = result.direct_database_verdict?.label;
  const governmentDomain = !isIpv4 && !isIpv6 && (hostname === "gov.vn" || hostname.endsWith(".gov.vn"));
  document.querySelector("#identity-domain").textContent = rootDomain || hostname;
  document.querySelector("#identity-https").textContent = translation(
    url.protocol === "https:" ? "identityHttpsActive" : "identityHttpOnly",
    language,
  );
  document.querySelector("#identity-database").textContent = translation(
    directLabel === "Benign"
      ? "identityWhitelist"
      : directLabel === "Phishing"
        ? "identityBlacklist"
        : "identityNotRecorded",
    language,
  );
  document.querySelector("#identity-government").textContent = translation(
    governmentDomain ? "identityOfficialGovernment" : "identityNotGovernment",
    language,
  );
}

function renderDirectVerdict(result, language) {
  const panel = document.querySelector("#database-verdict");
  panel.hidden = true;
  return;
  const record = result.direct_database_verdict?.record;
  const directLabel = result.direct_database_verdict?.label;
  panel.hidden = !directLabel;
  if (!directLabel) return;
  const phishing = directLabel === "Phishing";
  document.querySelector("#database-verdict-title").textContent = translation(
    phishing ? "directPhishingTitle" : "directBenignTitle",
    language,
  );
  document.querySelector("#database-verdict-note").textContent = `${translation("directDatabaseModelNote", language)}${record ? "" : ` ${translation("directMetadataUnavailable", language)}`}`;
  const categoryKey = record?.category_id ? `categories.${record.category_id}` : "";
  const localizedCategory = categoryKey ? translation(categoryKey, language) : "";
  const displayCategory = localizedCategory && localizedCategory !== categoryKey
    ? localizedCategory
    : (record?.category || translation("notRecorded", language));
  const tierKeys = { Gold: "tierGold", Silver: "tierSilver", Bronze: "tierBronze" };
  const displayTier = record?.tier
    ? (tierKeys[record.tier] ? translation(tierKeys[record.tier], language) : record.tier)
    : translation("notRecorded", language);
  const labels = [
    [translation("databaseMetaDetected", language), record?.detected_at || translation("notRecorded", language)],
    [translation("databaseMetaTier", language), displayTier],
    [translation("databaseMetaCategory", language), displayCategory],
    [translation("databaseMetaBrand", language), translateUrlIdentity(record?.brand, language) || translation("notRecorded", language)],
    [translation("databaseMetaProvider", language), translateUrlIdentity(record?.provider, language) || translation("notRecorded", language)],
  ];
  const details = document.querySelector("#database-meta");
  details.replaceChildren();
  labels.forEach(([name, value]) => {
    const group = document.createElement("div");
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = name;
    description.textContent = value;
    group.append(term, description);
    details.append(group);
  });
}

function renderUrlIntelligence(result, language = currentLanguage) {
  const panel = document.querySelector("#url-intelligence");
  panel.hidden = true;
  return;
  const category = result.url_category
    || (typeof classifyUrl === "function" && result.url ? classifyUrl(result.url) : null);
  panel.hidden = !category;
  if (!category) return;
  const categoryName = translation(`categories.${category.category_id}`, language);
  const translatedCategory = categoryName === `categories.${category.category_id}`
    ? category.category
    : categoryName;
  document.querySelector("#category-pill").textContent = `${translation("urlCategoryLabel", language)}: ${translatedCategory}`;
  document.querySelector("#provider-pill").textContent = `${translation("urlProviderLabel", language)}: ${translateUrlIdentity(category.provider, language)}`;
  document.querySelector("#brand-pill").textContent = `${translation("urlBrandLabel", language)}: ${translateUrlIdentity(category.brand, language)}`;
}

function renderEasterEgg(result, language) {
  const panel = document.querySelector("#easter-egg-card");
  panel.hidden = !result.easter_egg;
  if (!result.easter_egg) return;
  document.querySelector("#easter-egg-message").textContent = translation("easterEggHeadline", language);
  document.querySelector("#easter-egg-detail").textContent = translation("easterEggDetail", language);
}

function renderCounterexamples(result, language) {
  const panel = document.querySelector("#counterexample-card");
  panel.hidden = true;
  return;
  const safe = result.prediction === "legitimate";
  const examples = safe ? getPhishingExamples(result.url, 5) : [];
  panel.hidden = examples.length === 0;
  if (!examples.length) return;
  const list = document.querySelector("#counterexample-list");
  list.replaceChildren();
  examples.forEach((example) => {
    const badge = document.createElement("code");
    badge.className = "counterexample-url";
    badge.textContent = `${example.url} · ${Math.round(example.similarity * 100)}%`;
    badge.title = `${example.category} · ${example.brand} · ${Math.round(example.similarity * 100)}% similar hostname`;
    list.append(badge);
  });
  panel.querySelector("p").textContent = translation("counterexampleNote", language);
}

async function loadDatabaseRecords() {
  if (!databaseRecordsPromise) {
    databaseRecordsPromise = fetch(new URL("static/database-records.json", document.baseURI))
      .then((response) => {
        if (!response.ok) throw new Error("Database records are unavailable.");
        return response.json();
      })
      .then((payload) => {
        databaseRecords = (Array.isArray(payload.records) ? payload.records : []).map((row) => {
          const [url, label, detectedAt, tier, categoryId, provider, brand, urlLength, subdomains, ipHost, suspiciousTld, entropy] = row;
          const parts = new URL(url);
          let hostname = parts.hostname.toLowerCase().replace(/\.+$/u, "");
          if (hostname.startsWith("www.")) hostname = hostname.slice(4);
          const path = parts.pathname.replace(/\/+$/u, "");
          const urlKey = `${hostname}${path}?${parts.search.slice(1)}`.replace(/\?$/u, "");
          const effectiveCategory = categoryId === "url_shortener" && typeof classifyUrl === "function"
            ? classifyUrl(url)
            : null;
          const resolvedCategoryId = effectiveCategory ? effectiveCategory.category_id : categoryId;
          return {
            url,
            url_key: urlKey,
            label: label === 1 ? "Phishing" : "Benign",
            detected_at: detectedAt,
            tier: tier ? tier[0].toUpperCase() + tier.slice(1) : "",
            category_id: resolvedCategoryId,
            category: effectiveCategory
              ? effectiveCategory.category
              : (payload.categories?.[resolvedCategoryId] || resolvedCategoryId),
            provider,
            brand,
            key_features: {
              url_length: urlLength,
              subdomains,
              ip_host: Boolean(ipHost),
              suspicious_tld: Boolean(suspiciousTld),
              entropy,
            },
          };
        });
        setDatabaseRecords(databaseRecords);
        return databaseRecords;
      })
      .catch((error) => {
        databaseRecordsPromise = null;
        throw error;
      });
  }
  return databaseRecordsPromise;
}

function populateDatabaseCategories(language = currentLanguage) {
  const select = document.querySelector("#database-category-filter");
  const currentValue = select.value;
  const categories = [...new Map(databaseRecords.map((record) => [record.category_id, record.category])).entries()]
    .sort((left, right) => {
      const leftLabel = translation(`categories.${left[0]}`, language);
      const rightLabel = translation(`categories.${right[0]}`, language);
      return leftLabel.localeCompare(rightLabel, language);
    });
  select.replaceChildren(new Option(translation("databaseCategoryAll", language), "all"));
  categories.forEach(([id, name]) => {
    const translatedName = translation(`categories.${id}`, language);
    select.add(new Option(translatedName === `categories.${id}` ? name : translatedName, id));
  });
  if (categories.some(([id]) => id === currentValue)) select.value = currentValue;
}

function renderDatabaseExplorer(language = currentLanguage) {
  const counts = databaseRecords.reduce((summary, record) => {
    summary[record.label] = (summary[record.label] || 0) + 1;
    return summary;
  }, {});
  const categories = new Set(databaseRecords.map((record) => record.category_id));
  const brands = new Set(databaseRecords.map((record) => record.brand).filter((brand) => brand !== "No known brand signature"));
  document.querySelector("#database-stats").replaceChildren(...[
    [translation("databaseStatTotal", language), databaseRecords.length],
    [translation("databaseStatPhishing", language), counts.Phishing || 0],
    [translation("databaseStatBenign", language), counts.Benign || 0],
    [translation("databaseStatCategories", language), categories.size],
    [translation("databaseStatBrands", language), brands.size],
  ].map(([label, value]) => {
    const item = document.createElement("div");
    const amount = document.createElement("strong");
    const caption = document.createElement("span");
    amount.textContent = Number(value).toLocaleString(language);
    caption.textContent = label;
    item.append(amount, caption);
    return item;
  }));
  populateDatabaseCategories(language);

  const query = document.querySelector("#database-search").value.trim().toLowerCase();
  const labelFilter = document.querySelector("#database-label-filter").value;
  const categoryFilter = document.querySelector("#database-category-filter").value;
  const tierFilter = document.querySelector("#database-tier-filter").value;
  const filtered = databaseRecords.filter((record) => (
    (!query || record.url.toLowerCase().includes(query))
    && (labelFilter === "all" || record.label === labelFilter)
    && (categoryFilter === "all" || record.category_id === categoryFilter)
    && (tierFilter === "all" || record.tier.toLowerCase() === tierFilter.toLowerCase())
  ));
  const pages = Math.max(1, Math.ceil(filtered.length / databasePageSize));
  databasePage = Math.min(databasePage, pages - 1);
  const pageRows = filtered.slice(databasePage * databasePageSize, (databasePage + 1) * databasePageSize);
  const tableBody = document.querySelector("#database-rows");
  tableBody.replaceChildren();
  if (!pageRows.length) {
    const empty = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 7;
    cell.textContent = translation("databaseNoMatch", language);
    empty.append(cell);
    tableBody.append(empty);
  }
  pageRows.forEach((record) => {
    const row = document.createElement("tr");
    const categoryKey = `categories.${record.category_id}`;
    const localizedCategory = translation(categoryKey, language);
    const tierKeys = { Gold: "tierGold", Silver: "tierSilver", Bronze: "tierBronze" };
    const values = [
      ["url", record.url],
      ["label", translation(record.label === "Phishing" ? "databaseFilterPhishing" : "databaseFilterBenign", language)],
      ["date", record.detected_at || "—"],
      ["tier", tierKeys[record.tier] ? translation(tierKeys[record.tier], language) : record.tier || "—"],
      ["category", `${localizedCategory === categoryKey ? record.category : localizedCategory} · ${translateUrlIdentity(record.brand, language)}`],
      ["features", translation("databaseFeaturesSummary", language)
        .replace("{length}", String(record.key_features.url_length))
        .replace("{subdomains}", String(record.key_features.subdomains))
        .replace("{host}", record.key_features.ip_host
          ? translation("databaseHostIp", language)
          : translation("databaseHostDomain", language))],
    ];
    values.forEach(([kind, value]) => {
      const cell = document.createElement("td");
      if (kind === "url") {
        const code = document.createElement("code");
        code.textContent = value;
        cell.append(code);
      } else cell.textContent = value;
      if (kind === "label") cell.className = record.label === "Phishing" ? "database-label phishing" : "database-label benign";
      row.append(cell);
    });
    const actionCell = document.createElement("td");
    const analyzeButton = document.createElement("button");
    analyzeButton.type = "button";
    analyzeButton.className = "database-analyze";
    analyzeButton.textContent = translation("analyze", language);
    analyzeButton.addEventListener("click", () => {
      input.value = record.url;
      document.querySelector("#database-explorer").hidden = true;
      form.requestSubmit();
      input.focus({ preventScroll: true });
    });
    actionCell.append(analyzeButton);
    row.append(actionCell);
    tableBody.append(row);
  });
  document.querySelector("#database-page-status").textContent = translation("databasePageStatus", language)
    .replace("{count}", filtered.length.toLocaleString(language))
    .replace("{page}", String(databasePage + 1))
    .replace("{pages}", String(pages));
  document.querySelector("#database-previous").disabled = databasePage === 0;
  document.querySelector("#database-next").disabled = databasePage >= pages - 1;
}

async function showDatabaseExplorer() {
  const explorer = document.querySelector("#database-explorer");
  explorer.hidden = false;
  try {
    await loadDatabaseRecords();
    renderDatabaseExplorer();
    explorer.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch {
    document.querySelector("#database-rows").textContent = translation("databaseLoadFailed");
  }
}

function renderLiveInspection(inspection, language = currentLanguage) {
  const panel = document.querySelector("#live-results");
  const screenshotToggle = document.querySelector("#screenshot-toggle");
  screenshotToggle.disabled = inspection?.domainExists === false;
  document.querySelector("#screenshot-card").hidden = !inspection || inspection.domainExists === false;
  panel.hidden = !inspection;
  const note = document.querySelector("#live-inspection-note");
  note.hidden = Boolean(inspection);
  if (!inspection) {
    document.querySelector("#dns-summary").replaceChildren();
    document.querySelector("#redirect-chain").replaceChildren();
    document.querySelector("#metadata-summary").replaceChildren();
    const screenshot = document.querySelector("#site-screenshot");
    const screenshotNote = document.querySelector(".screenshot-skeleton");
    screenshot.hidden = true;
    screenshot.removeAttribute("src");
    screenshot.removeAttribute("src");
    screenshotNote.textContent = translation("screenshotOptIn", language);
    screenshotNote.hidden = false;
    document.querySelector("#screenshot-frame").hidden = !document.querySelector("#screenshot-toggle").checked;
    return;
  }
  const screenshot = document.querySelector("#site-screenshot");
  const screenshotNote = document.querySelector(".screenshot-skeleton");
  screenshot.hidden = true;
  screenshotNote.textContent = translation(inspection.screenshotUrl ? "screenshotLoading" : "screenshotUnavailable", language);
  const dns = document.querySelector("#dns-summary");
  dns.replaceChildren();
  Object.entries(inspection.dns?.records || {}).forEach(([type, answers]) => {
    const item = document.createElement("li");
    item.textContent = `${type}: ${answers.length ? answers.join(", ") : translation("statusNoRecord", language)}`;
    dns.append(item);
  });
  const dnsState = document.createElement("li");
  dnsState.className = `criterion ${inspection.domainExists ? "checked" : inspection.domainExists === false ? "warning" : "unchecked"}`;
  dnsState.textContent = inspection.domainExists === null
    ? translation("statusUnavailable", language)
    : translation(inspection.domainExists ? "statusDomainLive" : "statusDomainMissing", language);
  dns.append(dnsState);

  const chain = document.querySelector("#redirect-chain");
  chain.replaceChildren(...(inspection.redirectChain || []).map((url) => {
    const item = document.createElement("li");
    item.textContent = url;
    return item;
  }));
  const metadata = document.querySelector("#metadata-summary");
  metadata.replaceChildren();
  const entries = Object.entries(inspection.metadata || {}).filter(([, value]) => value);
  if (!entries.length) {
    const empty = document.createElement("dd");
    empty.textContent = translation("metadataUnavailable", language);
    metadata.append(empty);
  }
  entries.forEach(([name, value]) => {
    const label = document.createElement("dt");
    const text = document.createElement("dd");
    label.textContent = translation(`metadata.${name}`, language);
    text.textContent = value;
    metadata.append(label, text);
  });
  if (inspection.domainExists !== false && inspection.screenshotUrl) {
    const image = screenshot;
    const skeleton = screenshotNote;
    const previewEnabled = document.querySelector("#screenshot-toggle").checked;
    const frame = document.querySelector("#screenshot-frame");
    frame.hidden = !previewEnabled;
    image.hidden = true;
    skeleton.hidden = !previewEnabled;
    image.onload = () => {
      image.hidden = !document.querySelector("#screenshot-toggle").checked;
      skeleton.hidden = true;
    };
    image.onerror = () => {
      skeleton.textContent = translation("screenshotUnavailable", language);
      image.hidden = true;
      skeleton.hidden = !document.querySelector("#screenshot-toggle").checked;
      if (latestResult?.available_signals) latestResult.available_signals.screenshot_preview = "Not available";
      const screenshotLabel = translation("criteria.screenshot_preview", language);
      const criterion = [...document.querySelectorAll("#signal-summary .criterion")]
        .find((item) => item.firstElementChild?.textContent === screenshotLabel);
      if (criterion) {
        criterion.className = "criterion unchecked";
        criterion.lastElementChild.textContent = translation("statusUnavailable", language);
      }
    };
    image.src = inspection.screenshotUrl;
  }
}

async function resolveDns(domain) {
  async function lookup(type) {
    const endpoints = [
      `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${type}`,
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`,
    ];
    for (const endpoint of endpoints) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      try {
        const response = await fetch(endpoint, {
          headers: { accept: "application/dns-json" },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("DNS lookup unavailable");
        const result = await response.json();
        if (![0, 3].includes(result.Status)) throw new Error("DNS resolver returned an error");
        return { status: result.Status, answers: result.Answer || [] };
      } catch {
        // Try the next resolver; incomplete DNS results remain unknown.
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  }
  const types = ["A", "AAAA", "CNAME"];
  const replies = await Promise.all(types.map(lookup));
  const result = window.SafewebWebInspection.summarizeDnsReplies(types.map((type, index) => [type, replies[index]]));
  return { ...result, offline: result.domainExists === null };
}

function unreachableResult(url, dns, chain = [url]) {
  const authenticity = analyzeCompanyAuthenticity(url);
  return {
    url,
    status: "unreachable",
    risk_score: null,
    risk_level: null,
    risk_theme: "unreachable",
    recommendations: [],
    live_inspection: {
      domainExists: false,
      dns,
      redirectChain: chain,
      metadata: {},
      screenshotUrl: null,
      offline: false,
    },
    brand_impersonation: authenticity.status === "impersonation_detected" ? authenticity.brand : null,
    company_authenticity: authenticity,
  };
}

async function inspectMetadata(url) {
  const endpoint = `https://api.microlink.io/?url=${encodeURIComponent(url)}&screenshot=true&meta=true`;
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error("Metadata lookup unavailable");
  const payload = await response.json();
  const data = payload.data || {};
  return {
    metadata: {
      title: data.title,
      description: data.description,
      author: data.author,
      generator: data.generator,
    },
    finalUrl: data.url,
    screenshotUrl: data.screenshot?.url || null,
  };
}

async function inspectLive(url) {
  const firstDestination = window.SafewebWebInspection.unwrapRedirectParameters(url);
  const chain = [url];
  if (firstDestination !== url) chain.push(firstDestination);
  let inspectedUrl = firstDestination;
  let metadata = {};
  let screenshotUrl = null;
  let dns = await resolveDns(new URL(inspectedUrl).hostname);
  if (dns.domainExists === false) return unreachableResult(inspectedUrl, dns, chain);
  try {
    const result = await inspectMetadata(inspectedUrl);
    metadata = result.metadata;
    if (result.finalUrl && /^https?:\/\//iu.test(result.finalUrl) && result.finalUrl !== inspectedUrl) {
      inspectedUrl = result.finalUrl;
      if (!chain.includes(inspectedUrl)) chain.push(inspectedUrl);
      dns = await resolveDns(new URL(inspectedUrl).hostname);
      if (dns.domainExists === false) return unreachableResult(inspectedUrl, dns, chain);
    }
    screenshotUrl = result.screenshotUrl;
  } catch {
    screenshotUrl = `https://s.wordpress.com/mshots/v1/${encodeURIComponent(inspectedUrl)}?w=1000`;
  }
  const destinationAssessment = assessUrl(inspectedUrl);
  const domainExists = dns.status === "resolved" ? true : dns.status === "missing" ? false : null;
  const availableSignals = { ...latestResult.available_signals };
  availableSignals.dns_resolution = domainExists === null ? "Not available" : domainExists ? "Domain resolves" : "Domain not found";
  availableSignals.redirect_chain = chain.length > 1 ? "Inspected" : "Checked";
  availableSignals.page_metadata = Object.values(metadata).some(Boolean) ? "Inspected" : "Not available";
  availableSignals.screenshot_preview = screenshotUrl ? "Inspected" : "Not available";
  const rank = { LOW: 0, CAUTION: 1, HIGH: 2, "VERY HIGH": 3 };
  const finalAssessment = { ...latestResult };
  if (rank[destinationAssessment.risk_level] > rank[finalAssessment.risk_level]) {
    Object.assign(finalAssessment, destinationAssessment);
  }
  finalAssessment.available_signals = availableSignals;
  finalAssessment.live_inspection = {
    url: inspectedUrl,
    redirectChain: chain,
    dns,
    domainExists,
    metadata,
    screenshotUrl,
    destinationAssessment,
    offline: Boolean(dns.offline),
    offlineNote: dns.note || null,
  };
  return finalAssessment;
}

async function showScanStep(step, state) {
  const item = document.querySelector(`#scan-progress [data-step="${step}"]`);
  item.classList.remove("active", "complete", "skipped");
  item.classList.add(state);
  await new Promise((resolve) => setTimeout(resolve, 220));
}

function setTheme(theme) {
  const normalizedTheme = ({ "cyber-dark": "dark", contrast: "high-contrast" })[theme] || theme;
  theme = ["dark", "light", "high-contrast"].includes(normalizedTheme) ? normalizedTheme : "dark";
  if (document.documentElement.dataset) document.documentElement.dataset.theme = theme;
  document.body.dataset.theme = theme;
  try { localStorage.setItem("safeweb.theme", theme); } catch {}
  const nextThemeKey = { dark: "themeContrast", "high-contrast": "themeLight", light: "themeDark" }[theme];
  const themeButton = document.querySelector("#theme-switcher");
  themeButton.textContent = translation(nextThemeKey);
  themeButton.setAttribute("aria-label", `${translation("themeControl")}: ${translation(nextThemeKey)}`);
}

function cycleTheme() {
  const nextTheme = { dark: "high-contrast", "high-contrast": "light", light: "dark" };
  setTheme(nextTheme[document.body.dataset.theme || "dark"] || "dark");
}

function resetResult() {
  latestResult = null;
  latestEnteredUrl = null;
  latestNormalizedUrl = null;
  const analysisGrid = document.querySelector(".analysis-grid");
  analysisGrid.hidden = true;
  analysisGrid.dataset.hasLive = "false";
  document.body.classList.remove("has-result");
  input.value = "";
  document.body.removeAttribute("data-verdict-state");
  document.body.removeAttribute("data-risk-state");
  document.querySelector("#reset-result").hidden = true;
  document.querySelector("#result-title").textContent = translation("awaitingUrl");
  document.querySelector("#risk-badge").textContent = translation("noResult");
  document.querySelector("#risk-badge").className = "risk-badge risk-idle";
  document.querySelector("#risk-level-label").textContent = translation("riskLevelUnknown");
  document.querySelector("#risk-verdict").textContent = translation("awaitingUrl");
  document.querySelector("#verdict-icon").textContent = "?";
  const meter = document.querySelector("#signal-meter");
  meter.replaceChildren();
  meter.setAttribute("aria-label", translation("riskLevelUnknown"));
  document.querySelector("#verification-sources").replaceChildren();
  document.querySelector("#reason-list").replaceChildren();
  const emptyReason = document.createElement("li");
  emptyReason.className = "empty-signal";
  emptyReason.textContent = translation("emptySignals");
  document.querySelector("#reason-list").append(emptyReason);
  document.querySelector("#signal-summary").replaceChildren();
  document.querySelector("#recommendation-list").replaceChildren();
  const emptyObserved = document.createElement("li");
  emptyObserved.className = "empty-signal";
  emptyObserved.textContent = translation("emptySignals");
  document.querySelector("#signal-list").replaceChildren(emptyObserved);
  document.querySelector("#feature-list").replaceChildren();
  document.querySelector("#model-consensus").replaceChildren();
  document.querySelector("#ensemble-summary").textContent = translation("awaitingAnalysis");
  document.querySelector("#signal-count").textContent = "0";
  document.querySelector("#database-verdict").hidden = true;
  document.querySelector("#company-authenticity-card").hidden = true;
  document.querySelector("#url-intelligence").hidden = true;
  document.querySelector("#easter-egg-card").hidden = true;
  document.querySelector("#counterexample-card").hidden = true;
  renderLiveInspection(null);
  document.querySelector("#live-results").hidden = true;
  document.querySelector("#normalized-note").hidden = true;
  setMessage(null);
}

[...document.querySelectorAll(".example-chip")].forEach((chip) => {
  chip.addEventListener("click", () => {
    const exampleUrl = chip.dataset.exampleUrl;
    if (!exampleUrl) return;
    input.value = exampleUrl;
    form.requestSubmit();
  });
});

languageSwitcher.addEventListener("click", () => openLanguageDialog(languageSwitcher));
document.querySelector("#theme-switcher").addEventListener("click", cycleTheme);
document.querySelector("#reset-result").addEventListener("click", resetResult);
document.querySelector("#database-toggle").addEventListener("click", showDatabaseExplorer);
document.querySelector("#database-close").addEventListener("click", () => {
  document.querySelector("#database-explorer").hidden = true;
});
document.querySelector("#database-search").addEventListener("input", () => {
  databasePage = 0;
  if (databaseRecords.length) renderDatabaseExplorer();
});
["#database-label-filter", "#database-category-filter", "#database-tier-filter"].forEach((selector) => {
  document.querySelector(selector).addEventListener("change", () => {
    databasePage = 0;
    if (databaseRecords.length) renderDatabaseExplorer();
  });
});
document.querySelector("#database-previous").addEventListener("click", () => {
  databasePage = Math.max(0, databasePage - 1);
  renderDatabaseExplorer();
});
document.querySelector("#database-next").addEventListener("click", () => {
  databasePage += 1;
  renderDatabaseExplorer();
});
document.querySelector("#screenshot-toggle").addEventListener("change", (event) => {
  const visible = event.target.checked;
  const image = document.querySelector("#site-screenshot");
  const skeleton = document.querySelector(".screenshot-skeleton");
  document.querySelector("#screenshot-frame").hidden = !visible;
  image.hidden = !visible || !image.complete || image.naturalWidth === 0;
  skeleton.hidden = !visible || image.complete && image.naturalWidth > 0;
});
languageOptions.forEach((option) => {
  option.addEventListener("click", () => selectLanguage(option.dataset.language));
});

dialog.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    if (hasConfirmedLanguage) dialog.close("escape");
    return;
  }

  if (event.key === "Tab") {
    const focusable = [...dialog.querySelectorAll("button:not([hidden]):not([disabled])")];
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  if (["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(event.key)) {
    const activeIndex = languageOptions.indexOf(document.activeElement);
    if (activeIndex < 0) return;
    event.preventDefault();
    const direction = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (activeIndex + direction + languageOptions.length) % languageOptions.length;
    const nextOption = languageOptions[nextIndex];
    selectLanguage(nextOption.dataset.language);
    nextOption.focus();
  }
});

dialog.addEventListener("cancel", (event) => {
  if (!hasConfirmedLanguage) event.preventDefault();
});

dialog.addEventListener("close", () => {
  document.body.classList.remove("language-open");
  document.documentElement.classList.remove("language-pending");
  selectedLanguage = currentLanguage;
  applyLanguage(currentLanguage);
  const focusTarget = returnFocusElement?.isConnected ? returnFocusElement : input;
  returnFocusElement = null;
  focusTarget.focus({ preventScroll: true });
  scheduleBrowserModelLoad();
});

confirmLanguage.addEventListener("click", () => {
  currentLanguage = selectedLanguage;
  hasConfirmedLanguage = true;
  savePreference(currentLanguage);
  dialog.close("confirm");
  scheduleBrowserModelLoad();
});

cancelLanguage.addEventListener("click", () => dialog.close("cancel"));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(null);
  if (!input.value.trim()) {
    setMessage("errorUrlRequired");
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }

  let url;
  const enteredValue = input.value.trim();
  try {
    url = validateUrl(enteredValue);
  } catch {
    setMessage("errorInvalidUrl");
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }

  input.removeAttribute("aria-invalid");
  const normalizedNote = document.querySelector("#normalized-note");
  latestEnteredUrl = enteredValue;
  latestNormalizedUrl = url;
  normalizedNote.hidden = url === enteredValue;
  normalizedNote.textContent = url === enteredValue
    ? ""
    : `${translation("normalizedUrl")} ${url}`;
  const progress = document.querySelector("#scan-progress");
  const progressItems = [...progress.querySelectorAll("li")];
  progress.hidden = false;
  progressItems.forEach((item) => item.classList.remove("active", "complete", "skipped"));
  const submitButton = form.querySelector(".analyze-button");
  submitButton.disabled = true;
  submitButton.querySelector(".button-label").textContent = translation("analyzing");
  try {
    await showScanStep("database", "active");
    if (document.querySelector("#live-inspection-toggle").checked) {
      const reachability = await resolveDns(new URL(url).hostname);
      await showScanStep("database", "complete");
      if (reachability.domainExists === false) {
        latestResult = unreachableResult(url, reachability);
        await showScanStep("live", "skipped");
        await showScanStep("model", "skipped");
        renderResult(latestResult);
        return;
      }
    } else {
      await showScanStep("database", "skipped");
    }
    await loadBrowserModel();
    if (typeof assessUrl !== "function") {
      throw new Error("The browser model is unavailable.");
    }
    await loadDatabaseRecords();
    latestResult = assessUrl(url);
    await showScanStep("database", "complete");
    renderResult(latestResult);
    if (document.querySelector("#live-inspection-toggle").checked) {
      await showScanStep("live", "active");
      latestResult = await inspectLive(url);
      await showScanStep("live", "complete");
    } else {
      await showScanStep("live", "skipped");
    }
    await showScanStep("model", "active");
    renderResult(latestResult);
    await showScanStep("model", "complete");
  } catch (error) {
    setMessage(
      error?.message === "The browser model is unavailable." || modelLoadFailed
        ? "errorModelUnavailable"
        : "errorPredictionUnavailable",
    );
  } finally {
    submitButton.disabled = false;
    submitButton.querySelector(".button-label").textContent = translation("analyzeBtn");
    progress.hidden = true;
  }
});

input.addEventListener("input", () => {
  input.removeAttribute("aria-invalid");
  latestEnteredUrl = null;
  latestNormalizedUrl = null;
  document.querySelector("#normalized-note").hidden = true;
  if (currentMessageKey === "errorInvalidUrl" || currentMessageKey === "errorUrlRequired") setMessage(null);
});

const preference = readPreference();
currentLanguage = preference.language;
selectedLanguage = currentLanguage;
hasConfirmedLanguage = preference.exists;
dialog.removeAttribute("open");

if (preference.exists) {
  applyLanguage(currentLanguage);
  if (!preference.valid) savePreference(currentLanguage);
  document.documentElement.classList.remove("language-pending");
  scheduleBrowserModelLoad();
} else {
  applyLanguage("vi");
  openLanguageDialog();
  document.documentElement.classList.remove("language-pending");
}

  let savedTheme = "dark";
  try {
    const storedTheme = localStorage.getItem("safeweb.theme");
    if (["dark", "light", "high-contrast", "cyber-dark", "contrast"].includes(storedTheme)) savedTheme = storedTheme;
  } catch {}
  setTheme(savedTheme);