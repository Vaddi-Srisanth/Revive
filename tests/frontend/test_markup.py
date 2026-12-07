"""Privacy regressions for the browser's no-JavaScript/initial-loading path."""
import re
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
    for name in ("index.html", "assessment.html", "results.html", "stability.html", "explore.html", "report.html"):
        page = Elements()
        page.feed((ROOT / name).read_text())
        for tag, attrs in page.elements:
            assert not any(key.lower().startswith("on") for key in attrs)
            if tag == "script":
                assert attrs.get("type") == "module"
                assert attrs.get("src", "").startswith("assets/js/")
            if tag == "link" and attrs.get("rel") == "stylesheet":
                assert attrs.get("href", "").startswith("assets/css/")


def test_page_and_worker_module_imports_resolve_after_file_renames():
    """A working entry script must not hide a broken imported or worker module."""
    pending = []
    for path in ROOT.glob("*.html"):
        page = Elements()
        page.feed(path.read_text())
        pending.extend(ROOT / attrs["src"] for tag, attrs in page.elements if tag == "script")
    visited = set()
    while pending:
        module = pending.pop().resolve()
        assert module.is_relative_to(ROOT / "assets" / "js")
        assert module.is_file(), f"Missing frontend module: {module.name}"
        if module in visited:
            continue
        visited.add(module)
        source = module.read_text()
        references = re.findall(r"^\s*import\s+(?:[^'\";\n]*?\bfrom\s*)?['\"]([^'\"]+)['\"]", source, re.MULTILINE)
        references += re.findall(r"new URL\(['\"]([^'\"]+)['\"],\s*import\.meta\.url\)", source)
        for reference in references:
            assert reference.startswith("./"), f"Unexpected external module: {reference}"
            pending.append(module.parent / reference)
    assert visited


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


def test_navigation_links_only_to_the_six_implemented_pages():
    expected = {"index.html", "assessment.html", "results.html", "stability.html", "explore.html", "report.html"}
    for name in expected:
        page = Elements()
        page.feed((ROOT / name).read_text())
        navigation = [attrs for tag, attrs in page.elements
                      if tag == "a" and "data-page-link" in attrs]
        assert {attrs.get("href") for attrs in navigation} == expected
        assert len(navigation) == 6
        current = [attrs for attrs in navigation if attrs.get("aria-current") == "page"]
        assert len(current) == 1
        assert current[0].get("href") == name


def test_evidence_page_preserves_accessible_evidence_recovery_alongside_bounded_comparisons():
    page = Elements()
    source = (ROOT / "explore.html").read_text()
    page.feed(source)
    by_id = {attrs["id"]: (tag, attrs) for tag, attrs in page.elements if "id" in attrs}
    assert any(tag == "noscript" for tag, _ in page.elements)
    assert by_id["evidence-error"][1].get("role") == "alert"
    assert by_id["evidence-error"][1].get("tabindex") == "-1"
    assert by_id["evidence-announcement"][1].get("aria-live") == "polite"
    assert by_id["refresh-evidence"][0] == "button"
    assert "disabled" in by_id["refresh-evidence"][1]
    assert by_id["evidence-correct-inputs"][1].get("href") == "assessment.html"
    assert by_id["responsible-alternatives"][0] == "section"


def test_alternatives_form_requires_a_declared_need_and_never_serializes_it_in_a_get_url():
    page = Elements()
    page.feed((ROOT / "explore.html").read_text())
    by_id = {attrs["id"]: (tag, attrs) for tag, attrs in page.elements if "id" in attrs}
    form = by_id["alternatives-form"][1]
    assert form.get("method", "get").lower() == "post"
    assert form.get("action") == "explore.html"
    assert form.get("autocomplete") == "off"
    assert "disabled" in by_id["compare-alternatives"][1]
    minimum = by_id["minimum-financing-need"][1]
    assert minimum.get("type") == "number"
    assert minimum.get("name") == "minimum_financing_need_usd"
    assert "required" in minimum
    assert not minimum.get("value")
    assert float(minimum["min"]) > 0
    labels = {attrs.get("for") for tag, attrs in page.elements if tag == "label"}
    assert "minimum-financing-need" in labels
    for description in minimum.get("aria-describedby", "").split():
        assert description in by_id
    assert "error-minimum-financing-need" in minimum["aria-describedby"].split()
    assert by_id["alternatives-errors"][1].get("role") == "alert"
    assert by_id["alternatives-errors"][1].get("tabindex") == "-1"
    assert by_id["alternatives-announcement"][1].get("aria-live") == "polite"
    scripts = [attrs.get("src") for tag, attrs in page.elements if tag == "script"]
    assert scripts == ["assets/js/evidence.js"]


def test_report_has_local_print_style_and_disabled_native_action_until_verified():
    page = Elements()
    page.feed((ROOT / "report.html").read_text())
    by_id = {attrs["id"]: (tag, attrs) for tag, attrs in page.elements if "id" in attrs}
    assert not any(tag == "form" for tag, _ in page.elements)
    assert any(tag == "noscript" for tag, _ in page.elements)
    print_links = [attrs for tag, attrs in page.elements
                   if tag == "link" and attrs.get("media") == "print"]
    assert len(print_links) == 1
    assert print_links[0].get("href") == "assets/css/print.css"
    assert (ROOT / print_links[0]["href"]).is_file()
    assert by_id["print-report"][0] == "button"
    assert by_id["print-report"][1].get("type") == "button"
    assert "disabled" in by_id["print-report"][1]
    assert by_id["report-error"][1].get("role") == "alert"
    assert by_id["report-error"][1].get("tabindex") == "-1"
    assert by_id["report-announcement"][1].get("aria-live") == "polite"
    assert by_id["report-document"][0] == "article"
    assert "hidden" in by_id["report-content"][1]
