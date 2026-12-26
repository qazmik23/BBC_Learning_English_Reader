from dataclasses import asdict
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, HttpUrl

from backend.db import (
    check_db_connection,
    get_vocab_count,
    get_vocab_detail,
    get_vocab_for_export,
    list_vocab,
    upsert_vocab,
)
from backend.exporter import build_lexilize_xlsx
from backend.llm import translate_in_context
from backend.parser import fetch_article, parse_article, parse_raw_text

app = FastAPI(title="BBC Learning English Reader API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class FetchUrlRequest(BaseModel):
    url: HttpUrl


class ParseRequest(BaseModel):
    url: HttpUrl | None = None
    text: str | None = None
    topic: str = ""


class TranslateRequest(BaseModel):
    term: str = Field(..., min_length=1)
    context_sentence: str = ""
    provider: Literal["dictionary", "llm"] = "dictionary"


class ExampleItem(BaseModel):
    original_text: str = Field(..., min_length=1)
    translation: str = ""


class VocabRequest(BaseModel):
    term: str = Field(..., min_length=1)
    translation: str = Field(..., min_length=1)
    context_example: str = ""
    source_url: str = ""
    lemma: str = ""
    phrase_type: str = ""
    examples: list[ExampleItem] | None = None


@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Report API and Supabase health status."""
    try:
        check_db_connection()
        return {"status": "ok", "db": "connected"}
    except Exception as exc:  # noqa: BLE001
        return {"status": "degraded", "db": str(exc)}


@app.post("/api/fetch-url")
def fetch_url_endpoint(payload: FetchUrlRequest) -> dict[str, str]:
    """Fetch and extract clean article text from URL without calling LLM."""
    try:
        title, text = fetch_article(str(payload.url))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to fetch URL: {exc}") from exc

    return {
        "title": title,
        "source_url": str(payload.url),
        "text": text,
    }


@app.post("/api/parse")
def parse_endpoint(payload: ParseRequest) -> dict:
    """Parse an article URL or raw text and return segmented vocabulary markup."""
    if not payload.url and not (payload.text and payload.text.strip()):
        raise HTTPException(
            status_code=422,
            detail="Either 'url' or 'text' must be provided.",
        )

    try:
        if payload.text and payload.text.strip():
            title, source_url, segments = parse_raw_text(
                text=payload.text,
                topic=payload.topic,
            )
        else:
            title, source_url, segments = parse_article(
                url=str(payload.url),
            )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to parse article: {exc}") from exc

    return {
        "title": title,
        "source_url": source_url,
        "segments": [asdict(seg) for seg in segments],
    }


@app.post("/api/translate")
def translate_endpoint(payload: TranslateRequest) -> dict[str, str]:
    """Translate a word or phrase into Russian using its sentence context."""
    try:
        translation = translate_in_context(
            payload.term,
            payload.context_sentence,
            provider=payload.provider,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Translation failed: {exc}") from exc
    return {"term": payload.term, "translation": translation}


@app.get("/api/vocab")
def list_vocab_endpoint(source_url: str | None = Query(default=None)) -> dict[str, list]:
    """List saved vocabulary entries, optionally filtered by source_url."""
    try:
        return {"items": list_vocab(source_url=source_url)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to list vocabulary: {exc}") from exc


@app.get("/api/vocab/count")
def get_vocab_count_endpoint() -> dict[str, int]:
    """Return total number of saved vocabulary entries."""
    try:
        return {"count": get_vocab_count()}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to count vocabulary: {exc}") from exc


@app.get("/api/vocab/{term}")
def get_vocab_endpoint(term: str) -> dict:
    """Fetch a saved vocabulary card and its examples."""
    try:
        card = get_vocab_detail(term)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load vocabulary: {exc}") from exc
    if not card:
        raise HTTPException(status_code=404, detail="Vocabulary entry not found.")
    return card


@app.post("/api/vocab")
def save_vocab_endpoint(payload: VocabRequest) -> dict:
    """Save or update a word/phrase in Supabase vocabulary table."""
    try:
        examples_payload = (
            [ex.model_dump() for ex in payload.examples]
            if payload.examples is not None
            else None
        )
        saved = upsert_vocab(
            term=payload.term,
            translation=payload.translation,
            context_example=payload.context_example,
            source_url=payload.source_url,
            lemma=payload.lemma,
            phrase_type=payload.phrase_type,
            examples=examples_payload,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to save vocabulary: {exc}") from exc
    return {"saved": saved}


@app.get("/api/export/lexilize")
def export_lexilize_endpoint(
    source_url: str | None = Query(default=None),
) -> StreamingResponse:
    """Export saved vocabulary entries as a Lexilize-compatible .xlsx file."""
    try:
        rows = get_vocab_for_export(source_url=source_url)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load vocabulary: {exc}") from exc

    stream = build_lexilize_xlsx(rows)
    headers = {"Content-Disposition": 'attachment; filename="lexilize-export.xlsx"'}
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers=headers,
    )
