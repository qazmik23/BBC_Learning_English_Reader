import { useMemo, useState } from 'react'
import { FolderOpen, Loader2, Search, X } from 'lucide-react'
import type { VocabListItem } from '../types'

type ViewMode = 'all' | 'topics'

interface VocabularyDrawerProps {
  items: VocabListItem[]
  loading: boolean
  error: string | null
  onSelectItem: (item: VocabListItem) => void
  onClose: () => void
}

export function VocabularyDrawer({
  items,
  loading,
  error,
  onSelectItem,
  onClose,
}: VocabularyDrawerProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('all')
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (item) =>
        item.term.toLowerCase().includes(q) ||
        item.translation.toLowerCase().includes(q) ||
        (item.lemma && item.lemma.toLowerCase().includes(q)) ||
        (item.source_url && item.source_url.toLowerCase().includes(q)),
    )
  }, [items, query])

  const groupedByTopic = useMemo(() => {
    const groups = new Map<string, VocabListItem[]>()
    for (const item of filtered) {
      const topic = item.source_url?.trim() || 'Без темы'
      const existing = groups.get(topic)
      if (existing) {
        existing.push(item)
      } else {
        groups.set(topic, [item])
      }
    }
    return Array.from(groups.entries())
  }, [filtered])

  const renderItemRow = (item: VocabListItem) => (
    <button
      key={item.id}
      type="button"
      onClick={() => onSelectItem(item)}
      className="flex w-full items-start justify-between gap-3 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-left transition hover:border-amber-300 hover:bg-amber-50/40"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-semibold text-stone-900">{item.term}</span>
          {item.lemma && item.lemma.toLowerCase() !== item.term.toLowerCase() && (
            <span className="text-xs text-stone-400">({item.lemma})</span>
          )}
          {item.phrase_type && (
            <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600">
              {item.phrase_type}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-sm text-stone-700">{item.translation}</p>
      </div>
      {viewMode === 'all' && item.source_url && (
        <span className="max-w-[140px] shrink-0 truncate rounded bg-stone-100 px-2 py-0.5 text-[11px] text-stone-500">
          {item.source_url}
        </span>
      )}
    </button>
  )

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-stone-900/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-xl flex-col bg-stone-50 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 bg-white px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">Мой словарь</h2>
            <p className="text-xs text-stone-500">Всего слов: {items.length}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
            aria-label="Закрыть словарь"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 border-b border-stone-200 bg-white px-5 py-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`rounded-md px-3 py-1 transition ${
                  viewMode === 'all'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-500'
                }`}
              >
                Все слова
              </button>
              <button
                type="button"
                onClick={() => setViewMode('topics')}
                className={`rounded-md px-3 py-1 transition ${
                  viewMode === 'topics'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-500'
                }`}
              >
                По темам
              </button>
            </div>

            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-stone-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск по слову, переводу или теме..."
                className="w-full rounded-lg border border-stone-200 bg-stone-50 py-1.5 pr-3 pl-8 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-stone-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Загружаем словарь...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-stone-400">
              Ничего не найдено
            </div>
          ) : viewMode === 'all' ? (
            <div className="space-y-2">{filtered.map(renderItemRow)}</div>
          ) : (
            <div className="space-y-5">
              {groupedByTopic.map(([topic, topicItems]) => (
                <section key={topic} className="space-y-2">
                  <div className="flex items-center justify-between border-b border-stone-200 pb-1.5">
                    <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                      <FolderOpen className="h-3.5 w-3.5 text-amber-600" />
                      <span className="break-all">{topic}</span>
                    </h3>
                    <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                      {topicItems.length}
                    </span>
                  </div>
                  <div className="space-y-2">{topicItems.map(renderItemRow)}</div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
