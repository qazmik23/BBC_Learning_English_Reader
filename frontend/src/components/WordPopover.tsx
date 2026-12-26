import { BookmarkPlus, Check, Loader2, Pencil, X } from 'lucide-react'
import type { ActiveSelection } from '../types'

interface WordPopoverProps {
  selection: ActiveSelection
  translating: boolean
  translation: string | null
  error: string | null
  onOpenCard: () => void
  onClose: () => void
}

export function WordPopover({
  selection,
  translating,
  translation,
  error,
  onOpenCard,
  onClose,
}: WordPopoverProps) {
  const { segment, rect } = selection
  const top = Math.min(rect.bottom + 8, window.innerHeight - 220)
  const left = Math.max(16, Math.min(rect.left, window.innerWidth - 320))

  const showLemma =
    segment.lemma && segment.lemma.toLowerCase() !== segment.text.toLowerCase()

  return (
    <div
      style={{ top, left }}
      className="fixed z-30 w-76 rounded-xl border border-stone-200 bg-white p-4 shadow-xl"
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <p className="text-base font-semibold text-stone-900">{segment.text}</p>
          {showLemma && (
            <p className="text-xs text-stone-500">
              Базовая форма: <span className="font-medium text-stone-700">{segment.lemma}</span>
            </p>
          )}
          <span className="text-xs tracking-wide text-stone-400">
            {segment.phrase_type || (segment.type === 'phrase' ? 'Фраза' : 'Слово')}
            {segment.frequency ? ` · ${segment.frequency}` : ''}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
          aria-label="Закрыть"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-3 min-h-8 text-sm text-stone-700">
        {translating ? (
          <span className="inline-flex items-center gap-2 text-stone-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Переводим...
          </span>
        ) : error ? (
          <span className="text-red-600">{error}</span>
        ) : (
          <p className="font-medium text-stone-900">{translation || '—'}</p>
        )}
      </div>

      {segment.in_vocab ? (
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800">
            <Check className="h-3.5 w-3.5" />
            В словаре
          </div>
          <button
            type="button"
            onClick={onOpenCard}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100"
          >
            <Pencil className="h-3.5 w-3.5" />
            Карточка
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={translating || !translation}
          onClick={onOpenCard}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-3 py-2 text-sm font-medium text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <BookmarkPlus className="h-4 w-4" />
          В словарь
        </button>
      )}
    </div>
  )
}
