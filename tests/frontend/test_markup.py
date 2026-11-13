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
    for name in ("index.html", "assessment.html", "results.html"):
        page = Elements()
        page.feed((ROOT / name).read_text())
        for tag, attrs in page.elements:
            assert not any(key.lower().startswith("on") for key in attrs)
            if tag == "script":
                assert attrs.get("type") == "module"
                assert attrs.get("src", "").startswith("assets/js/")
            if tag == "link" and attrs.get("rel") == "stylesheet":
                assert attrs.get("href", "").startswith("assets/css/")
