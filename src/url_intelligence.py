"""Deterministic category, hosting-provider, and brand hints for URLs."""

from __future__ import annotations

import re
from urllib.parse import urlsplit

import tldextract


_HOSTING_PROVIDERS = (
    ("github.io", "GitHub Pages"),
    ("appspot.com", "Google App Engine"),
    ("weebly.com", "Weebly"),
    ("blogspot.com", "Blogger / Blogspot"),
    ("wordpress.com", "WordPress.com"),
    ("wixsite.com", "Wix"),
    ("netlify.app", "Netlify"),
    ("vercel.app", "Vercel"),
    ("pages.dev", "Cloudflare Pages"),
    ("workers.dev", "Cloudflare Workers"),
    ("web.app", "Firebase Hosting"),
)

_BRANDS = (
    ("vietcombank", "Vietcombank", ("vietcombank.com.vn", "vietcombank.vn")),
    ("vietinbank", "VietinBank", ("vietinbank.vn", "vietinbank.com.vn")),
    ("bidv", "BIDV", ("bidv.com.vn", "bidv.vn")),
    ("vpbank", "VPBank", ("vpbank.com.vn", "vpbank.vn")),
    ("sacombank", "Sacombank", ("sacombank.com.vn", "sacombank.vn")),
    ("techcombank", "Techcombank", ("techcombank.com.vn", "techcombank.vn")),
    ("agribank", "Agribank", ("agribank.com.vn", "agribank.vn")),
    ("mbbank", "MB Bank", ("mbbank.com.vn", "mbbank.vn")),
    ("tpbank", "TPBank", ("tpb.vn", "tpbank.com.vn")),
    ("acb", "ACB", ("acb.com.vn", "acb.vn", "acb.com")),
    ("vnpay", "VNPAY", ("vnpay.vn",)),
    ("zalopay", "ZaloPay", ("zalopay.vn",)),
    ("viettel", "Viettel", ("viettel.com.vn", "viettel.vn", "viettelpost.com.vn")),
    ("vnpt", "VNPT", ("vnpt.com.vn", "vnpt.vn")),
    ("fpt", "FPT", ("fpt.com", "fpt.vn", "fpt.com.vn", "fptshop.com.vn")),
    ("giaohangnhanh", "GiaoHangNhanh", ("ghn.vn", "giaohangnhanh.vn")),
    ("vietnamairlines", "Vietnam Airlines", ("vietnamairlines.com",)),
    ("paypal", "PayPal", ("paypal.com", "paypalobjects.com")),
    ("microsoft", "Microsoft", ("microsoft.com", "microsoftonline.com")),
    ("facebook", "Facebook", ("facebook.com", "fb.com")),
    ("google", "Google", ("google.com", "google.vn")),
    ("instagram", "Instagram", ("instagram.com",)),
    ("whatsapp", "WhatsApp", ("whatsapp.com",)),
    ("shopee", "Shopee", ("shopee.vn", "shopee.com")),
    ("lazada", "Lazada", ("lazada.vn", "lazada.com")),
    ("tiki", "Tiki", ("tiki.vn",)),
    ("amazon", "Amazon", ("amazon.com",)),
    ("steam", "Steam", ("steampowered.com", "steamcommunity.com")),
    ("roblox", "Roblox", ("roblox.com",)),
    ("apple", "Apple", ("apple.com", "icloud.com")),
    ("github", "GitHub", ("github.com", "github.io")),
    ("linkedin", "LinkedIn", ("linkedin.com",)),
    ("netflix", "Netflix", ("netflix.com",)),
    ("binance", "Binance", ("binance.com",)),
    ("telegram", "Telegram", ("telegram.org", "t.me")),
    ("dhl", "DHL", ("dhl.com", "dhl.com.vn")),
    ("fedex", "FedEx", ("fedex.com",)),
    ("adobe", "Adobe", ("adobe.com",)),
    ("stripe", "Stripe", ("stripe.com",)),
    ("garena", "Garena", ("garena.com", "garena.vn")),
    ("momo", "MoMo", ("momo.vn",)),
    ("zalo", "Zalo", ("zalo.me", "zalo.vn")),
    ("tiktok", "TikTok", ("tiktok.com",)),
)

_SHORTENER_DOMAINS = (
    "bit.ly",
    "t.co",
    "tinyurl.com",
    "cutt.ly",
    "is.gd",
    "rebrand.ly",
    "ow.ly",
    "shorturl.at",
    "rb.gy",
    "lnkd.in",
)

_COMBO_LURES = frozenset({
    "login", "signin", "verify", "verification", "support", "security",
    "secure", "account", "portal", "career", "careers", "hr", "recruit",
    "jobs", "auth", "update", "billing", "pay", "payment", "bank",
    "banking", "vn", "official", "help", "center", "check", "online",
    "app", "web", "service", "services", "shop", "seller", "store",
    "mail", "cloud", "id",
})

_DOMAIN_PARSER = tldextract.TLDExtract(suffix_list_urls=())
_CATEGORY_RULES = (
    ("gambling", "Cá cược / Cờ bạc / Gambling & Betting", ("casino", "gambling", "betting", "lottery", "slot", "kubet", "789bet", "bong88", "xoso", "lode")),
    ("gaming", "Trò chơi trực tuyến / Online Gaming", ("muonline", "volam", "volamtruyenky", "gunny", "sro", "game", "gaming", "steam")),
    ("crypto_wallet", "Ví điện tử & Tiền mã hóa / Crypto & E-Wallet", ("crypto", "bitcoin", "ethereum", "wallet", "metamask", "binance", "coinbase", "momo", "zalopay", "vnpay")),
    ("banking_finance", "Ngân hàng & Tài chính / Banking & Finance", ("bank", "banking", "vietcombank", "vietinbank", "bidv", "vpbank", "sacombank", "techcombank", "agribank", "mbbank", "tpbank", "acb", "paypal")),
    ("social_messaging", "Mạng xã hội & Nhắn tin / Social & Messaging", ("facebook", "instagram", "whatsapp", "zalo", "messenger", "tiktok", "telegram", "social")),
    ("e_commerce", "Thương mại điện tử / E-Commerce", ("shopee", "lazada", "tiki", "amazon", "ecommerce", "shopping", "checkout", "cart")),
    ("cloud_hosting", "Dịch vụ Đám mây & Lưu trữ / Cloud & Hosting", ("github", "appspot", "weebly", "blogspot", "wordpress", "netlify", "vercel", "cloudflare", "hosting", "drive", "dropbox")),
    ("news_media", "Tin tức & Giải trí / News & Media", ("news", "media", "youtube", "netflix", "spotify", "movie", "stream")),
    ("url_shortener", "Công cụ Rút gọn Link / URL Shortener", ("tinyurl", "shorturl", "url-short")),
)


def _normalized_brand_text(value: str) -> str:
    normalized = (
        value.lower()
        .replace("0", "o")
        .replace("1", "l")
        .replace("rn", "m")
        .replace("vv", "w")
    )
    return re.sub(r"[^a-z0-9]", "", normalized)


def _edit_distance(left: str, right: str, limit: int) -> int:
    if abs(len(left) - len(right)) > limit:
        return limit + 1
    previous = list(range(len(right) + 1))
    for row, left_character in enumerate(left, start=1):
        current = [row]
        for column, right_character in enumerate(right, start=1):
            current.append(min(
                current[-1] + 1,
                previous[column] + 1,
                previous[column - 1] + (left_character != right_character),
            ))
        if min(current) > limit:
            return limit + 1
        previous = current
    return previous[-1]


def _official_brand_for_hostname(hostname: str) -> tuple[str, str, tuple[str, ...]] | None:
    clean = hostname.lower().rstrip(".")
    for _, display_name, official_domains in _BRANDS:
        for domain in official_domains:
            if clean == domain or clean.endswith(f".{domain}"):
                return display_name, domain, official_domains
    return None


def analyze_company_authenticity(url: str) -> dict[str, object]:
    """Inspect a URL or hostname for official brand ownership vs. fake-company spoofing."""
    parts = urlsplit(url if "://" in url else f"https://{url}")
    hostname = (parts.hostname or "").lower().rstrip(".").removeprefix("www.")
    if not hostname:
        return {
            "status": "unverified_domain",
            "brand": None,
            "entered_host": "",
            "registrable_domain": "",
            "official_domains": [],
            "spoof_type": None,
            "matched_token": None,
        }
    extracted = _DOMAIN_PARSER(hostname)
    registered_domain = extracted.top_domain_under_public_suffix or hostname
    raw_domain_label = extracted.domain or hostname
    normalized_label = _normalized_brand_text(raw_domain_label)
    split_domain_tokens = [token for token in re.split(r"[-_]", raw_domain_label) if token] if re.search(r"[-_]", raw_domain_label) else []
    subdomain_labels = [sub for sub in (extracted.subdomain or "").split(".") if sub]

    for brand, display_name, official_domains in _BRANDS:
        if any(
            registered_domain == domain or hostname == domain or hostname.endswith(f".{domain}")
            for domain in official_domains
        ):
            continue
        normalized_brand = _normalized_brand_text(brand)
        raw_alpha_brand = re.sub(r"[^a-z0-9]", "", brand.lower())
        full_limit = 0 if len(normalized_brand) <= 3 else (1 if len(normalized_brand) < 6 else 2)

        if normalized_label and _edit_distance(normalized_label, normalized_brand, full_limit) <= full_limit:
            spoof_type = "combo_squatting" if re.search(r"[-_]", raw_domain_label) else "typosquat_homoglyph"
            return {
                "status": "impersonation_detected",
                "brand": display_name,
                "entered_host": hostname,
                "registrable_domain": registered_domain,
                "official_domains": list(official_domains),
                "spoof_type": spoof_type,
                "matched_token": raw_domain_label,
            }

        for part in split_domain_tokens:
            norm_part = _normalized_brand_text(part)
            if not norm_part:
                continue
            if norm_part == normalized_brand or (
                len(normalized_brand) >= 6
                and len(norm_part) >= 5
                and _edit_distance(norm_part, normalized_brand, 1) <= 1
            ):
                spoof_type = "combo_squatting" if part.lower() == raw_alpha_brand else "typosquat_homoglyph"
                return {
                    "status": "impersonation_detected",
                    "brand": display_name,
                    "entered_host": hostname,
                    "registrable_domain": registered_domain,
                    "official_domains": list(official_domains),
                    "spoof_type": spoof_type,
                    "matched_token": part,
                }

        if len(normalized_brand) >= 4 and len(normalized_label) > len(normalized_brand):
            if normalized_label.startswith(normalized_brand):
                remainder = normalized_label[len(normalized_brand):]
                if remainder in _COMBO_LURES:
                    return {
                        "status": "impersonation_detected",
                        "brand": display_name,
                        "entered_host": hostname,
                        "registrable_domain": registered_domain,
                        "official_domains": list(official_domains),
                        "spoof_type": "combo_squatting",
                        "matched_token": raw_domain_label,
                    }
            if normalized_label.endswith(normalized_brand):
                remainder = normalized_label[:-len(normalized_brand)]
                if remainder in _COMBO_LURES:
                    return {
                        "status": "impersonation_detected",
                        "brand": display_name,
                        "entered_host": hostname,
                        "registrable_domain": registered_domain,
                        "official_domains": list(official_domains),
                        "spoof_type": "combo_squatting",
                        "matched_token": raw_domain_label,
                    }

        for sub_label in subdomain_labels:
            candidates = [sub_label, *(t for t in re.split(r"[-_]", sub_label) if t)]
            for candidate in candidates:
                norm_candidate = _normalized_brand_text(candidate)
                if not norm_candidate:
                    continue
                if norm_candidate == normalized_brand or (
                    len(normalized_brand) >= 6
                    and len(norm_candidate) >= 5
                    and _edit_distance(norm_candidate, normalized_brand, 1) <= 1
                ):
                    return {
                        "status": "impersonation_detected",
                        "brand": display_name,
                        "entered_host": hostname,
                        "registrable_domain": registered_domain,
                        "official_domains": list(official_domains),
                        "spoof_type": "subdomain_spoof",
                        "matched_token": candidate,
                    }

    official = _official_brand_for_hostname(hostname)
    if official and not (hostname.endswith(".github.io") and hostname != "github.io"):
        brand_name, matched_domain, domains = official
        return {
            "status": "verified_official",
            "brand": brand_name,
            "entered_host": hostname,
            "registrable_domain": registered_domain,
            "official_domains": list(domains),
            "spoof_type": None,
            "matched_token": matched_domain,
        }

    return {
        "status": "unverified_domain",
        "brand": None,
        "entered_host": hostname,
        "registrable_domain": registered_domain,
        "official_domains": [],
        "spoof_type": "idn_punycode" if "xn--" in hostname else None,
        "matched_token": None,
    }


def detect_brand_impersonation(url: str) -> str | None:
    """Return the likely copied brand when the registered domain is not official."""
    authenticity = analyze_company_authenticity(url)
    if authenticity["status"] == "impersonation_detected":
        return str(authenticity["brand"])
    return None


def classify_url(
    url: str,
    *,
    scenario: str = "",
    impersonated_brand: str = "",
) -> dict[str, str]:
    """Return a rule-based category and recognizable platform/brand hints."""
    parts = urlsplit(url if "://" in url else f"https://{url}")
    hostname = (parts.hostname or "").lower().rstrip(".")
    clean_hostname = hostname.removeprefix("www.")
    searchable = f"{hostname} {parts.path} {parts.query}".lower()
    category_id = "general"
    category = "Trang Web Tổng hợp / General Website"
    if any(clean_hostname == domain or clean_hostname.endswith(f".{domain}") for domain in _SHORTENER_DOMAINS):
        category_id = "url_shortener"
        category = "Công cụ Rút gọn Link / URL Shortener"
    else:
        for candidate, label, terms in _CATEGORY_RULES:
            if any(term in searchable for term in terms):
                category_id, category = candidate, label
                break
    if category_id == "general" and scenario:
        scenario_text = scenario.lower().replace("_", " ")
        for candidate, label, terms in _CATEGORY_RULES:
            if any(term in scenario_text for term in terms):
                category_id, category = candidate, label
                break

    provider = next(
        (name for suffix, name in _HOSTING_PROVIDERS if hostname == suffix or hostname.endswith(f".{suffix}")),
        "Custom domain",
    )
    explicit_brand = impersonated_brand.strip() if isinstance(impersonated_brand, str) else ""
    if explicit_brand == "No known brand signature":
        explicit_brand = ""
    official = _official_brand_for_hostname(clean_hostname)
    brand = (
        explicit_brand
        or detect_brand_impersonation(url)
        or (official[0] if official else "")
        or next((name for token, name, _ in _BRANDS if len(token) >= 4 and token in clean_hostname), "")
        or "No known brand signature"
    )
    return {
        "category_id": category_id,
        "category": category,
        "provider": provider,
        "brand": brand,
    }