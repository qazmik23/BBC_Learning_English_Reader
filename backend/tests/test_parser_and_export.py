from fastapi.testclient import TestClient
from openpyxl import load_workbook

from backend.exporter import build_lexilize_xlsx
from backend.llm import PhraseItem
from backend.main import app
from backend.parser import classify_zipf, segment_text

client = TestClient(app)


def test_classify_zipf_thresholds() -> None:
    assert classify_zipf(5.5) == "high"
    assert classify_zipf(5.0) == "high"
    assert classify_zipf(4.2) == "medium"
    assert classify_zipf(3.5) == "medium"
    assert classify_zipf(3.49) == "low"


def test_segment_text_phrase_priority_stopwords_and_vocab() -> None:
    text = "The team decided to break the ice in a resilient way."
    phrases = [
        PhraseItem(
            phrase="break the ice",
            lemma="break the ice",
            phrase_type="Идиома",
            frequency="medium",
            translation="разрядить обстановку",
        )
    ]
    vocab_map = {
        "resilient": {
            "term": "resilient",
            "translation": "устойчивый",
        }
    }

    segments = segment_text(text, phrases=phrases, vocab_map=vocab_map)

    assert "".join(seg.text for seg in segments) == text

    phrase_segs = [s for s in segments if s.type == "phrase"]
    assert len(phrase_segs) == 1
    assert phrase_segs[0].text == "break the ice"
    assert phrase_segs[0].frequency == "medium"

    # Words inside the phrase should not be duplicated as separate word segments.
    word_texts = [s.text.lower() for s in segments if s.type == "word"]
    assert "break" not in word_texts
    assert "ice" not in word_texts

    # Stop words should remain plain text.
    assert "the" not in word_texts
    assert "to" not in word_texts
    assert "in" not in word_texts
    assert "a" not in word_texts

    resilient_seg = next(s for s in segments if s.text == "resilient")
    assert resilient_seg.in_vocab is True
    assert resilient_seg.translation == "устойчивый"


def test_build_lexilize_xlsx() -> None:
    stream = build_lexilize_xlsx(
        [
            {
                "term": "break the ice",
                "translation": "разрядить обстановку",
                "context_example": "He told a joke to break the ice.",
            }
        ]
    )
    wb = load_workbook(stream)
    ws = wb.active
    assert [cell.value for cell in ws[1]] == [
        "Word/Phrase",
        "Translation",
        "Context Example",
    ]
    assert [cell.value for cell in ws[2]] == [
        "break the ice",
        "разрядить обстановку",
        "He told a joke to break the ice.",
    ]


def test_translate_and_vocab_endpoints_mocked(monkeypatch) -> None:
    monkeypatch.setattr(
        "backend.main.translate_in_context",
        lambda term, ctx, provider="dictionary": "разрядить обстановку",
    )
    monkeypatch.setattr(
        "backend.main.upsert_vocab",
        lambda **kwargs: {
            "term": kwargs["term"].lower(),
            "translation": kwargs["translation"],
            "context_example": kwargs["context_example"],
            "source_url": kwargs["source_url"],
        },
    )

    tr_resp = client.post(
        "/api/translate",
        json={"term": "break the ice", "context_sentence": "To break the ice."},
    )
    assert tr_resp.status_code == 200
    assert tr_resp.json()["translation"] == "разрядить обстановку"

    vocab_resp = client.post(
        "/api/vocab",
        json={
            "term": "Break The Ice",
            "translation": "разрядить обстановку",
            "context_example": "To break the ice.",
            "source_url": "https://www.bbc.co.uk/learningenglish/sample",
            "examples": [
                {
                    "original_text": "He told a joke to break the ice.",
                    "translation": "Он пошутил, чтобы разрядить обстановку.",
                }
            ],
        },
    )
    assert vocab_resp.status_code == 200
    assert vocab_resp.json()["saved"]["term"] == "break the ice"


def test_fetch_url_endpoint_mocked(monkeypatch) -> None:
    monkeypatch.setattr(
        "backend.main.fetch_article",
        lambda url: ("Sample Title", "Clean article body."),
    )
    resp = client.post(
        "/api/fetch-url",
        json={"url": "https://www.bbc.co.uk/learningenglish/sample"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["title"] == "Sample Title"
    assert data["text"] == "Clean article body."
    assert data["source_url"] == "https://www.bbc.co.uk/learningenglish/sample"


def test_list_vocab_endpoint_mocked(monkeypatch) -> None:
    monkeypatch.setattr(
        "backend.main.list_vocab",
        lambda source_url=None: [
            {
                "id": 1,
                "term": "grew up",
                "lemma": "grow up",
                "phrase_type": "Фразовый глагол",
                "translation": "вырасти",
                "context_example": "I grew up after the war.",
                "source_url": "arnold_success_01",
                "created_at": "2026-12-26T00:00:00Z",
            }
        ],
    )
    resp = client.get("/api/vocab")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) == 1
    assert items[0]["term"] == "grew up"


def test_update_progress_endpoint_mocked(monkeypatch) -> None:
    monkeypatch.setattr(
        "backend.main.update_vocab_progress",
        lambda term, progress: {"term": term.lower(), "progress": progress},
    )
    resp = client.patch("/api/vocab/grew%20up/progress", json={"progress": 4})
    assert resp.status_code == 200
    assert resp.json()["updated"] == {"term": "grew up", "progress": 4}


def test_delete_vocab_endpoint_mocked(monkeypatch) -> None:
    monkeypatch.setattr("backend.main.delete_vocab", lambda term: True)
    resp = client.delete("/api/vocab/grew%20up")
    assert resp.status_code == 200
    assert resp.json() == {"deleted": True}


def test_articles_endpoints_mocked(monkeypatch) -> None:
    monkeypatch.setattr(
        "backend.main.list_parsed_articles",
        lambda: [
            {
                "id": 1,
                "source_url": "arnold_success_01",
                "title": "arnold_success_01",
                "created_at": "2026-12-26T00:00:00Z",
            }
        ],
    )
    monkeypatch.setattr("backend.main.delete_parsed_article", lambda source_url: True)

    list_resp = client.get("/api/articles")
    assert list_resp.status_code == 200
    assert len(list_resp.json()["items"]) == 1

    del_resp = client.delete("/api/articles", params={"source_url": "arnold_success_01"})
    assert del_resp.status_code == 200
    assert del_resp.json() == {"deleted": True}
