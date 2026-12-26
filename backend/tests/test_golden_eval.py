import json
from pathlib import Path

from backend.llm import PhraseItem, _fuzzy_match_in_chunk
from backend.parser import chunk_text, normalize_text, segment_text

GOLDEN_PATH = Path(__file__).parent / "golden" / "arnold_success_01.json"


def _load_golden() -> dict:
    return json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))


def test_normalize_text_replaces_smart_quotes() -> None:
    raw = "That’s a given. “Hello” — said ‘Arnold’."
    normalized = normalize_text(raw)
    assert normalized == "That's a given. \"Hello\" — said 'Arnold'."


def test_chunk_text_respects_size_bounds() -> None:
    golden = _load_golden()
    normalized = normalize_text(golden["text"])
    chunks = chunk_text(normalized, min_len=150, max_len=300)

    assert len(chunks) >= 3
    assert " ".join(chunks) == normalized or "".join(chunks).replace(" ", "") == normalized.replace(" ", "")
    # All chunks except possibly the final tail should be <= 300 chars.
    for chunk in chunks[:-1]:
        assert 100 <= len(chunk) <= 300


def test_phrase_segmentation_preserves_lemma_and_exact_match() -> None:
    text = "That's a given, you're gonna grew up."
    phrases = [
        PhraseItem(
            phrase="That's a given",
            lemma="that is a given",
        ),
        PhraseItem(
            phrase="grew up",
            lemma="grow up",
        ),
    ]

    segs = segment_text(text, phrases=phrases)
    phrase_texts = [s.text for s in segs if s.type == "phrase"]
    assert phrase_texts == ["That's a given", "grew up"]

    grew_seg = next(s for s in segs if s.text == "grew up")
    assert grew_seg.lemma == "grow up"
    assert grew_seg.translation is None


def test_fuzzy_match_in_chunk_handles_minor_typo() -> None:
    chunk = "I want noting but the best for my family."
    matched = _fuzzy_match_in_chunk("nothing but the best", chunk)
    assert matched == "noting but the best"

    no_match = _fuzzy_match_in_chunk("completely unrelated phrase", chunk)
    assert no_match is None
