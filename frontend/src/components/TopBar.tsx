import { useState, type FormEvent } from 'react'
import { BookMarked, Download, Loader2 } from 'lucide-react'
import { fetchUrlText } from '../api/client'

export type InputMode = 'url' | 'text'
export type TranslationProvider = 'dictionary' | 'llm'

interface TopBarProps {
  loading: boolean
  vocabCount: number
  sourceUrl: string
  translationProvider: TranslationProvider
  onChangeTranslationProvider: (provider: TranslationProvider) => void
  onOpenVocabulary: () => void
  onLoadUrl: (url: string) => void
  onLoadText: (text: string, topic: string) => void
  exportHref: string
}

export function TopBar({
  loading,
  vocabCount,
  sourceUrl,
  translationProvider,
  onChangeTranslationProvider,
  onOpenVocabulary,
  onLoadUrl,
  onLoadText,
  exportHref,
}: TopBarProps) {
  const [mode, setMode] = useState<InputMode>('text')
  const [urlInput, setUrlInput] = useState('')
  const [fetchingUrl, setFetchingUrl] = useState(false)
  const [urlError, setUrlError] = useState<string | null>(null)
  const [topicInput, setTopicInput] = useState('')
  const [textInput, setTextInput] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'url') {
      if (!urlInput.trim()) return
      setFetchingUrl(true)
      setUrlError(null)
      try {
        const res = await fetchUrlText(urlInput.trim())
        setTextInput(res.text)
        setTopicInput(res.source_url)
        setMode('text')
      } catch (err) {
        setUrlError(err instanceof Error ? err.message : 'Ошибка загрузки URL')
      } finally {
        setFetchingUrl(false)
      }
      return
    }
    if (textInput.trim()) {
      onLoadText(textInput.trim(), topicInput.trim() || 'custom-text')
    }
  }

  return (
    <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-4xl space-y-2.5 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setMode('text')}
                className={`rounded-md px-2.5 py-1 transition ${
                  mode === 'text' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                }`}
              >
                Текст
              </button>
              <button
                type="button"
                onClick={() => setMode('url')}
                className={`rounded-md px-2.5 py-1 transition ${
                  mode === 'url' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                }`}
              >
                URL
              </button>
            </div>

            <div
              className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-xs font-medium"
              title="Источник перевода одиночных слов"
            >
              <button
                type="button"
                onClick={() => onChangeTranslationProvider('dictionary')}
                className={`rounded-md px-2 py-1 transition ${
                  translationProvider === 'dictionary'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-500'
                }`}
              >
                Словарь
              </button>
              <button
                type="button"
                onClick={() => onChangeTranslationProvider('llm')}
                className={`rounded-md px-2 py-1 transition ${
                  translationProvider === 'llm'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-500'
                }`}
              >
                Модель
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenVocabulary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 transition hover:bg-amber-100"
              title="Открыть мой словарь"
            >
              <BookMarked className="h-3.5 w-3.5 text-amber-600" />
              <span>{vocabCount}</span>
            </button>

            <a
              href={exportHref}
              download="lexilize-export.xlsx"
              aria-disabled={!sourceUrl}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                sourceUrl
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'pointer-events-none bg-stone-200 text-stone-400'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              <span>.xlsx для Lexilize</span>
            </a>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
          {mode === 'url' ? (
            <div className="space-y-1.5">
              <div className="flex gap-2">
                <input
                  type="url"
                  required
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Вставьте URL статьи BBC Learning English..."
                  className="flex-1 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || fetchingUrl}
                  className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {fetchingUrl && <Loader2 className="h-4 w-4 animate-spin" />}
                  Загрузить
                </button>
              </div>
              {urlError && (
                <p className="text-xs text-red-600">{urlError}</p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={topicInput}
                  onChange={(e) => setTopicInput(e.target.value)}
                  placeholder="Тема (например, arnold_success_01) — сохранится в source_url"
                  className="flex-1 rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || !textInput.trim()}
                  className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Разобрать
                </button>
              </div>
              <textarea
                rows={3}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Вставьте английский текст для разбора..."
                className="w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </form>
      </div>
    </header>
  )
}
