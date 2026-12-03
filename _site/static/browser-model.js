(function (root) {
  "use strict";

  let model = root.safewebModel;
  let phishvnRecords = [];
  let recordsByUrl = new Map();
  let recordsByHost = new Map();
  const keywords = ["login", "signin", "verify", "account", "password", "bank", "payment", "confirm"];
  let rules = new Set(model?.publicSuffixRules || []);
  const lettersOrNumbers = /^[\p{L}\p{N}]$/u;
  const letters = /^\p{L}$/u;
  const whitespace = /[\s\u0085]/u;
  const defaultThresholds = { low: 0.25, medium: 0.5, high: 0.75 };
  const phishvnFeatureNames = [
    "phishvn_url_len", "phishvn_dom_len", "phishvn_is_ip", "phishvn_tld_len",
    "phishvn_subdom_cnt", "phishvn_letter_cnt", "phishvn_digit_cnt", "phishvn_special_cnt",
    "phishvn_eq_cnt", "phishvn_qm_cnt", "phishvn_amp_cnt", "phishvn_dot_cnt",
    "phishvn_dash_cnt", "phishvn_under_cnt", "phishvn_letter_ratio", "phishvn_digit_ratio",
    "phishvn_spec_ratio", "phishvn_slash_cnt", "phishvn_entropy", "phishvn_path_len",
    "phishvn_query_len", "phishvn_suspicious_tld",
  ];
  const providers = [
    ["github.io", "GitHub Pages"], ["appspot.com", "Google App Engine"],
    ["weebly.com", "Weebly"], ["blogspot.com", "Blogger / Blogspot"],
    ["wordpress.com", "WordPress.com"], ["wixsite.com", "Wix"],
    ["netlify.app", "Netlify"], ["vercel.app", "Vercel"],
    ["pages.dev", "Cloudflare Pages"], ["workers.dev", "Cloudflare Workers"],
    ["web.app", "Firebase Hosting"],
  ];
  const brandRules = [
    ["vietcombank", "Vietcombank", ["vietcombank.com.vn", "vietcombank.vn"]],
    ["vietinbank", "VietinBank", ["vietinbank.vn", "vietinbank.com.vn"]],
    ["bidv", "BIDV", ["bidv.com.vn", "bidv.vn"]],
    ["vpbank", "VPBank", ["vpbank.com.vn", "vpbank.vn"]],
    ["sacombank", "Sacombank", ["sacombank.com.vn", "sacombank.vn"]],
    ["techcombank", "Techcombank", ["techcombank.com.vn", "techcombank.vn"]],
    ["agribank", "Agribank", ["agribank.com.vn", "agribank.vn"]],
    ["mbbank", "MB Bank", ["mbbank.com.vn", "mbbank.vn"]],
    ["tpbank", "TPBank", ["tpb.vn", "tpbank.com.vn"]],
    ["acb", "ACB", ["acb.com.vn", "acb.vn", "acb.com"]],
    ["hdbank", "HDBank", ["hdbank.com.vn"]],
    ["vib", "VIB", ["vib.com.vn"]],
    ["msb", "MSB", ["msb.com.vn"]],
    ["shb", "SHB", ["shb.com.vn"]],
    ["ocb", "OCB", ["ocb.com.vn"]],
    ["vnpay", "VNPAY", ["vnpay.vn"]],
    ["zalopay", "ZaloPay", ["zalopay.vn"]],
    ["viettel", "Viettel", ["viettel.com.vn", "viettel.vn", "viettelpost.com.vn"]],
    ["vnpt", "VNPT", ["vnpt.com.vn", "vnpt.vn"]],
    ["fpt", "FPT", ["fpt.com", "fpt.vn", "fpt.com.vn", "fptshop.com.vn"]],
    ["giaohangnhanh", "GiaoHangNhanh", ["ghn.vn", "giaohangnhanh.vn"]],
    ["vietnamairlines", "Vietnam Airlines", ["vietnamairlines.com"]],
    ["vietjetair", "Vietjet Air", ["vietjetair.com", "vietjetair.com.vn"]],
    ["vietjet", "Vietjet Air", ["vietjetair.com", "vietjetair.com.vn"]],
    ["paypal", "PayPal", ["paypal.com", "paypalobjects.com"]],
    ["microsoft", "Microsoft", ["microsoft.com", "microsoftonline.com"]],
    ["facebook", "Facebook", ["facebook.com", "fb.com"]],
    ["google", "Google", ["google.com", "google.vn"]],
    ["instagram", "Instagram", ["instagram.com"]],
    ["whatsapp", "WhatsApp", ["whatsapp.com"]],
    ["shopee", "Shopee", ["shopee.vn", "shopee.com"]],
    ["lazada", "Lazada", ["lazada.vn", "lazada.com"]],
    ["sendo", "Sendo", ["sendo.vn"]],
    ["tiki", "Tiki", ["tiki.vn"]],
    ["amazon", "Amazon", ["amazon.com"]],
    ["steam", "Steam", ["steampowered.com", "steamcommunity.com"]],
    ["roblox", "Roblox", ["roblox.com"]],
    ["apple", "Apple", ["apple.com", "icloud.com"]],
    ["github", "GitHub", ["github.com", "github.io"]],
    ["linkedin", "LinkedIn", ["linkedin.com"]],
    ["netflix", "Netflix", ["netflix.com"]],
    ["binance", "Binance", ["binance.com"]],
    ["telegram", "Telegram", ["telegram.org", "t.me"]],
    ["dhl", "DHL", ["dhl.com", "dhl.com.vn"]],
    ["fedex", "FedEx", ["fedex.com"]],
    ["adobe", "Adobe", ["adobe.com"]],
    ["stripe", "Stripe", ["stripe.com"]],
    ["garena", "Garena", ["garena.com", "garena.vn"]],
    ["momo", "MoMo", ["momo.vn"]],
    ["zalo", "Zalo", ["zalo.me", "zalo.vn"]],
    ["tiktok", "TikTok", ["tiktok.com"]],
  ];
  const shortenerDomains = [
    "bit.ly", "t.co", "tinyurl.com", "cutt.ly", "is.gd",
    "rebrand.ly", "ow.ly", "shorturl.at", "rb.gy", "lnkd.in",
  ];
  const suspiciousTlds = new Set([
    "xyz", "top", "icu", "vip", "click", "buzz", "work", "loan",
    "cfd", "sbs", "rest", "tk", "ml", "ga", "cf", "gq",
  ]);
  const assetTheftKeywords = new Set([
    "login", "signin", "verify", "verification", "otp", "bank", "banking",
    "payment", "wallet", "account", "password", "confirm", "billing",
    "card", "nhanthuong", "vayvon", "trungthuong", "xacminh", "baomat",
    "tuyendung", "auth", "secure", "security", "portal",
  ]);
  const sharedHostingExceptions = new Set([
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "rb.gy", "cutt.ly",
    "is.gd", "rebrand.ly", "shorturl.at", "s.id",
    "sites.google.com", "github.io", "vercel.app", "netlify.app",
    "pages.dev", "firebaseapp.com", "web.app", "herokuapp.com",
    "onrender.com", "glitch.me", "blogspot.com", "wordpress.com",
    "weebly.com", "wixsite.com", "ngrok.io", "ngrok-free.app",
    "trycloudflare.com", "forms.gle", "docs.google.com",
    "forms.office.com", "typeform.com", "jotform.com", "tally.so",
  ]);
  const trustedRoots = new Set([
    "youtube.com", "google.com", "github.com", "microsoft.com",
    "apple.com", "facebook.com", "paypal.com", "amazon.com",
    "tiktok.com", "instagram.com", "linkedin.com", "netflix.com",
    "vietcombank.com.vn", "vietinbank.vn", "bidv.com.vn", "vpbank.com.vn",
    "sacombank.com.vn", "techcombank.com.vn", "agribank.com.vn",
    "mbbank.com.vn", "tpb.vn", "acb.com.vn", "vnpay.vn",
    "zalopay.vn", "momo.vn", "shopee.vn", "lazada.vn", "tiki.vn",
    "vnexpress.net", "thanhnien.vn", "tuoitre.vn", "dantri.com.vn",
  ]);
  const comboLures = new Set([
    "login", "signin", "verify", "verification", "support", "security",
    "secure", "account", "portal", "career", "careers", "hr", "recruit",
    "jobs", "auth", "update", "billing", "pay", "payment", "bank",
    "banking", "vn", "official", "help", "center", "check", "online",
    "app", "web", "service", "services", "shop", "seller", "store",
    "mail", "cloud", "id",
  ]);
  const categoryRules = [
    ["gambling", "Gambling and betting", ["casino", "gambling", "betting", "lottery", "slot", "kubet", "789bet", "bong88", "xoso", "lode"]],
    ["gaming", "Online gaming", ["muonline", "volam", "volamtruyenky", "gunny", "sro", "game", "gaming", "steam"]],
    ["crypto_wallet", "Crypto and e-wallet", ["crypto", "bitcoin", "ethereum", "wallet", "metamask", "binance", "coinbase", "momo", "zalopay", "vnpay"]],
    ["banking_finance", "Banking and finance", ["bank", "banking", "vietcombank", "vietinbank", "bidv", "vpbank", "sacombank", "techcombank", "agribank", "mbbank", "tpbank", "acb", "paypal"]],
    ["social_messaging", "Social and messaging", ["facebook", "instagram", "whatsapp", "zalo", "messenger", "tiktok", "telegram", "social"]],
    ["e_commerce", "E-commerce", ["shopee", "lazada", "tiki", "amazon", "ecommerce", "shopping", "checkout", "cart"]],
    ["cloud_hosting", "Cloud and hosting", ["github", "appspot", "weebly", "blogspot", "wordpress", "netlify", "vercel", "cloudflare", "hosting", "drive", "dropbox"]],
    ["news_media", "News and media", ["news", "media", "youtube", "netflix", "spotify", "movie", "stream"]],
    ["url_shortener", "URL shortener", ["tinyurl", "shorturl", "url-short"]],
  ];

  function officialBrandForHostname(hostname) {
    const normalizedHostname = hostname.toLowerCase().replace(/^www\./u, "").replace(/\.+$/u, "");
    for (const [, name, domains] of brandRules) {
      const officialDomain = domains.find((domain) =>
        normalizedHostname === domain || normalizedHostname.endsWith(`.${domain}`));
      if (officialDomain) return { name, domain: officialDomain, domains };
    }
    return null;
  }

  function registrableDomain(hostname) {
    const clean = hostname.toLowerCase();
    const labels = clean.replace(/^www\./u, "").replace(/\.+$/u, "").split(".").filter(Boolean);
    if (!labels.length) return clean;
    if (isIp(clean)) return clean;
    const suffixLength = publicSuffixLength(clean);
    const registrableLength = Math.min(labels.length, suffixLength + 1);
    return labels.slice(-registrableLength).join(".");
  }

  function isSharedHostingException(hostname) {
    const clean = hostname.toLowerCase().replace(/^www\./u, "").replace(/\.+$/u, "");
    return [...sharedHostingExceptions].some((domain) =>
      clean === domain || clean.endsWith(`.${domain}`));
  }

  function trustedKnowledgePrior(url, hostname) {
    const clean = hostname.toLowerCase().replace(/^www\./u, "").replace(/\.+$/u, "");
    const root = registrableDomain(clean);
    const official = officialBrandForHostname(clean);
    const isGovernment = clean === "gov.vn" || clean.endsWith(".gov.vn");
    const isEducation = clean === "edu.vn" || clean.endsWith(".edu.vn");
    const trustedRoot = trustedRoots.has(root) || trustedRoots.has(clean);
    if (isGovernment || isEducation || (!isSharedHostingException(clean) && (trustedRoot || official))) {
      return { kind: "safe", root, official, isGovernment, isEducation };
    }
    if (isSharedHostingException(clean)) return { kind: "review", root, official: null, isGovernment: false, isEducation: false };
    return { kind: "none", root, official: null, isGovernment: false, isEducation: false };
  }

  function assetTheftGate(url, hostname, companyAuthenticity, sourceMatch) {
    const clean = hostname.toLowerCase().replace(/^www\./u, "").replace(/\.+$/u, "");
    const prior = trustedKnowledgePrior(url, clean);
    if (prior.kind === "safe") {
      return { triggered: false, keywords: [], prior };
    }
    const parsed = new URL(url);
    const searchable = `${clean} ${parsed.pathname || ""} ${parsed.search || ""}`.toLowerCase();
    const keywords = [...assetTheftKeywords].filter((keyword) => searchable.includes(keyword));
    const hasSuspiciousTld = suspiciousTlds.has(clean.split(".").at(-1));
    const technicalLure = Boolean(
      parsed.username
      || parsed.password
      || isIp(clean)
      || /%[0-9a-f]{2}/iu.test(url)
      || (hasSuspiciousTld && (keywords.length > 0 || companyAuthenticity.status === "impersonation_detected"))
    );
    const impersonation = companyAuthenticity.status === "impersonation_detected";
    const databasePhishing = Boolean(
      sourceMatch?.matched
      && (sourceMatch.record?.label !== "Benign")
    );
    const triggered = impersonation || keywords.length > 0 || technicalLure || databasePhishing;
    return { triggered, keywords, technicalLure, impersonation, databasePhishing, prior };
  }

  function clamp(value, minimum, maximum) {
    return Math.min(Math.max(value, minimum), maximum);
  }

  function pythonLength(value) {
    return Array.from(value).length;
  }

  function entropy(value) {
    const characters = Array.from(value);
    if (!characters.length) return 0;
    const counts = new Map();
    characters.forEach((character) => counts.set(character, (counts.get(character) || 0) + 1));
    let result = 0;
    counts.forEach((count) => {
      const frequency = count / characters.length;
      result -= frequency * Math.log2(frequency);
    });
    return result;
  }

  function parseParts(value) {
    const match = /^([a-z][a-z0-9+.-]*):\/\//i.exec(value);
    if (!match) return { scheme: "", hostname: "", path: "", query: "" };
    const authorityStart = match[0].length;
    const suffixOffset = value.slice(authorityStart).search(/[/?#]/);
    const authorityEnd = suffixOffset < 0 ? value.length : authorityStart + suffixOffset;
    const authority = value.slice(authorityStart, authorityEnd);
    const hostPort = authority.slice(authority.lastIndexOf("@") + 1);
    let hostname = hostPort;
    if (hostPort.startsWith("[")) {
      const close = hostPort.indexOf("]");
      hostname = close < 0 ? "" : hostPort.slice(1, close);
    } else if (hostPort.includes(":")) {
      hostname = hostPort.slice(0, hostPort.lastIndexOf(":"));
    }

    const fragmentIndex = value.indexOf("#", authorityEnd);
    const queryIndex = value.indexOf("?", authorityEnd);
    const hasQuery = queryIndex >= 0 && (fragmentIndex < 0 || queryIndex < fragmentIndex);
    const pathEnd = [queryIndex, fragmentIndex]
      .filter((index) => index >= 0)
      .reduce((end, index) => Math.min(end, index), value.length);
    const path = value[authorityEnd] === "/" ? value.slice(authorityEnd, pathEnd) : "";
    const query = hasQuery
      ? value.slice(queryIndex + 1, fragmentIndex < 0 ? value.length : fragmentIndex)
      : "";

    return {
      scheme: match[1].toLowerCase(),
      hostname: hostname.toLowerCase().replace(/\.+$/, ""),
      path,
      query,
    };
  }

  function validateUrl(value) {
    if (typeof value !== "string" || !value.trim()) {
      throw new TypeError("A non-empty URL string is required.");
    }
    let healed = value.trim();
    if (Array.from(healed).some((character) => whitespace.test(character))) {
      throw new TypeError("The URL must not contain whitespace.");
    }
    if (healed.startsWith("//")) healed = `https:${healed}`;
    else if (!healed.includes("://")) {
      const host = healed.split(/[/?#]/u, 1)[0];
      if (!host.includes(".") && host.toLowerCase() !== "localhost") {
        healed = `${host}.com${healed.slice(host.length)}`;
      }
      healed = `https://${healed}`;
    }
    let parsed;
    try {
      parsed = new URL(healed);
    } catch {
      throw new TypeError("The URL is malformed.");
    }
    if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) {
      throw new TypeError("Enter a complete HTTP or HTTPS URL with a hostname.");
    }
    const parts = parseParts(healed);
    if (!parts.hostname || ["http", "https"].includes(parts.hostname)) {
      throw new TypeError("Enter a complete HTTP or HTTPS URL with a hostname.");
    }
    const hostname = parts.hostname.toLowerCase().replace(/\.+$/u, "");
    const authorityHost = hostname.includes(":") ? `[${hostname}]` : hostname;
    const credentials = parsed.username
      ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ""}@`
      : "";
    const port = parsed.port ? `:${parsed.port}` : "";
    const path = parts.path.replace(/\/+$/u, "");
    return `${parsed.protocol.toLowerCase()}//${credentials}${authorityHost}${port}${path}${parsed.search}${parsed.hash}`;
  }

  function classifyUrl(value, impersonatedBrand = "") {
    const parts = String(value || "").includes("://") ? parseParts(value) : parseParts(`https://${value}`);
    const hostname = parts.hostname.toLowerCase();
    const cleanHostname = hostname.replace(/^www\./u, "");
    const searchable = `${hostname} ${parts.path} ${parts.query}`.toLowerCase();
    const isShortenerHost = shortenerDomains.some(
      (domain) => cleanHostname === domain || cleanHostname.endsWith(`.${domain}`),
    );
    const match = isShortenerHost
      ? ["url_shortener", "URL shortener"]
      : categoryRules.find(([, , terms]) => terms.some((term) => searchable.includes(term)));
    const category = match || ["general", "General website"];
    const provider = providers.find(([suffix]) => hostname === suffix || hostname.endsWith(`.${suffix}`));
    const explicitBrand = typeof impersonatedBrand === "string"
      && impersonatedBrand.trim()
      && impersonatedBrand.trim() !== "No known brand signature"
      ? impersonatedBrand.trim()
      : "";
    const brand = explicitBrand
      || detectBrandImpersonation(cleanHostname)
      || officialBrandForHostname(cleanHostname)?.name
      || brandRules.find(([token]) => token.length >= 4 && cleanHostname.includes(token))?.[1]
      || "No known brand signature";
    return {
      category_id: category[0],
      category: category[1],
      provider: provider?.[1] || "Custom domain",
      brand,
    };
  }

  function setDatabaseRecords(records) {
    phishvnRecords = Array.isArray(records) ? records : [];
    recordsByUrl = new Map(phishvnRecords.map((record) => [record.url_key, record]));
    recordsByHost = new Map();
    phishvnRecords.forEach((record) => {
      const host = record.url_key.split(/[/?]/u, 1)[0];
      if (!recordsByHost.has(host) || record.label === "Phishing") recordsByHost.set(host, record);
    });
  }

  function setModelData(data) {
    if (!data || !Array.isArray(data.features) || !data.models) {
      throw new TypeError("The browser model data is incomplete.");
    }
    model = data;
    rules = new Set(model.publicSuffixRules || []);
  }

  function getPhishingExamples(value, limit = 5) {
    let targetHost;
    try {
      targetHost = new URL(validateUrl(value)).hostname.toLowerCase().replace(/^www\./u, "");
    } catch {
      return [];
    }

    const similarity = (left, right) => {
      const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
      for (let row = 1; row <= left.length; row += 1) {
        let diagonal = previous[0];
        previous[0] = row;
        for (let column = 1; column <= right.length; column += 1) {
          const above = previous[column];
          previous[column] = Math.min(
            previous[column] + 1,
            previous[column - 1] + 1,
            diagonal + (left[row - 1] === right[column - 1] ? 0 : 1),
          );
          diagonal = above;
        }
      }
      return 1 - previous[right.length] / Math.max(left.length, right.length, 1);
    };

    return phishvnRecords
      .filter((record) => record.label === "Phishing"
        && record.detected_at
        && ["gold", "silver"].includes(String(record.tier).toLowerCase()))
      .map((record) => {
        try {
          const host = new URL(record.url).hostname.toLowerCase().replace(/^www\./u, "");
          return { ...record, similarity: similarity(targetHost, host) };
        } catch {
          return null;
        }
      })
      .filter((record) => record && record.similarity >= 0.8)
      .sort((left, right) => right.similarity - left.similarity)
      .slice(0, limit);
  }

  function isSafeWebUrl(value) {
    const parts = parseParts(value);
    return parts.hostname.toLowerCase() === "jerryishere.github.io"
      && parts.path.replace(/\/+$/u, "").toLowerCase() === "/safeweb";
  }

  function isIp(hostname) {
    if (!hostname) return false;
    const ipv4 = hostname.split(".");
    if (
      ipv4.length === 4
      && ipv4.every((part) => /^\d{1,3}$/.test(part) && (part === "0" || !part.startsWith("0")) && Number(part) <= 255)
    ) return true;
    if (!hostname.includes(":")) return false;
    try {
      return new URL(`http://[${hostname}]/`).hostname.startsWith("[");
    } catch {
      return false;
    }
  }

  function publicSuffixLength(hostname) {
    const labels = hostname.split(".").filter(Boolean);
    if (!labels.length) return 0;
    let bestLength = 1;
    for (let start = 0; start < labels.length; start += 1) {
      const tail = labels.slice(start).join(".");
      if (rules.has(`!${tail}`)) return Math.max(1, labels.length - start - 1);
      if (rules.has(tail)) bestLength = Math.max(bestLength, labels.length - start);
      if (start < labels.length - 1) {
        const wildcardSuffix = labels.slice(start + 1).join(".");
        if (rules.has(`*.${wildcardSuffix}`)) {
          bestLength = Math.max(bestLength, labels.length - start);
        }
      }
    }
    return Math.min(bestLength, labels.length);
  }

  function subdomainCount(hostname, ipAddress) {
    if (!hostname || ipAddress) return 0;
    let asciiHostname = hostname;
    try {
      asciiHostname = new URL(`http://${hostname}/`).hostname.toLowerCase().replace(/\.+$/, "");
    } catch {
      // Keep the parsed hostname; tldextract also accepts malformed label text.
    }
    const labels = asciiHostname.split(".").filter(Boolean);
    if (!labels.length) return 0;
    return Math.max(0, labels.length - publicSuffixLength(asciiHostname) - 1);
  }

  function normalizeBrandText(value) {
    return value.toLowerCase()
      .replaceAll("0", "o")
      .replaceAll("3", "e")
      .replaceAll("4", "a")
      .replaceAll("5", "s")
      .replaceAll("@", "a")
      .replaceAll("rn", "m")
      .replaceAll("vv", "w")
      .replace(/[^a-z0-9]/g, "");
  }

  function editDistance(left, right, limit) {
    if (Math.abs(left.length - right.length) > limit) return limit + 1;
    let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let row = 1; row <= left.length; row += 1) {
      const current = [row];
      for (let column = 1; column <= right.length; column += 1) {
        current.push(Math.min(
          current.at(-1) + 1,
          previous[column] + 1,
          previous[column - 1] + Number(
            left[row - 1] !== right[column - 1]
            && !(left[row - 1] === "1" && /[il]/u.test(right[column - 1]))
            && !(right[column - 1] === "1" && /[il]/u.test(left[row - 1])),
          ),
        ));
      }
      if (Math.min(...current) > limit) return limit + 1;
      previous = current;
    }
    return previous.at(-1);
  }

  function analyzeCompanyAuthenticity(value) {
    const rawInput = String(value || "").trim();
    const extractedHost = rawInput.includes("://") || rawInput.includes("/")
      ? parseParts(rawInput.includes("://") ? rawInput : `https://${rawInput}`).hostname
      : rawInput;
    const cleanHostname = extractedHost.toLowerCase().replace(/^www\./u, "").replace(/\.+$/u, "");
    if (!cleanHostname) {
      return {
        status: "unverified_domain",
        brand: null,
        entered_host: "",
        registrable_domain: "",
        official_domains: [],
        spoof_type: null,
        matched_token: null,
      };
    }
    if (isIp(cleanHostname)) {
      return {
        status: "unverified_domain",
        brand: null,
        entered_host: cleanHostname,
        registrable_domain: cleanHostname,
        official_domains: [],
        spoof_type: "ip_host",
        matched_token: cleanHostname,
      };
    }
    const labels = cleanHostname.split(".").filter(Boolean);
    const suffixLength = publicSuffixLength(cleanHostname);
    if (!labels.length || suffixLength === 0) {
      return {
        status: "unverified_domain",
        brand: null,
        entered_host: cleanHostname,
        registrable_domain: cleanHostname,
        official_domains: [],
        spoof_type: null,
        matched_token: null,
      };
    }
    const regCount = Math.min(labels.length, suffixLength + 1);
    const registrableDomain = labels.slice(-regCount).join(".");
    const rawDomainLabel = labels.at(-suffixLength - 1) || "";
    const normalizedLabel = normalizeBrandText(rawDomainLabel);
    const splitDomainTokens = /[-_]/u.test(rawDomainLabel)
      ? rawDomainLabel.split(/[-_]/u).filter(Boolean)
      : [];
    const subdomainLabels = labels.slice(0, Math.max(0, labels.length - regCount));

    for (const [token, displayName, officialDomains] of brandRules) {
      if (officialDomains.some((domain) =>
        registrableDomain === domain || cleanHostname === domain || cleanHostname.endsWith(`.${domain}`))) {
        continue;
      }
      const normalizedBrand = normalizeBrandText(token);
      const rawAlphaBrand = token.toLowerCase().replace(/[^a-z0-9]/g, "");
      const fullLimit = normalizedBrand.length <= 3 ? 0 : (normalizedBrand.length < 6 ? 1 : 2);

      if (normalizedLabel && editDistance(normalizedLabel, normalizedBrand, fullLimit) <= fullLimit) {
        return {
          status: "impersonation_detected",
          brand: displayName,
          entered_host: cleanHostname,
          registrable_domain: registrableDomain,
          official_domains: [...officialDomains],
          spoof_type: /[-_]/u.test(rawDomainLabel) ? "combo_squatting" : "typosquat_homoglyph",
          matched_token: rawDomainLabel,
        };
      }

      for (const part of splitDomainTokens) {
        const normPart = normalizeBrandText(part);
        if (!normPart) continue;
        if (
          editDistance(normPart, normalizedBrand, 0) === 0
          || (normalizedBrand.length >= 6 && normPart.length >= 5 && editDistance(normPart, normalizedBrand, 1) <= 1)
        ) {
          return {
            status: "impersonation_detected",
            brand: displayName,
            entered_host: cleanHostname,
            registrable_domain: registrableDomain,
            official_domains: [...officialDomains],
            spoof_type: part.toLowerCase() === rawAlphaBrand ? "combo_squatting" : "typosquat_homoglyph",
            matched_token: part,
          };
        }
      }

      if (normalizedBrand.length >= 4 && normalizedLabel.length > normalizedBrand.length) {
        if (editDistance(normalizedLabel.slice(0, normalizedBrand.length), normalizedBrand, 0) === 0) {
          const remainder = normalizedLabel.slice(normalizedBrand.length);
          if (comboLures.has(remainder)) {
            return {
              status: "impersonation_detected",
              brand: displayName,
              entered_host: cleanHostname,
              registrable_domain: registrableDomain,
              official_domains: [...officialDomains],
              spoof_type: "combo_squatting",
              matched_token: rawDomainLabel,
            };
          }
        }
        if (editDistance(normalizedLabel.slice(-normalizedBrand.length), normalizedBrand, 0) === 0) {
          const remainder = normalizedLabel.slice(0, -normalizedBrand.length);
          if (comboLures.has(remainder)) {
            return {
              status: "impersonation_detected",
              brand: displayName,
              entered_host: cleanHostname,
              registrable_domain: registrableDomain,
              official_domains: [...officialDomains],
              spoof_type: "combo_squatting",
              matched_token: rawDomainLabel,
            };
          }
        }
      }

      for (const subLabel of subdomainLabels) {
        const candidates = [subLabel, ...subLabel.split(/[-_]/u).filter(Boolean)];
        for (const candidate of candidates) {
          const normCandidate = normalizeBrandText(candidate);
          if (!normCandidate) continue;
          if (
            editDistance(normCandidate, normalizedBrand, 0) === 0
            || (normalizedBrand.length >= 6 && normCandidate.length >= 5 && editDistance(normCandidate, normalizedBrand, 1) <= 1)
          ) {
            return {
              status: "impersonation_detected",
              brand: displayName,
              entered_host: cleanHostname,
              registrable_domain: registrableDomain,
              official_domains: [...officialDomains],
              spoof_type: "subdomain_spoof",
              matched_token: candidate,
            };
          }
        }
      }
    }

    const official = officialBrandForHostname(cleanHostname);
    if (official && !(cleanHostname.endsWith(".github.io") && cleanHostname !== "github.io")) {
      return {
        status: "verified_official",
        brand: official.name,
        entered_host: cleanHostname,
        registrable_domain: registrableDomain,
        official_domains: [...(official.domains || [official.domain])],
        spoof_type: null,
        matched_token: official.domain,
      };
    }

    return {
      status: "unverified_domain",
      brand: null,
      entered_host: cleanHostname,
      registrable_domain: registrableDomain,
      official_domains: [],
      spoof_type: cleanHostname.includes("xn--") ? "idn_punycode" : null,
      matched_token: null,
    };
  }

  function detectBrandImpersonation(hostname) {
    const authenticity = analyzeCompanyAuthenticity(hostname);
    return authenticity.status === "impersonation_detected" ? authenticity.brand : null;
  }

  function repeatedQueryKeys(value) {
    const query = parseParts(value).query;
    if (!query) return 0;
    const keys = query.split("&").filter(Boolean).map((part) => {
      const equalsIndex = part.indexOf("=");
      return equalsIndex >= 0 ? part.slice(0, equalsIndex) : part;
    });
    return keys.reduce((count, key) => count + (keys.filter((entry) => entry === key).length > 1 ? 1 : 0), 0);
  }

  function extractFeatures(value, includeExperimental = false) {
    if (typeof value !== "string") throw new TypeError("url must be a string");
    if (!value.trim()) throw new TypeError("url must not be empty");
    value = value.replace(/^([a-z][a-z0-9+.-]*:\/\/)([^/?#]*@)?www\./iu, "$1$2");
    const parts = parseParts(value);
    const hostname = parts.hostname;
    const lowered = value.toLowerCase();
    const characters = Array.from(value);
    const features = {
      url_length: characters.length,
      domain_length: pythonLength(hostname),
      path_length: pythonLength(parts.path),
      query_length: pythonLength(parts.query),
      num_dots: value.split(".").length - 1,
      num_slashes: value.split("/").length - 1,
      num_hyphens: value.split("-").length - 1,
      num_underscores: value.split("_").length - 1,
      num_digits: characters.filter((character) => /^\p{N}$/u.test(character)).length,
      num_letters: characters.filter((character) => letters.test(character)).length,
      num_special_chars: characters.filter((character) => !lettersOrNumbers.test(character)).length,
      has_https: Number(parts.scheme === "https"),
      has_ip: Number(isIp(hostname)),
      num_subdomains: subdomainCount(hostname, isIp(hostname)),
      has_at: Number(value.includes("@")),
      has_question_mark: Number(value.includes("?")),
      has_equals: Number(value.includes("=")),
      has_percent: Number(value.includes("%")),
      has_double_slash: Number(value.split("://").slice(1).join("://").includes("//")),
      has_query: Number(Boolean(parts.query)),
      url_entropy: entropy(value),
      domain_entropy: entropy(hostname),
    };
    keywords.forEach((keyword) => {
      features[`keyword_${keyword}`] = Number(lowered.includes(keyword));
    });

    const phishvnDatabase = model?.phishvnDatabase || {};
    const profileValues = phishvnDatabase.hostProfiles?.[hostname];
    const profileFields = phishvnDatabase.hostProfileFields || [];
    const profile = profileValues
      ? Object.fromEntries(profileFields.map((name, index) => [name, profileValues[index]]))
      : {};
    const labels = hostname.split(".").filter(Boolean);
    const ipAddress = isIp(hostname);
    const suffixLength = ipAddress ? 0 : publicSuffixLength(hostname);
    const registrableLength = ipAddress ? labels.length : Math.min(labels.length, suffixLength + 1);
    const registrable = labels.slice(-registrableLength).join(".");
    const tld = ipAddress ? "" : labels.slice(-Math.min(labels.length, suffixLength)).join(".");
    const schemeStripped = value.replace(/^https?:\/\//iu, "");
    const schemeCharacters = Array.from(schemeStripped);
    const schemeLetters = schemeCharacters.filter((character) => letters.test(character)).length;
    const schemeDigits = schemeCharacters.filter((character) => /^\p{N}$/u.test(character)).length;
    const schemeLength = schemeCharacters.length;
    const sourceFeatureValues = {
      phishvn_url_len: schemeLength,
      phishvn_dom_len: pythonLength(registrable),
      phishvn_is_ip: Number(isIp(hostname)),
      phishvn_tld_len: pythonLength(tld),
      phishvn_subdom_cnt: subdomainCount(hostname, isIp(hostname)),
      phishvn_letter_cnt: schemeLetters,
      phishvn_digit_cnt: schemeDigits,
      phishvn_special_cnt: schemeLength - schemeLetters - schemeDigits,
      phishvn_eq_cnt: schemeStripped.split("=").length - 1,
      phishvn_qm_cnt: schemeStripped.split("?").length - 1,
      phishvn_amp_cnt: schemeStripped.split("&").length - 1,
      phishvn_dot_cnt: schemeStripped.split(".").length - 1,
      phishvn_dash_cnt: schemeStripped.split("-").length - 1,
      phishvn_under_cnt: schemeStripped.split("_").length - 1,
      phishvn_letter_ratio: schemeLetters / Math.max(1, schemeLength),
      phishvn_digit_ratio: schemeDigits / Math.max(1, schemeLength),
      phishvn_spec_ratio: (schemeLength - schemeLetters - schemeDigits) / Math.max(1, schemeLength),
      phishvn_slash_cnt: schemeStripped.split("/").length - 1,
      phishvn_entropy: entropy(schemeStripped),
      phishvn_path_len: pythonLength(parts.path.replace(/^\/+|\/+$/gu, "")),
      phishvn_query_len: pythonLength(parts.query),
      phishvn_suspicious_tld: 0,
    };
    phishvnFeatureNames.forEach((name) => {
      features[name] = name === "phishvn_suspicious_tld"
        ? 0
        : ["phishvn_dot_cnt", "phishvn_subdom_cnt"].includes(name)
          ? sourceFeatureValues[name]
          : profile[name] ?? sourceFeatureValues[name];
    });
    const encodedCharacterCount = 3 * (value.match(/%[0-9A-Fa-f]{2}/g) || []).length;
    features.phiusiil_has_obfuscation = Number(encodedCharacterCount > 0);
    features.phiusiil_obfuscated_char_count = encodedCharacterCount;
    features.phiusiil_obfuscation_ratio = encodedCharacterCount / Math.max(1, characters.length);

    if (!includeExperimental) return features;

    features.digit_to_letter_ratio = characters.filter((character) => /^\p{N}$/u.test(character)).length / Math.max(1, characters.filter((character) => letters.test(character)).length);
    features.digit_ratio = characters.filter((character) => /^\p{N}$/u.test(character)).length / Math.max(1, characters.length);
    features.special_char_ratio = characters.filter((character) => !lettersOrNumbers.test(character)).length / Math.max(1, characters.length);
    features.query_parameter_count = (parts.query ? parts.query.split("&").filter(Boolean) : []).length;
    features.hostname_depth = hostname ? hostname.split(".").filter(Boolean).length : 0;
    features.has_punycode_or_idn = Number(/xn--|[^\u0000-\u007F]/u.test(hostname));
    features.percent_encoding_count = (value.match(/%[0-9A-Fa-f]{2}/g) || []).length;
    features.has_repeated_characters = Number(/[A-Za-z0-9]([A-Za-z0-9])\1/.test(value));
    features.has_username_password = Number(/[^/@]+:[^/@]+@/u.test(value));
    features.has_unusual_port = Number(/:\d{1,5}(?:[/?#]|$)/u.test(value) && !/^https?:\/\/.+?:\d{1,5}\//u.test(value));
    features.hostname_token_count = hostname ? hostname.toLowerCase().split(/[^a-z0-9]+/u).filter(Boolean).length : 0;
    features.repeated_query_keys = repeatedQueryKeys(value);
    return features;
  }

  function riskLevelForProbability(probability, thresholds = defaultThresholds) {
    if (probability >= (thresholds.high ?? 0.75)) return "VERY HIGH";
    if (probability >= (thresholds.medium ?? 0.5)) return "HIGH";
    if (probability >= (thresholds.low ?? 0.25)) return "CAUTION";
    return "LOW";
  }

  function riskThemeForLevel(level) {
    if (level === "VERY HIGH") return "danger";
    if (level === "HIGH") return "high-risk";
    if (level === "CAUTION") return "caution";
    return "safe";
  }

  function buildReasons(features, impersonatedBrand, trustedBrand, officialDomainAdjusted) {
    const reasons = [];

    if (impersonatedBrand) {
      reasons.push(`Potential brand lookalike detected: ${impersonatedBrand}.`);
    }
    if (trustedBrand) {
      reasons.push(officialDomainAdjusted
        ? `Official ${trustedBrand.name} domain recognized; the URL-only model warning was adjusted.`
        : `Official ${trustedBrand.name} domain recognized; page content is not verified.`);
    }
    if (features.url_length >= 100) {
      reasons.push(`URL is unusually long: ${features.url_length} characters.`);
    }
    if (features.num_subdomains >= 3) {
      reasons.push(`Hostname contains ${features.num_subdomains} subdomains.`);
    }
    if (features.has_ip) {
      reasons.push("Hostname uses an IP address instead of a domain name.");
    }
    if (features.has_at) {
      reasons.push("URL contains user info or authentication-style syntax.");
    }
    if (features.has_percent) {
      reasons.push("URL includes percent-encoded content.");
    }
    if (features.phiusiil_has_obfuscation) {
      reasons.push(`PhiUSIIL obfuscation signal: ${features.phiusiil_obfuscated_char_count} encoded characters.`);
    }
    if (features.url_entropy >= 4.5) {
      reasons.push(`URL entropy is ${features.url_entropy.toFixed(2)}, indicating a complex string.`);
    }

    const foundKeywords = keywords.filter((keyword) => features[`keyword_${keyword}`]);
    if (foundKeywords.length) {
      reasons.push(`Suspicious keywords detected: ${foundKeywords.join(", ")}.`);
    }

    if (!reasons.length) {
      reasons.push("No strong URL-only signals were detected.");
    }

    return reasons.slice(0, 5);
  }

  function buildRecommendations(level) {
    if (level === "LOW") {
      return [
        "No strong URL-only warning was detected. Still review the sender before sharing sensitive details.",
        "Verify the domain through an official source before entering credentials.",
      ];
    }
    if (level === "CAUTION") {
      return [
        "Check the domain and sender carefully before continuing.",
        "Do not enter passwords or payment details unless the destination has been verified separately.",
      ];
    }
    if (level === "HIGH") {
      return [
        "Do not log in or provide personal information on this URL.",
        "Verify the site through an official channel before you trust it.",
      ];
    }
    return [
      "Do not continue to this page or enter credentials, banking details, or MFA codes.",
      "Close the page and reach the service through the official website or app.",
    ];
  }

  function buildAvailableSignals(features, databaseMatch, probability, impersonatedBrand, trustedBrand, urlCategory) {
    const hasKeyword = keywords.some((keyword) => features[`keyword_${keyword}`]);
    const structuralWarning = features.has_at || features.has_percent || features.num_special_chars >= 12;
    const hostWarning = features.has_ip || features.num_subdomains >= 3;
    return {
      url_structure: structuralWarning ? "Warning" : "Checked",
      hostname_checks: hostWarning ? "Warning" : "Checked",
      keyword_scan: hasKeyword ? "Warning" : "Checked",
      phishvn_database: databaseMatch.matched ? "Risk prior" : "Checked",
      brand_lookalike: impersonatedBrand ? "Warning" : "Checked",
      official_brand_domain: trustedBrand ? "Verified brand domain" : "Not checked",
      url_category: urlCategory ? "Informational only" : "Not checked",
      url_obfuscation: features.phiusiil_has_obfuscation ? "Warning" : "Checked",
      machine_learning: probability >= 0.5 ? "Warning" : "Checked",
      https_status: features.has_https ? "HTTPS detected" : "HTTP detected",
      dns_resolution: "Not checked",
      redirect_chain: "Not checked",
      page_metadata: "Not checked",
      screenshot_preview: "Not checked",
    };
  }

  function databaseMatch(url, features) {
    const database = model?.phishvnDatabase;
    if (!database) return { matched: false, type: null, provenance: null };
    const parts = parseParts(url);
    let hostname = parts.hostname.toLowerCase().replace(/\.+$/u, "");
    if (hostname.startsWith("www.")) hostname = hostname.slice(4);
    const path = parts.path.replace(/\/+$/u, "");
    const key = `${hostname}${path}?${parts.query}`.replace(/\?$/u, "");
    const record = recordsByUrl.get(key);
    if (record) {
      return {
        matched: true,
        type: "exact_url",
        provenance: "Silent calibration prior",
        record,
      };
    }
    if (database.knownPhishingUrlKeys?.includes(key)) {
      return {
        matched: true,
        type: "exact_url",
        provenance: "Silent calibration prior",
        record: recordsByUrl.get(key) || recordsByHost.get(hostname) || null,
      };
    }
    if (database.knownPhishingHosts?.some((host) => host.replace(/^www\./u, "") === hostname)) {
      return {
        matched: true,
        type: "known_phishing_host",
        provenance: "Silent calibration prior",
        record: recordsByHost.get(hostname) || null,
      };
    }
    const signatureNames = database.signatureFeatureNames || [];
    const signature = signatureNames
      .map((name) => Number(features[name] ?? features[`phishvn_${name}`] ?? 0).toFixed(5))
      .join(",");
    if (database.knownPhishingFeatureSignatures?.includes(signature)) {
      return { matched: true, type: "feature_signature", provenance: "Silent calibration prior" };
    }
    return { matched: false, type: null, provenance: null };
  }

  function buildRiskAssessment(
    features,
    probability,
    sourceMatch,
    impersonatedBrand,
    trustedBrand,
    urlCategory,
    hostname = "",
  ) {
    const numericProbability = Number.isFinite(probability) ? clamp(Number(probability), 0, 1) : 0;
    let heuristicScore = 0;

    if (features.url_length >= 120) heuristicScore += 18;
    if (features.num_subdomains >= 3) heuristicScore += 16;
    if (features.has_ip) heuristicScore += 18;
    if (features.has_at) heuristicScore += 12;
    if (features.has_percent) heuristicScore += 8;
    if (features.url_entropy >= 4.5) heuristicScore += 10;

    const cleanHost = String(hostname || "").toLowerCase().replace(/^www\./u, "").replace(/\.+$/u, "");
    const hostLabels = cleanHost.split(".").filter(Boolean);
    const leafTld = !isIp(cleanHost) && hostLabels.length > 1 ? hostLabels.at(-1) : "";
    const hasSuspiciousTld = Boolean(leafTld && suspiciousTlds.has(leafTld));
    const hasPunycode = cleanHost.includes("xn--");
    if (hasSuspiciousTld) heuristicScore += 12;
    if (hasPunycode) heuristicScore += 15;

    const keywordCount = keywords.filter((keyword) => features[`keyword_${keyword}`]).length;
    heuristicScore += keywordCount * 8;

    const significantStructure = Boolean(
      features.has_ip
      || features.has_at
      || features.has_percent
      || features.phiusiil_has_obfuscation
      || features.url_length >= 120
      || features.num_subdomains >= 3
      || features.url_entropy >= 4.5
      || hasSuspiciousTld
      || hasPunycode
      || keywordCount >= 2,
    );
    const officialDomainAdjusted = Boolean(
      trustedBrand && !sourceMatch.matched && !impersonatedBrand && !significantStructure,
    );
    const adjustedProbability = officialDomainAdjusted ? Math.min(numericProbability, 0.15) : numericProbability;
    const modelPoints = Math.round(numericProbability * 60);
    const adjustedModelPoints = Math.round(adjustedProbability * 60);
    const officialBrandAdjustment = adjustedModelPoints - modelPoints;
    const brandPoints = impersonatedBrand ? 100 : 0;
    const rawTotal = adjustedModelPoints + heuristicScore + brandPoints;
    const score = impersonatedBrand ? 100 : clamp(rawTotal, 0, 100);
    const cappedStructure = impersonatedBrand
      ? 0
      : Math.max(0, score - adjustedModelPoints);
    const severityRank = { LOW: 0, CAUTION: 1, HIGH: 2, "VERY HIGH": 3 };
    const probLevel = riskLevelForProbability(adjustedProbability);
    const scoreLevel = score >= 75 ? "VERY HIGH" : score >= 50 ? "HIGH" : score >= 25 ? "CAUTION" : "LOW";
    const level = impersonatedBrand
      ? "VERY HIGH"
      : (severityRank[scoreLevel] > severityRank[probLevel] ? scoreLevel : probLevel);
    const reasons = buildReasons(features, impersonatedBrand, trustedBrand, officialDomainAdjusted);
    if (hasPunycode && !reasons.some((entry) => entry.startsWith("IDN punycode hostname"))) {
      reasons.splice(impersonatedBrand ? 1 : 0, 0, `IDN punycode hostname detected: ${cleanHost}.`);
    }
    if (hasSuspiciousTld && !reasons.some((entry) => entry.startsWith("High-risk domain extension"))) {
      reasons.splice(impersonatedBrand ? 1 : 0, 0, `High-risk domain extension (.${leafTld}) detected.`);
    }
    if (sourceMatch.matched) reasons.unshift("Risk indicators support a silent calibration prior.");
    const trimmedReasons = reasons.slice(0, 5);
    const recommendations = buildRecommendations(level);
    const verdicts = {
      LOW: "No strong URL-only warning was detected.",
      CAUTION: "The URL shows some risky characteristics and deserves caution.",
      HIGH: "This URL shows multiple suspicious characteristics.",
      "VERY HIGH": "This URL shows strong phishing indicators and should not be trusted.",
    };

    return {
      risk_score: score,
      risk_score_components: {
        model: impersonatedBrand ? 0 : modelPoints,
        url_structure: cappedStructure,
        brand: brandPoints,
        official_brand_adjustment: impersonatedBrand ? 0 : officialBrandAdjustment,
        url_category: 0,
        database: 0,
        total: score,
      },
      risk_level: level,
      risk_theme: riskThemeForLevel(level),
      verdict: verdicts[level],
      reasons: trimmedReasons,
      recommendations,
      available_signals: buildAvailableSignals(
        features,
        sourceMatch,
        adjustedProbability,
        impersonatedBrand,
        trustedBrand,
        urlCategory,
      ),
      official_domain_adjusted: officialDomainAdjusted,
      disclaimer: "This is a dataset-backed risk assessment, not proof that a destination is safe or malicious.",
    };
  }

  function treeOutput(tree, features) {
    let total = 0;
    tree.forEach((entry) => {
      let node = 0;
      while (entry.left[node] !== -1) {
        const feature = model.features[entry.feature[node]];
        node = features[feature] <= entry.threshold[node] ? entry.left[node] : entry.right[node];
      }
      total += entry.output[node];
    });
    return total;
  }

  function scaledDecision(features, classifier) {
    return classifier.coefficients.reduce(
      (score, coefficient, index) => score
        + ((features[model.features[index]] - classifier.mean[index]) / classifier.scale[index]) * coefficient,
      classifier.intercept,
    );
  }

  function sigmoid(value) {
    return 1 / (1 + Math.exp(-value));
  }

  function modelProbabilities(features) {
    if (!model || !Array.isArray(model.features) || !model.models) {
      throw new Error("The browser model is unavailable.");
    }
    const forest = model.models.random_forest.trees;
    const boosting = model.models.gradient_boosting;
    const logistic = model.models.logistic_regression;
    const probabilities = {
      random_forest: treeOutput(forest, features) / forest.length,
      gradient_boosting: sigmoid(
        boosting.initialRawScore + boosting.learningRate * treeOutput(boosting.trees, features),
      ),
      logistic_regression: sigmoid(scaledDecision(features, logistic)),
    };
    return probabilities;
  }

  function predict(features, thresholds = defaultThresholds) {
    const models = modelProbabilities(features);
    const probability = Object.values(models).reduce((sum, value) => sum + value, 0) / 3;
    const prediction = probability > 0.5 ? "phishing" : "legitimate";
    const riskLevel = riskLevelForProbability(probability, thresholds);
    const assessments = Object.fromEntries(Object.entries(models).map(([name, score]) => {
      return [name, {
        prediction: score >= 0.5 ? "phishing" : "legitimate",
        probability: score,
        risk_level: riskLevelForProbability(score, thresholds),
      }];
    }));
    return { prediction, probability, risk_level: riskLevel, models: assessments };
  }

  function zeroModelConsensus() {
    return {
      random_forest: { prediction: "legitimate", probability: 0, risk_level: "LOW" },
      gradient_boosting: { prediction: "legitimate", probability: 0, risk_level: "LOW" },
      logistic_regression: { prediction: "legitimate", probability: 0, risk_level: "LOW" },
    };
  }

  function explainFeatures(features) {
    const explanations = [];
    if (features.url_length >= 100) explanations.push("The URL is unusually long, a signal considered by the model.");
    if (features.num_subdomains >= 3) explanations.push("The hostname contains several subdomain levels.");
    if (features.has_ip) explanations.push("The hostname is an IP address rather than a domain name.");
    if (features.num_special_chars >= 8) explanations.push("The URL contains many non-alphanumeric characters.");
    if (features.url_entropy >= 4.5) explanations.push("The URL has relatively high character entropy.");
    const foundKeywords = keywords.filter((keyword) => features[`keyword_${keyword}`]);
    if (foundKeywords.length) {
      explanations.push(`The URL contains configured keyword signals: ${foundKeywords.join(", ")}.`);
    }
    if (!explanations.length) {
      explanations.push("No configured URL signals stood out; this is not proof of safety.");
    }
    return explanations;
  }

  function assessUrl(value, thresholds, options = {}) {
    const url = validateUrl(value);
    const includeExperimental = Boolean(options.includeExperimental);
    const features = extractFeatures(url, includeExperimental);
    const modelAssessment = predict(features, thresholds || defaultThresholds);
    const rawEnsemble = {
      prediction: modelAssessment.prediction,
      probability: modelAssessment.probability,
      risk_level: modelAssessment.risk_level,
    };
    const sourceMatch = databaseMatch(url, features);
    const hostname = parseParts(url).hostname;
    const parsedUrl = new URL(url);
    const hasUserInfo = Boolean(parsedUrl.username || parsedUrl.password);
    const isVietnameseGovernmentDomain = !hasUserInfo
      && (hostname === "gov.vn" || hostname.endsWith(".gov.vn"));
    const companyAuthenticity = analyzeCompanyAuthenticity(url);
    const impersonatedBrand = companyAuthenticity.status === "impersonation_detected"
      ? companyAuthenticity.brand
      : null;
    const trustedBrand = officialBrandForHostname(hostname);
    const urlCategory = classifyUrl(url, sourceMatch.record?.brand || "");
    const ownSite = isSafeWebUrl(url);
    const silentPrior = trustedKnowledgePrior(url, hostname);
    const assetGate = assetTheftGate(url, hostname, companyAuthenticity, sourceMatch);
    const bypassedBy = null;
    if (bypassedBy) {
      modelAssessment.probability = 0;
      modelAssessment.models = zeroModelConsensus();
      modelAssessment.prediction = "legitimate";
      modelAssessment.risk_level = "LOW";
    }
    const riskAssessment = buildRiskAssessment(
      features,
      modelAssessment.probability,
      sourceMatch,
      impersonatedBrand,
      trustedBrand,
      urlCategory,
      hostname,
    );
    if (riskAssessment.official_domain_adjusted) {
      modelAssessment.prediction = "legitimate";
      modelAssessment.risk_level = riskAssessment.risk_level;
    }
    if (impersonatedBrand && !sourceMatch.matched && !isVietnameseGovernmentDomain && !ownSite) {
      modelAssessment.prediction = "phishing";
      modelAssessment.risk_level = "VERY HIGH";
      riskAssessment.risk_level = "VERY HIGH";
      riskAssessment.risk_theme = "danger";
      riskAssessment.risk_score = 100;
      riskAssessment.risk_score_components = {
        model: 0,
        url_structure: 0,
        brand: 100,
        official_brand_adjustment: 0,
        url_category: 0,
        database: 0,
        total: 100,
      };
      riskAssessment.verdict = `Potential brand lookalike detected: ${impersonatedBrand}.`;
    }
    if (silentPrior.kind === "safe" && !assetGate.triggered) {
      modelAssessment.prediction = "legitimate";
      modelAssessment.risk_level = "LOW";
      modelAssessment.probability = 0;
      modelAssessment.models = zeroModelConsensus();
      riskAssessment.risk_level = "LOW";
      riskAssessment.risk_theme = "safe";
      riskAssessment.risk_score = 0;
      riskAssessment.risk_score_components = {
        model: 0,
        url_structure: 0,
        brand: 0,
        official_brand_adjustment: 0,
        url_category: 0,
        database: 0,
        total: 0,
      };
      riskAssessment.verdict = isVietnameseGovernmentDomain
        ? "Official Vietnamese government domain (.gov.vn) recognized."
        : "The official domain has high trust; the URL structure shows no brand impersonation or asset-theft behavior.";
      riskAssessment.reasons = [
        isVietnameseGovernmentDomain
          ? "Official Vietnamese government domain (.gov.vn) has high trust; the URL structure shows no brand impersonation or asset-theft behavior."
          : "The official domain has high trust; the URL structure shows no brand impersonation or asset-theft behavior.",
      ];
    }
    if (!assetGate.triggered && silentPrior.kind === "none"
      && !sourceMatch.record?.label
      && !ownSite
      && !isVietnameseGovernmentDomain) {
      modelAssessment.prediction = "legitimate";
      modelAssessment.risk_level = "LOW";
      riskAssessment.risk_level = "LOW";
      riskAssessment.risk_theme = "safe";
      riskAssessment.risk_score = 0;
      riskAssessment.risk_score_components = {
        model: 0,
        url_structure: 0,
        brand: 0,
        official_brand_adjustment: 0,
        url_category: 0,
        database: 0,
        total: 0,
      };
      riskAssessment.verdict = "No brand impersonation or asset-theft behavior detected.";
      riskAssessment.reasons = [
        "No brand impersonation or asset-theft behavior was detected; high entropy or URL length alone does not establish phishing.",
      ];
    }
    if (sourceMatch.record?.label === "Phishing") {
      modelAssessment.prediction = "phishing";
      modelAssessment.risk_level = "VERY HIGH";
      riskAssessment.risk_level = assetGate.triggered ? "VERY HIGH" : "CAUTION";
      riskAssessment.risk_theme = assetGate.triggered ? "danger" : "caution";
      riskAssessment.risk_score = assetGate.triggered ? 100 : 50;
      riskAssessment.reasons.unshift("URL and AI risk indicators support a phishing calibration prior.");
    }
    if (sourceMatch.matched && !sourceMatch.record && assetGate.databasePhishing) {
      modelAssessment.prediction = "phishing";
      modelAssessment.risk_level = "VERY HIGH";
      riskAssessment.risk_level = "VERY HIGH";
      riskAssessment.risk_theme = "danger";
      riskAssessment.risk_score = 100;
    }
    if (sourceMatch.record?.label === "Benign") {
      modelAssessment.prediction = "legitimate";
      modelAssessment.risk_level = "LOW";
      modelAssessment.probability = 0;
      modelAssessment.models = zeroModelConsensus();
      riskAssessment.risk_level = "LOW";
      riskAssessment.risk_theme = "safe";
      riskAssessment.risk_score = 0;
      riskAssessment.verdict = "No configured URL asset-theft risk signals were detected.";
      riskAssessment.reasons = [
        "The URL has no confirmed brand impersonation or asset-theft behavior.",
      ];
    }
    if (isVietnameseGovernmentDomain) {
      modelAssessment.prediction = "legitimate";
      modelAssessment.risk_level = "LOW";
      modelAssessment.probability = 0;
      modelAssessment.models = zeroModelConsensus();
      riskAssessment.risk_level = "LOW";
      riskAssessment.risk_theme = "safe";
      riskAssessment.risk_score = 0;
      riskAssessment.risk_score_components = {
        model: 0,
        url_structure: 0,
        brand: 0,
        official_brand_adjustment: 0,
        url_category: 0,
        database: 0,
        total: 0,
      };
      riskAssessment.verdict = "Official Vietnamese government domain (.gov.vn) recognized.";
      riskAssessment.reasons = [
        "Official Vietnamese government domain (.gov.vn) has high trust; the URL structure shows no brand impersonation or asset-theft behavior.",
      ];
      riskAssessment.recommendations = [
        "This URL uses an official Vietnamese government domain suffix (.gov.vn).",
      ];
    }
    if (ownSite) {
      modelAssessment.prediction = "legitimate";
      modelAssessment.risk_level = "LOW";
      modelAssessment.probability = 0;
      modelAssessment.models = zeroModelConsensus();
      riskAssessment.risk_level = "LOW";
      riskAssessment.risk_theme = "safe";
      riskAssessment.risk_score = 0;
      riskAssessment.risk_score_components = {
        model: 0,
        url_structure: 0,
        brand: 0,
        official_brand_adjustment: 0,
        url_category: 0,
        database: 0,
        total: 0,
      };
    }
    const assetGateOverride = !assetGate.triggered && silentPrior.kind === "none"
      && !sourceMatch.record?.label && !ownSite && !isVietnameseGovernmentDomain;
    if (assetGateOverride) modelAssessment.probability = 0;
    if (riskAssessment.risk_level === "LOW" && !isVietnameseGovernmentDomain) {
      riskAssessment.recommendations = buildRecommendations("LOW");
    }
    if (riskAssessment.risk_score === 0) {
      riskAssessment.risk_score_components = {
        model: 0, url_structure: 0, brand: 0, official_brand_adjustment: 0,
        url_category: 0, database: 0, total: 0,
      };
    }
    if (bypassedBy) {
      riskAssessment.available_signals.machine_learning = "Bypassed";
    }
    const modelEnsemble = silentPrior.kind === "safe" || ownSite || isVietnameseGovernmentDomain
      || sourceMatch.record?.label === "Benign"
      ? { prediction: "legitimate", probability: 0, risk_level: "LOW" }
      : bypassedBy
      ? { prediction: "legitimate", probability: 0, risk_level: "LOW" }
      : riskAssessment.official_domain_adjusted
        ? {
          prediction: modelAssessment.prediction,
          probability: modelAssessment.probability,
          risk_level: modelAssessment.risk_level,
        }
        : rawEnsemble;

    return {
      url,
      ...modelAssessment,
      risk_score: riskAssessment.risk_score,
      risk_score_components: riskAssessment.risk_score_components,
      risk_level: riskAssessment.risk_level,
      risk_theme: riskAssessment.risk_theme,
      verdict: riskAssessment.verdict,
      reasons: riskAssessment.reasons,
      recommendations: riskAssessment.recommendations,
      available_signals: riskAssessment.available_signals,
      database_match: sourceMatch,
      url_category: urlCategory,
      direct_database_verdict: sourceMatch.matched ? {
        label: sourceMatch.record?.label || "Phishing",
        record: sourceMatch.record,
      } : null,
      model_ensemble: modelEnsemble,
      model_consensus_bypassed: Boolean(bypassedBy),
      model_consensus_bypass_reason: bypassedBy,
      asset_gate_safe_override: assetGateOverride,
      brand_impersonation: impersonatedBrand,
      company_authenticity: companyAuthenticity,
      easter_egg: ownSite,
      verification_stages: {
        database: sourceMatch.matched ? "matched" : "checked_no_match",
        machine_learning: bypassedBy ? "bypassed" : "evaluated",
      },
      features,
      explanations: explainFeatures(features),
      disclaimer: riskAssessment.disclaimer,
    };
  }

  const api = {
    analyzeCompanyAuthenticity,
    assessUrl,
    classifyUrl,
    detectBrandImpersonation,
    extractFeatures,
    getPhishingExamples,
    isSafeWebUrl,
    predict,
    setDatabaseRecords,
    setModelData,
    validateUrl,
  };
  root.SafewebBrowserModel = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);