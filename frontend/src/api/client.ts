import type {
  ParseResponse,
  SavedArticleItem,
  TranslateResponse,
  VocabCardDetail,
  VocabListItem,
  VocabSaveRequest,
} from '../types'

async function handleJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = `HTTP ${response.status}`
    try {
      const data = await response.json()
      if (data?.detail) {
        message = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail)
      }
    } catch {
      // ignore non-json error body
    }
    throw new Error(message)
  }
  return response.json() as Promise<T>
}

export async function fetchUrlText(url: string): Promise<{
  title: string
  source_url: string
  text: string
}> {
  const response = await fetch('/api/fetch-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  })
  return handleJson<{ title: string; source_url: string; text: string }>(response)
}

export async function parseArticle(params: {
  url?: string
  text?: string
  topic?: string
  force_reparse?: boolean
}): Promise<ParseResponse> {
  const response = await fetch('/api/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  return handleJson<ParseResponse>(response)
}

export async function translateTerm(
  term: string,
  contextSentence: string,
  provider: 'dictionary' | 'llm' = 'dictionary',
): Promise<TranslateResponse> {
  const response = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      term,
      context_sentence: contextSentence,
      provider,
    }),
  })
  return handleJson<TranslateResponse>(response)
}

export async function listVocab(sourceUrl?: string): Promise<VocabListItem[]> {
  const params = new URLSearchParams()
  if (sourceUrl && sourceUrl.trim()) {
    params.set('source_url', sourceUrl.trim())
  }
  const qs = params.toString()
  const response = await fetch(`/api/vocab${qs ? `?${qs}` : ''}`)
  const data = await handleJson<{ items: VocabListItem[] }>(response)
  return data.items
}

export async function getVocabCount(): Promise<number> {
  const response = await fetch('/api/vocab/count')
  const data = await handleJson<{ count: number }>(response)
  return data.count
}

export async function deleteVocab(term: string): Promise<void> {
  const response = await fetch(
    `/api/vocab/${encodeURIComponent(term.trim().toLowerCase())}`,
    { method: 'DELETE' },
  )
  await handleJson<{ deleted: boolean }>(response)
}

export async function updateVocabProgress(term: string, progress: number): Promise<void> {
  const response = await fetch(
    `/api/vocab/${encodeURIComponent(term.trim().toLowerCase())}/progress`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ progress }),
    },
  )
  await handleJson<{ updated: unknown }>(response)
}

export async function getTrainerHint(term: string, translation: string): Promise<string> {
  const response = await fetch('/api/trainer/hint', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ term, translation }),
  })
  const data = await handleJson<{ hint: string }>(response)
  return data.hint
}

export async function getVocabDetail(term: string): Promise<VocabCardDetail> {
  const response = await fetch(`/api/vocab/${encodeURIComponent(term.trim().toLowerCase())}`)
  return handleJson<VocabCardDetail>(response)
}

export async function saveVocab(payload: VocabSaveRequest): Promise<void> {
  const response = await fetch('/api/vocab', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  await handleJson<{ saved: unknown }>(response)
}

export async function listParsedArticles(): Promise<SavedArticleItem[]> {
  const response = await fetch('/api/articles')
  const data = await handleJson<{ items: SavedArticleItem[] }>(response)
  return data.items
}

export async function loadSavedArticle(sourceUrl: string): Promise<ParseResponse> {
  const params = new URLSearchParams({ source_url: sourceUrl })
  const response = await fetch(`/api/articles/by-url?${params.toString()}`)
  return handleJson<ParseResponse>(response)
}

export async function deleteSavedArticle(sourceUrl: string): Promise<void> {
  const params = new URLSearchParams({ source_url: sourceUrl })
  const response = await fetch(`/api/articles?${params.toString()}`, {
    method: 'DELETE',
  })
  await handleJson<{ deleted: boolean }>(response)
}

export function getLexilizeExportUrl(sourceUrl: string): string {
  const params = new URLSearchParams()
  if (sourceUrl.trim()) {
    params.set('source_url', sourceUrl.trim())
  }
  return `/api/export/lexilize?${params.toString()}`
}
