import { useState, type FormEvent } from 'react'
import { Loader2, Plus, Trash2, X } from 'lucide-react'
import type { VocabExample, VocabSaveRequest } from '../types'

interface WordModalProps {
  initialData: {
    term: string
    lemma: string
    phrase_type: string
    translation: string
    source_url: string
    progress: number
    is_active: boolean
    isSaved: boolean
    examples: VocabExample[]
  }
  saving: boolean
  deleting?: boolean
  error: string | null
  onSave: (payload: VocabSaveRequest) => void
  onDelete?: (term: string) => void
  onClose: () => void
}

export function WordModal({
  initialData,
  saving,
  deleting = false,
  error,
  onSave,
  onDelete,
  onClose,
}: WordModalProps) {
  const [term, setTerm] = useState(initialData.term)
  const [lemma, setLemma] = useState(initialData.lemma)
  const [phraseType, setPhraseType] = useState(initialData.phrase_type)
  const [translation, setTranslation] = useState(initialData.translation)
  const [sourceUrl, setSourceUrl] = useState(initialData.source_url)
  const [isActive, setIsActive] = useState(initialData.is_active)
  const [examples, setExamples] = useState<VocabExample[]>(
    initialData.examples.length > 0
      ? initialData.examples
      : [{ original_text: '', translation: '' }],
  )

  const handleExampleChange = (
    index: number,
    field: keyof VocabExample,
    value: string,
  ) => {
    setExamples((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    )
  }

  const handleAddExample = () => {
    setExamples((prev) => [...prev, { original_text: '', translation: '' }])
  }

  const handleRemoveExample = (index: number) => {
    setExamples((prev) => prev.filter((_, idx) => idx !== index))
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const cleanExamples = examples
      .map((ex) => ({
        original_text: ex.original_text.trim(),
        translation: ex.translation.trim(),
      }))
      .filter((ex) => ex.original_text.length > 0)

    onSave({
      term: term.trim(),
      lemma: lemma.trim(),
      phrase_type: phraseType.trim(),
      translation: translation.trim(),
      source_url: sourceUrl.trim(),
      context_example: cleanExamples[0]?.original_text || '',
      is_active: isActive,
      examples: cleanExamples,
    })
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-stone-900/40 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-stone-900">Карточка слова</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
            aria-label="Закрыть"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">
                Слово / фраза
              </label>
              <input
                type="text"
                required
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">
                Базовая форма (lemma)
              </label>
              <input
                type="text"
                value={lemma}
                onChange={(e) => setLemma(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">
                Перевод
              </label>
              <input
                type="text"
                required
                value={translation}
                onChange={(e) => setTranslation(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">
                Тип выражения
              </label>
              <input
                type="text"
                value={phraseType}
                onChange={(e) => setPhraseType(e.target.value)}
                placeholder="Идиома, Фразовый глагол..."
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600">
              Тема / источник (source_url)
            </label>
            <input
              type="text"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-amber-500 focus:ring-amber-400"
              />
              Активна в тренажёре
            </label>

            <div className="flex items-center gap-2">
              <span className="text-xs text-stone-500">Прогресс:</span>
              <div className="h-2 w-20 overflow-hidden rounded-full bg-stone-200">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.min(10, Math.max(0, initialData.progress)) * 10}%` }}
                />
              </div>
              <span className="font-mono text-xs font-semibold text-stone-700">
                {initialData.progress}/10
              </span>
            </div>
          </div>

          <div className="space-y-2 border-t border-stone-100 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Примеры ({examples.length})
              </span>
              <button
                type="button"
                onClick={handleAddExample}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Добавить пример
              </button>
            </div>

            <div className="space-y-2.5">
              {examples.map((ex, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-stone-200 bg-stone-50 p-2.5"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium text-stone-500">
                      Пример #{idx + 1}
                    </span>
                    {examples.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveExample(idx)}
                        className="rounded p-1 text-stone-400 hover:bg-stone-200 hover:text-red-600"
                        aria-label="Удалить пример"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={ex.original_text}
                    onChange={(e) =>
                      handleExampleChange(idx, 'original_text', e.target.value)
                    }
                    placeholder="Оригинал (на английском)"
                    className="mb-1.5 w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-amber-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={ex.translation}
                    onChange={(e) =>
                      handleExampleChange(idx, 'translation', e.target.value)
                    }
                    placeholder="Перевод примера (необязательно)"
                    className="w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            <div>
              {initialData.isSaved && onDelete && (
                <button
                  type="button"
                  disabled={saving || deleting}
                  onClick={() => onDelete(initialData.term)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  {deleting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Удалить
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={saving || deleting || !term.trim() || !translation.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Сохранить в словарь
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
