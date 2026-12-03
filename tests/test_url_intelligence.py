from src.url_intelligence import (
    analyze_company_authenticity,
    classify_url,
    detect_brand_impersonation,
)


def test_classify_url_identifies_hosting_category_and_brand() -> None:
    result = classify_url("https://vietcombank-login.github.io/verify")

    assert result["category_id"] == "banking_finance"
    assert result["provider"] == "GitHub Pages"
    assert result["brand"] == "Vietcombank"


def test_classify_url_uses_dataset_brand_and_general_fallback() -> None:
    result = classify_url("https://notice.example/path", impersonated_brand="Shopee")

    assert result["category_id"] == "general"
    assert result["brand"] == "Shopee"
    assert result["provider"] == "Custom domain"


def test_brand_lookalikes_detect_typos_and_confusable_characters() -> None:
    for url, expected_brand in (
        ("https://faceboook.com", "Facebook"),
        ("https://gooogle.com", "Google"),
        ("https://vietc0mbank.com", "Vietcombank"),
        ("https://paypa1.com", "PayPal"),
        ("https://rnicrosoft.com", "Microsoft"),
    ):
        assert detect_brand_impersonation(url) == expected_brand


def test_brand_lookalikes_allow_official_hosts_and_unrelated_domains() -> None:
    for url in (
        "https://www.facebook.com",
        "https://www.vietcombank.com.vn",
        "https://www.divineskins.gg",
        "https://jerryishere.github.io/safeweb",
    ):
        assert detect_brand_impersonation(url) is None


def test_github_pages_hosting_suffix_is_not_a_github_lookalike() -> None:
    assert detect_brand_impersonation("https://jerryishere.github.io/safeweb") is None
    assert detect_brand_impersonation("https://vietcombank-login.github.io/verify") == "Vietcombank"


def test_classification_exposes_lookalike_brand_hint() -> None:
    assert classify_url("https://faceboook.com")["brand"] == "Facebook"


def test_fake_company_hyphenated_and_subdomain_spoofs_are_detected() -> None:
    for url, expected_brand, expected_spoof in (
        ("http://micros0ft-career-portal.xyz/login", "Microsoft", "typosquat_homoglyph"),
        ("https://paypa1-company-verify.top/auth", "PayPal", "typosquat_homoglyph"),
        ("https://apple.support-verify-account.com", "Apple", "subdomain_spoof"),
        ("https://microsoft-careers-portal.com/apply", "Microsoft", "combo_squatting"),
    ):
        assert detect_brand_impersonation(url) == expected_brand
        auth = analyze_company_authenticity(url)
        assert auth["status"] == "impersonation_detected"
        assert auth["brand"] == expected_brand
        assert auth["spoof_type"] == expected_spoof


def test_domains_ending_in_t_dot_com_are_not_misclassified_as_shorteners() -> None:
    ms = classify_url("https://www.microsoft.com", impersonated_brand="Microsoft")
    assert ms["category_id"] == "general"
    assert ms["brand"] == "Microsoft"

    spoof = classify_url("https://apple.support-verify-account.com")
    assert spoof["category_id"] == "general"
    assert spoof["brand"] == "Apple"

    short = classify_url("https://t.co/xyz123")
    assert short["category_id"] == "url_shortener"
