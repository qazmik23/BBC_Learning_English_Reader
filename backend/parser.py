import json
import re
from dataclasses import dataclass
from typing import Literal

import httpx
import trafilatura
from wordfreq import zipf_frequency

from backend.db import get_vocab_map
from backend.llm import (
    FrequencyLevel,
    PhraseItem,
    extract_phrases_from_chunks,
    translate_phrases_batch,
)

SegmentType = Literal["text", "word", "phrase"]

STOP_WORDS: frozenset[str] = frozenset(
    {
        # Articles
        "a",
        "an",
        "the",
        # Basic prepositions
        "to",
        "on",
        "at",
        "in",
        "of",
        "for",
        "with",
        "by",
        "from",
        "into",
        "onto",
        "upon",
        "out",
        "up",
        "down",
        "over",
        "under",
        "about",
        "as",
        "through",
        "between",
        "among",
        "against",
        "during",
        "without",
        "within",
        "before",
        "after",
        # Conjunctions
        "and",
        "or",
        "but",
        "nor",
        "so",
        "yet",
        "if",
        "when",
        "while",
        "because",
        "although",
        "though",
        "since",
        "unless",
        "until",
        "that",
        "which",
        "who",
        "whom",
        "whose",
        "where",
        "what",
        "how",
        # Pronouns
        "i",
        "me",
        "my",
        "mine",
        "myself",
        "you",
        "your",
        "yours",
        "yourself",
        "yourselves",
        "he",
        "him",
        "his",
        "himself",
        "she",
        "her",
        "hers",
        "herself",
        "it",
        "its",
        "itself",
        "we",
        "us",
        "our",
        "ours",
        "ourselves",
        "they",
        "them",
        "their",
        "theirs",
        "themselves",
        "this",
        "these",
        "those",
        # Forms of "be"
        "be",
        "am",
        "is",
        "are",
        "was",
        "were",
        "been",
        "being",
    }
)

_TOKEN_RE = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)?|\d+|[^\w\s]+|\s+")
_WORD_RE = re.compile(r"^[A-Za-z]+(?:'[A-Za-z]+)?$")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+|\n+")


@dataclass
class Segment:
    text: str
    type: SegmentType
    frequency: FrequencyLevel | None = None
    in_vocab: bool = False
    translation: str | None = None
    lemma: str | None = None
    phrase_type: str | None = None
    context_sentence: str | None = None


def normalize_text(text: str) -> str:
    """Normalize typographic quotes, apostrophes, and non-breaking spaces."""
    replacements = {
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u00a0": " ",
    }
    for src, dst in replacements.items():
        text = text.replace(src, dst)
    return text


def chunk_text(text: str, min_len: int = 150, max_len: int = 300) -> list[str]:
    """Split text into ~150-300 char chunks along sentence or word boundaries."""
    cleaned = " ".join(text.split())
    if not cleaned:
        return []
    if len(cleaned) <= max_len:
        return [cleaned]

    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if s.strip()]
    chunks: list[str] = []
    current = ""

    for sentence in sentences:
        if len(sentence) > max_len:
            if current:
                chunks.append(current)
                current = ""
            # Split long sentence by words within [min_len, max_len].
            words = sentence.split(" ")
            part = ""
            for word in words:
                candidate = f"{part} {word}".strip() if part else word
                if len(candidate) <= max_len:
                    part = candidate
                else:
                    if part:
                        chunks.append(part)
                    part = word
            if part:
                current = part
            continue

        candidate = f"{current} {sentence}".strip() if current else sentence
        if len(candidate) <= max_len:
            current = candidate
            if len(current) >= min_len:
                chunks.append(current)
                current = ""
        else:
            if current:
                chunks.append(current)
            current = sentence

    if current:
        chunks.append(current)
    return chunks


def classify_zipf(zipf: float) -> FrequencyLevel:
    """Map wordfreq Zipf score to high / medium / low."""
    if zipf >= 5.0:
        return "high"
    if zipf >= 3.5:
        return "medium"
    return "low"


def fetch_article(url: str) -> tuple[str, str]:
    """Download an article URL and extract its title and clean body text."""
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        )
    }
    response = httpx.get(url, headers=headers, follow_redirects=True, timeout=20.0)
    response.raise_for_status()

    extracted_json = trafilatura.extract(
        response.text,
        url=url,
        output_format="json",
        include_comments=False,
        include_tables=False,
    )
    if not extracted_json:
        raise ValueError("Could not extract article text from the provided URL.")

    payload = json.loads(extracted_json)
    title = (payload.get("title") or "Untitled Article").strip()
    text = (payload.get("text") or "").strip()
    if not text:
        raise ValueError("Extracted article text is empty.")
    return title, text


def _split_preserving_delimiters(text: str) -> list[tuple[str, bool]]:
    """Split text into (chunk, is_sentence) pairs preserving exact whitespace."""
    parts: list[tuple[str, bool]] = []
    last_idx = 0
    for match in _SENTENCE_SPLIT_RE.finditer(text):
        sentence = text[last_idx : match.start()]
        if sentence:
            parts.append((sentence, True))
        parts.append((match.group(0), False))
        last_idx = match.end()
    tail = text[last_idx:]
    if tail:
        parts.append((tail, True))
    return parts


def _segment_gap(gap: str, context_sentence: str) -> list[Segment]:
    """Tokenize non-phrase text into words (with Zipf level) and plain text."""
    segments: list[Segment] = []
    for match in _TOKEN_RE.finditer(gap):
        token = match.group(0)
        if not _WORD_RE.match(token) or token.lower() in STOP_WORDS:
            segments.append(Segment(text=token, type="text"))
            continue

        freq = classify_zipf(zipf_frequency(token.lower(), "en"))
        segments.append(
            Segment(
                text=token,
                type="word",
                frequency=freq,
                context_sentence=context_sentence,
            )
        )
    return segments


def segment_text(
    text: str,
    phrases: list[PhraseItem],
    vocab_map: dict[str, dict] | None = None,
) -> list[Segment]:
    """Segment article text into phrases, words, and plain text with vocab status."""
    vocab_lookup = vocab_map or {}

    sorted_phrases = sorted(phrases, key=lambda p: len(p.phrase), reverse=True)
    phrase_patterns = [
        (
            re.compile(rf"(?<!\w){re.escape(p.phrase)}(?!\w)", re.IGNORECASE),
            p,
        )
        for p in sorted_phrases
    ]

    segments: list[Segment] = []
    for chunk, is_sentence in _split_preserving_delimiters(text):
        if not is_sentence:
            segments.append(Segment(text=chunk, type="text"))
            continue

        context_sentence = chunk.strip()
        occupied: list[tuple[int, int, PhraseItem]] = []
        for pattern, phrase_item in phrase_patterns:
            for match in pattern.finditer(chunk):
                start, end = match.span()
                if any(not (end <= s or start >= e) for s, e, _ in occupied):
                    continue
                occupied.append((start, end, phrase_item))

        occupied.sort(key=lambda item: item[0])

        cursor = 0
        for start, end, phrase_item in occupied:
            if start > cursor:
                segments.extend(_segment_gap(chunk[cursor:start], context_sentence))
            segments.append(
                Segment(
                    text=chunk[start:end],
                    type="phrase",
                    frequency=phrase_item.frequency,
                    translation=phrase_item.translation,
                    lemma=phrase_item.lemma,
                    phrase_type=phrase_item.phrase_type,
                    context_sentence=context_sentence,
                )
            )
            cursor = end

        if cursor < len(chunk):
            segments.extend(_segment_gap(chunk[cursor:], context_sentence))

    for seg in segments:
        if seg.type in ("word", "phrase"):
            row = vocab_lookup.get(seg.text.lower()) or (
                vocab_lookup.get(seg.lemma.lower()) if seg.lemma else None
            )
            if row:
                seg.in_vocab = True
                if row.get("translation"):
                    seg.translation = row.get("translation")

    return segments


def _enrich_with_vocab(segments: list[Segment]) -> None:
    """Batch-query Supabase for all candidate terms/lemmas and mark in_vocab."""
    terms: list[str] = []
    for seg in segments:
        if seg.type in ("word", "phrase"):
            terms.append(seg.text)
            if seg.lemma:
                terms.append(seg.lemma)

    vocab_map = get_vocab_map(terms)
    for seg in segments:
        if seg.type in ("word", "phrase"):
            row = vocab_map.get(seg.text.lower()) or (
                vocab_map.get(seg.lemma.lower()) if seg.lemma else None
            )
            if row:
                seg.in_vocab = True
                if row.get("translation"):
                    seg.translation = row.get("translation")


def parse_raw_text(
    text: str,
    topic: str = "custom-text",
) -> tuple[str, str, list[Segment]]:
    """Normalize, chunk, extract phrases via LLM, and segment raw text."""
    normalized = normalize_text(text.strip())
    if not normalized:
        raise ValueError("Article text cannot be empty.")

    chunks = chunk_text(normalized)
    phrases = extract_phrases_from_chunks(chunks)
    phrases = translate_phrases_batch(phrases, normalized)

    segments = segment_text(normalized, phrases)
    _enrich_with_vocab(segments)

    clean_topic = topic.strip() or "custom-text"
    return clean_topic, clean_topic, segments


def parse_article(url: str) -> tuple[str, str, list[Segment]]:
    """Fetch URL, normalize, chunk, extract phrases via LLM, and segment."""
    title, text = fetch_article(url)
    normalized = normalize_text(text)
    chunks = chunk_text(normalized)
    phrases = extract_phrases_from_chunks(chunks)
    phrases = translate_phrases_batch(phrases, normalized)

    segments = segment_text(normalized, phrases)
    _enrich_with_vocab(segments)
    return title, url, segments
