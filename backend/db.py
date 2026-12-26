from functools import lru_cache
from typing import Any

from supabase import Client, create_client

from backend.config import get_settings

VOCAB_TABLE = "vocabulary"
EXAMPLES_TABLE = "vocabulary_examples"
ARTICLES_TABLE = "parsed_articles"


@lru_cache
def get_supabase_client() -> Client:
    """Create and cache a Supabase client using configured credentials."""
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_key:
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_KEY must be set in .env to access Supabase."
        )
    return create_client(settings.supabase_url, settings.supabase_key)


def check_db_connection() -> bool:
    """Verify Supabase connectivity by querying a single row from vocabulary."""
    client = get_supabase_client()
    client.table(VOCAB_TABLE).select("id").limit(1).execute()
    return True


def get_vocab_map(terms: list[str]) -> dict[str, dict[str, Any]]:
    """Fetch saved vocabulary rows matching any term or lemma (case-insensitive)."""
    normalized = sorted({t.strip().lower() for t in terms if t.strip()})
    if not normalized:
        return {}

    client = get_supabase_client()
    result: dict[str, dict[str, Any]] = {}
    chunk_size = 150
    select_cols = "id, term, lemma, phrase_type, translation, context_example, source_url, created_at"
    for i in range(0, len(normalized), chunk_size):
        chunk = normalized[i : i + chunk_size]
        by_term = (
            client.table(VOCAB_TABLE)
            .select(select_cols)
            .in_("term", chunk)
            .execute()
        )
        for row in by_term.data or []:
            term_key = str(row["term"]).strip().lower()
            result[term_key] = row
            if row.get("lemma"):
                result.setdefault(str(row["lemma"]).strip().lower(), row)

        by_lemma = (
            client.table(VOCAB_TABLE)
            .select(select_cols)
            .in_("lemma", chunk)
            .execute()
        )
        for row in by_lemma.data or []:
            term_key = str(row["term"]).strip().lower()
            result.setdefault(term_key, row)
            if row.get("lemma"):
                result.setdefault(str(row["lemma"]).strip().lower(), row)
    return result


def upsert_vocab(
    term: str,
    translation: str,
    context_example: str,
    source_url: str,
    lemma: str = "",
    phrase_type: str = "",
    is_active: bool = True,
    examples: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Insert or update a vocabulary entry and its linked examples."""
    client = get_supabase_client()
    clean_examples = [
        {
            "original_text": str(ex.get("original_text", "")).strip(),
            "translation": str(ex.get("translation", "")).strip(),
        }
        for ex in (examples or [])
        if str(ex.get("original_text", "")).strip()
    ]
    primary_context = (
        clean_examples[0]["original_text"] if clean_examples else context_example.strip()
    )

    payload: dict[str, Any] = {
        "term": term.strip().lower(),
        "translation": translation.strip(),
        "context_example": primary_context,
        "source_url": source_url.strip(),
        "is_active": is_active,
    }
    if lemma.strip():
        payload["lemma"] = lemma.strip().lower()
    if phrase_type.strip():
        payload["phrase_type"] = phrase_type.strip()

    response = (
        client.table(VOCAB_TABLE)
        .upsert(payload, on_conflict="term")
        .execute()
    )
    rows = response.data or []
    saved = rows[0] if rows else payload

    vocab_id = saved.get("id")
    if vocab_id is not None and examples is not None:
        client.table(EXAMPLES_TABLE).delete().eq("vocabulary_id", vocab_id).execute()
        if clean_examples:
            client.table(EXAMPLES_TABLE).insert(
                [
                    {
                        "vocabulary_id": vocab_id,
                        "original_text": ex["original_text"],
                        "translation": ex["translation"],
                    }
                    for ex in clean_examples
                ]
            ).execute()
        saved["examples"] = clean_examples

    return saved


def get_vocab_phrases() -> list[dict[str, Any]]:
    """Fetch saved multi-word phrases for prefix/fuzzy matching."""
    client = get_supabase_client()
    response = (
        client.table(VOCAB_TABLE)
        .select("term, lemma, translation")
        .like("term", "% %")
        .execute()
    )
    return list(response.data or [])


def get_vocab_count() -> int:
    """Return total number of saved vocabulary entries."""
    client = get_supabase_client()
    response = (
        client.table(VOCAB_TABLE)
        .select("id", count="exact", head=True)
        .execute()
    )
    return int(response.count or 0)


def list_vocab(source_url: str | None = None) -> list[dict[str, Any]]:
    """List saved vocabulary entries, optionally filtered by source_url."""
    client = get_supabase_client()
    query = (
        client.table(VOCAB_TABLE)
        .select(
            "id, term, lemma, phrase_type, translation, context_example, "
            "source_url, progress, is_active, created_at"
        )
        .order("created_at", desc=True)
    )
    if source_url and source_url.strip():
        query = query.eq("source_url", source_url.strip())
    response = query.execute()
    return list(response.data or [])


def update_vocab_progress(term: str, progress: int) -> dict[str, Any]:
    """Update learning progress (0..10) for a vocabulary entry."""
    clamped = max(0, min(10, int(progress)))
    client = get_supabase_client()
    response = (
        client.table(VOCAB_TABLE)
        .update({"progress": clamped})
        .eq("term", term.strip().lower())
        .execute()
    )
    rows = response.data or []
    return rows[0] if rows else {"term": term.strip().lower(), "progress": clamped}


def delete_vocab(term: str) -> bool:
    """Delete a vocabulary entry by term (examples cascade-delete)."""
    client = get_supabase_client()
    client.table(VOCAB_TABLE).delete().eq("term", term.strip().lower()).execute()
    return True


def get_vocab_detail(term: str) -> dict[str, Any] | None:
    """Fetch a single vocabulary card and its examples by term."""
    client = get_supabase_client()
    response = (
        client.table(VOCAB_TABLE)
        .select(
            "id, term, lemma, phrase_type, translation, context_example, "
            "source_url, progress, is_active, created_at"
        )
        .eq("term", term.strip().lower())
        .limit(1)
        .execute()
    )
    rows = response.data or []
    if not rows:
        return None
    card = rows[0]
    ex_resp = (
        client.table(EXAMPLES_TABLE)
        .select("id, original_text, translation, created_at")
        .eq("vocabulary_id", card["id"])
        .order("created_at", desc=False)
        .execute()
    )
    card["examples"] = list(ex_resp.data or [])
    return card


def get_parsed_article(source_url: str) -> dict[str, Any] | None:
    """Fetch a cached parsed article by source_url."""
    client = get_supabase_client()
    response = (
        client.table(ARTICLES_TABLE)
        .select("id, source_url, title, raw_text, segments, created_at")
        .eq("source_url", source_url.strip())
        .limit(1)
        .execute()
    )
    rows = response.data or []
    return rows[0] if rows else None


def save_parsed_article(
    source_url: str,
    title: str,
    raw_text: str,
    segments: list[dict[str, Any]],
) -> dict[str, Any]:
    """Upsert a parsed article and its segments into Supabase."""
    client = get_supabase_client()
    payload = {
        "source_url": source_url.strip(),
        "title": title.strip(),
        "raw_text": raw_text,
        "segments": segments,
    }
    response = (
        client.table(ARTICLES_TABLE)
        .upsert(payload, on_conflict="source_url")
        .execute()
    )
    rows = response.data or []
    return rows[0] if rows else payload


def list_parsed_articles() -> list[dict[str, Any]]:
    """List saved parsed articles ordered by newest first."""
    client = get_supabase_client()
    response = (
        client.table(ARTICLES_TABLE)
        .select("id, source_url, title, created_at")
        .order("created_at", desc=True)
        .execute()
    )
    return list(response.data or [])


def delete_parsed_article(source_url: str) -> bool:
    """Delete a saved parsed article by source_url."""
    client = get_supabase_client()
    client.table(ARTICLES_TABLE).delete().eq("source_url", source_url.strip()).execute()
    return True


def get_vocab_for_export(source_url: str | None = None) -> list[dict[str, Any]]:
    """Fetch saved vocabulary entries, optionally filtered by source_url."""
    client = get_supabase_client()
    query = (
        client.table(VOCAB_TABLE)
        .select("term, lemma, phrase_type, translation, context_example, source_url, created_at")
        .order("created_at", desc=False)
    )
    if source_url and source_url.strip():
        query = query.eq("source_url", source_url.strip())
    response = query.execute()
    return list(response.data or [])
