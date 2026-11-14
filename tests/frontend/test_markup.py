"""Privacy regressions for the browser's no-JavaScript/initial-loading path."""
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "frontend"


class Elements(HTMLParser):
    def __init__(self):
        super().__init__()
        self.elements = []

    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))


def test_native_form_never_serializes_financial_fields_in_a_get_url():
    page = Elements()
    page.feed((ROOT / "assessment.html").read_text())
    form = next(attrs for tag, attrs in page.elements
                if tag == "form" and attrs.get("id") == "assessment-form")
    assert form.get("method", "get").lower() == "post"
    assert form.get("action") == "assessment.html"
    submit = next(attrs for tag, attrs in page.elements
                  if tag == "button" and attrs.get("id") == "submit-assessment")
    assert "disabled" in submit
    assert any(tag == "noscript" for tag, _ in page.elements)


def test_pages_load_only_local_scripts_and_styles_without_inline_event_handlers():
    for name in ("index.html", "assessment.html", "results.html", "stability.html", "explore.html"):
        page = Elements()
        page.feed((ROOT / name).read_text())
        for tag, attrs in page.elements:
            assert not any(key.lower().startswith("on") for key in attrs)
            if tag == "script":
                assert attrs.get("type") == "module"
                assert attrs.get("src", "").startswith("assets/js/")
            if tag == "link" and attrs.get("rel") == "stylesheet":
                assert attrs.get("href", "").startswith("assets/css/")


def test_lab_native_form_keeps_hypothetical_values_out_of_get_urls():
    page = Elements()
    page.feed((ROOT / "stability.html").read_text())
    by_id = {attrs["id"]: (tag, attrs) for tag, attrs in page.elements if "id" in attrs}
    form = by_id["scenario-form"][1]
    assert form.get("method", "get").lower() == "post"
    assert form.get("action") == "stability.html"
    assert "disabled" in by_id["compare-scenario"][1]
    assert "disabled" in by_id["scenario-dti"][1]
    assert any(tag == "noscript" for tag, _ in page.elements)
    labels = {attrs.get("for") for tag, attrs in page.elements if tag == "label"}
    for field in ("scenario-loan_amnt", "scenario-annual_inc", "scenario-dti", "scenario-debt-mode"):
        assert field in labels
        descriptions = by_id[field][1].get("aria-describedby", "").split()
        error = "error-scenario-debtMode" if field == "scenario-debt-mode" else "error-" + field
        assert error in descriptions
        assert by_id[error][1].get("class") == "field-error"
        for reference in descriptions:
            assert reference in by_id
    announcement = by_id["comparison-announcement"][1]
    assert announcement.get("role") == "status"
    assert announcement.get("aria-live") == "polite"
    assert by_id["scenario-errors"][1].get("tabindex") == "-1"
    assert by_id["comparison-content"][1].get("tabindex") == "-1"


def test_navigation_links_only_to_the_five_implemented_pages():
    expected = {"index.html", "assessment.html", "results.html", "stability.html", "explore.html"}
    for name in expected:
        page = Elements()
        page.feed((ROOT / name).read_text())
        navigation = [attrs for tag, attrs in page.elements
                      if tag == "a" and "data-page-link" in attrs]
        assert {attrs.get("href") for attrs in navigation} == expected
        assert len(navigation) == 5
        current = [attrs for attrs in navigation if attrs.get("aria-current") == "page"]
        assert len(current) == 1
        assert current[0].get("href") == name


def test_evidence_page_has_accessible_recovery_and_no_financial_form_or_future_controls():
    page = Elements()
    source = (ROOT / "explore.html").read_text()
    page.feed(source)
    by_id = {attrs["id"]: (tag, attrs) for tag, attrs in page.elements if "id" in attrs}
    assert not any(tag == "form" for tag, _ in page.elements)
    assert any(tag == "noscript" for tag, _ in page.elements)
    assert by_id["evidence-error"][1].get("role") == "alert"
    assert by_id["evidence-error"][1].get("tabindex") == "-1"
    assert by_id["evidence-announcement"][1].get("aria-live") == "polite"
    assert by_id["refresh-evidence"][0] == "button"
    assert "disabled" in by_id["refresh-evidence"][1]
    assert by_id["evidence-correct-inputs"][1].get("href") == "assessment.html"
    assert "report.html" not in source
