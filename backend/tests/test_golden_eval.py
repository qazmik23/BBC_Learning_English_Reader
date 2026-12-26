import json
from pathlib import Path

from backend.llm import EntityItem, PhraseItem, _fuzzy_match_in_chunk
from backend.parser import (
    chunk_text,
    match_phrase_in_vocab,
    normalize_text,
    segment_text,
)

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


def test_match_phrase_in_vocab_prefix_and_similarity() -> None:
    vocab_phrases = [
        {"term": "how do i get to", "lemma": "how do i get to", "translation": "как добраться"}
    ]
    matched = match_phrase_in_vocab("how do I get there", vocab_phrases)
    assert matched is not None
    assert matched["translation"] == "как добраться"


def test_segment_text_entities_respect_phrase_priority() -> None:
    text = "Austria lost the Second World War and wanted to get out of there."
    phrases = [PhraseItem(phrase="get out of", lemma="get out of")]
    entities = [
        EntityItem(text="Austria", category="GEO", ru_label="Австрия"),
        EntityItem(text="Second World War", category="EVENT", ru_label="Вторая мировая война"),
        # Overlapping with 'get out of' -> must be ignored in favor of phrase
        EntityItem(text="out of there", category="GEO", ru_label="оттуда"),
    ]
    segs = segment_text(text, phrases=phrases, entities=entities)
    entity_segs = [s for s in segs if s.type == "entity"]
    assert [e.text for e in entity_segs] == ["Austria", "Second World War"]
    assert entity_segs[0].entity_category == "GEO"
    assert entity_segs[0].ru_label == "Австрия"
    assert any(s.type == "phrase" and s.text == "get out of" for s in segs)
