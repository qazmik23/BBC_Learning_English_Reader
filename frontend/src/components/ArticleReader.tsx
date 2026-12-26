import { useState, type MouseEvent } from 'react'
import { HelpCircle } from 'lucide-react'
import type { FrequencyLevel, Segment } from '../types'

interface ArticleReaderProps {
  title: string
  segments: Segment[]
  activeIndex: number | null
  onSelectSegment: (index: number, segment: Segment, e: MouseEvent<HTMLButtonElement>) => void
}

function getUnderlineClass(frequency: FrequencyLevel | null): string {
  switch (frequency) {
    case 'high':
      return 'decoration-emerald-500'
    case 'medium':
      return 'decoration-amber-400'
    case 'low':
      return 'decoration-stone-400'
    default:
      return 'decoration-stone-300'
  }
}

export function ArticleReader({
  title,
  segments,
  activeIndex,
  onSelectSegment,
}: ArticleReaderProps) {
  const [showExclusions, setShowExclusions] = useState(false)

  return (
    <article className="mx-auto max-w-3xl rounded-2xl border border-stone-200 bg-white px-6 py-8 shadow-sm sm:px-10">
      <h1 className="mb-6 font-serif text-2xl font-bold leading-snug text-stone-900 sm:text-3xl">
        {title}
      </h1>

      <div className="mb-6 border-b border-stone-100 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-emerald-500" /> Частые
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-amber-400" /> Средние
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-stone-400" /> Редкие
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">слово</span> В словаре
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="rounded bg-sky-50 px-1.5 py-0.5 text-sky-800 underline decoration-sky-400 decoration-dotted">сущность</span> NER
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowExclusions((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-stone-500 hover:bg-stone-100 hover:text-stone-700"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Исключения</span>
          </button>
        </div>

        {showExclusions && (
          <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs leading-relaxed text-stone-600">
            <p className="mb-1 font-medium text-stone-700">
              Слова-исключения (не подчёркиваются как отдельные слова):
            </p>
            <ul className="list-inside list-disc space-y-0.5">
              <li>
                <span className="font-medium">Артикли:</span> a, an, the
              </li>
              <li>
                <span className="font-medium">Базовые предлоги:</span> to, on, at, in, of, for, with, by, from и др.
              </li>
              <li>
                <span className="font-medium">Союзы:</span> and, or, but, if, when, because, that и др.
              </li>
              <li>
                <span className="font-medium">Местоимения:</span> I, you, he, she, it, we, they, this, that и др.
              </li>
              <li>
                <span className="font-medium">Формы глагола be:</span> be, am, is, are, was, were, been, being
              </li>
              <li>
                <span className="font-medium">Числа и пунктуация</span>
              </li>
            </ul>
          </div>
        )}
      </div>

      <div className="whitespace-pre-wrap font-serif text-lg leading-8 text-stone-800">
        {segments.map((segment, index) => {
          if (segment.type === 'text') {
            return <span key={index}>{segment.text}</span>
          }

          if (segment.type === 'entity') {
            const tooltip = [segment.ru_label, segment.entity_category]
              .filter(Boolean)
              .join(' · ')
            return (
              <span
                key={index}
                title={tooltip}
                className="cursor-help rounded bg-sky-50 px-0.5 text-sky-900 underline decoration-sky-400 decoration-dotted underline-offset-4"
              >
                {segment.text}
              </span>
            )
          }

          const isSelected = activeIndex === index
          const baseClasses =
            'cursor-pointer rounded px-0.5 transition-colors focus:outline-none'

          const styleClasses = segment.in_vocab
            ? 'bg-amber-100/90 text-amber-950 hover:bg-amber-200/80'
            : `underline decoration-2 underline-offset-4 ${getUnderlineClass(segment.frequency)} hover:bg-stone-100`

          const activeRing = isSelected ? 'ring-2 ring-amber-400' : ''

          return (
            <button
              key={index}
              type="button"
              onClick={(e) => onSelectSegment(index, segment, e)}
              className={`${baseClasses} ${styleClasses} ${activeRing}`}
            >
              {segment.text}
            </button>
          )
        })}
      </div>
    </article>
  )
}
