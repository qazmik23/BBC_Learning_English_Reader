import { useEffect, useMemo, useState } from 'react'
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Delete,
  Lightbulb,
  Loader2,
  RefreshCw,
  Shuffle,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { listVocab, updateVocabProgress } from '../api/client'
import type { VocabListItem } from '../types'
import { sfx } from '../utils/sound'

const BATCH_SIZE = 10

function safeShuffle<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function TrainerView() {
  const [items, setItems] = useState<VocabListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedTopic, setSelectedTopic] = useState<string>('ALL')
  const [excludeLearned, setExcludeLearned] = useState(true)
  const [isRandom, setIsRandom] = useState(true)
  const [difficulty, setDifficulty] = useState<1 | 2>(1)
  const [sfxMuted, setSfxMuted] = useState(sfx.muted)

  const [batchIndex, setBatchIndex] = useState(0)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [shuffleTrigger, setShuffleTrigger] = useState(0)
  const [isBatchFinished, setIsBatchFinished] = useState(false)
  const [activeBatch, setActiveBatch] = useState<VocabListItem[]>([])

  const [userInput, setUserInput] = useState('')
  const [status, setStatus] = useState<'idle' | 'success' | 'error' | 'revealed'>('idle')
  const [score, setScore] = useState(0)

  useEffect(() => {
    setLoading(true)
    listVocab()
      .then((data) => {
        setItems(data)
        setError(null)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Ошибка загрузки словаря')
      })
      .finally(() => setLoading(false))
  }, [])

  const topics = useMemo(() => {
    const set = new Set<string>()
    for (const item of items) {
      if (item.source_url?.trim()) {
        set.add(item.source_url.trim())
      }
    }
    return Array.from(set)
  }, [items])

  const filteredPool = useMemo(() => {
    const activeItems = items.filter((w) => w.is_active !== false)
    const byTopic =
      selectedTopic === 'ALL'
        ? activeItems
        : activeItems.filter((w) => (w.source_url?.trim() || '') === selectedTopic)
    return excludeLearned ? byTopic.filter((w) => (w.progress || 0) < 10) : byTopic
  }, [items, selectedTopic, excludeLearned])

  const totalBatches = Math.ceil(filteredPool.length / BATCH_SIZE) || 1

  // Freeze activeBatch for the current round so updating word progress doesn't reshuffle mid-game.
  useEffect(() => {
    if (loading) return
    const pool = isRandom ? safeShuffle(filteredPool) : filteredPool
    const start = batchIndex * BATCH_SIZE
    setActiveBatch(pool.slice(start, start + BATCH_SIZE))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, selectedTopic, isRandom, batchIndex, shuffleTrigger, excludeLearned])

  const currentWord = useMemo(() => {
    const base = activeBatch[currentIndex] || null
    if (!base) return null
    return items.find((it) => it.id === base.id) || base
  }, [activeBatch, currentIndex, items])

  const keyboardLetters = useMemo(() => {
    if (!currentWord) return []
    const clean = currentWord.term.toUpperCase().replace(/[^A-Z]/g, '')
    const unique = [...new Set(clean.split(''))]
    const kb = [...unique]
    if (difficulty === 2) {
      const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
        .split('')
        .filter((l) => !unique.includes(l))
      for (let i = 0; i < 3 && abc.length > 0; i++) {
        kb.push(abc.splice(Math.floor(Math.random() * abc.length), 1)[0])
      }
    }
    return safeShuffle(kb)
  }, [currentWord, difficulty, shuffleTrigger])

  useEffect(() => {
    setUserInput('')
    setStatus('idle')
  }, [currentWord?.id])

  const toggleMute = () => {
    const next = !sfxMuted
    sfx.setMuted(next)
    setSfxMuted(next)
  }

  const handleKey = (letter: string) => {
    if (status !== 'idle' || !currentWord) return
    sfx.playClick()
    const clean = currentWord.term.toUpperCase().replace(/[^A-Z]/g, '')
    const target = clean[userInput.length]

    if (letter === target) {
      const next = userInput + letter
      setUserInput(next)
      if (next.length === clean.length) {
        setStatus('success')
        setScore((s) => s + 10)
        sfx.playSuccess()

        const nextProgress = Math.min((currentWord.progress || 0) + 1, 10)
        setItems((prev) =>
          prev.map((it) =>
            it.id === currentWord.id ? { ...it, progress: nextProgress } : it,
          ),
        )
        void updateVocabProgress(currentWord.term, nextProgress).catch(() => {})
      }
    } else {
      setStatus('error')
      sfx.playError()
      setUserInput((prev) => prev + letter)
      setTimeout(() => {
        setUserInput((prev) => prev.slice(0, -1))
        setStatus('idle')
      }, 450)
    }
  }

  const handleRevealNextLetter = () => {
    if (status !== 'idle' || !currentWord) return
    const clean = currentWord.term.toUpperCase().replace(/[^A-Z]/g, '')
    const nextLetter = clean[userInput.length]
    if (nextLetter) {
      handleKey(nextLetter)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-sm text-stone-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Загружаем слова для тренажёра...
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
        {error}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs">
        <div className="flex items-center gap-2 font-bold text-amber-600">
          <Trophy className="h-4 w-4" />
          <span>{score}</span>
        </div>

        <select
          value={selectedTopic}
          onChange={(e) => {
            setSelectedTopic(e.target.value)
            setBatchIndex(0)
            setCurrentIndex(0)
            setIsBatchFinished(false)
          }}
          className="max-w-[180px] truncate rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs text-stone-700 focus:border-amber-500 focus:outline-none"
        >
          <option value="ALL">Все темы ({items.length})</option>
          {topics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleMute}
            className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100"
            title={sfxMuted ? 'Включить звук' : 'Выключить звук'}
          >
            {sfxMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              sfx.playClick()
              setShuffleTrigger((t) => t + 1)
            }}
            className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100"
            title="Перемешать"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isBatchFinished ? (
        <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
          <h3 className="text-lg font-bold text-stone-900">Пачка пройдена!</h3>
          <p className="text-sm text-stone-500">
            Вы повторили {activeBatch.length} слов.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            {batchIndex < totalBatches - 1 && (
              <button
                type="button"
                onClick={() => {
                  setBatchIndex((b) => b + 1)
                  setCurrentIndex(0)
                  setIsBatchFinished(false)
                }}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-stone-900 py-3 text-sm font-semibold text-white hover:bg-stone-800"
              >
                Следующая пачка <ChevronRight className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setCurrentIndex(0)
                setIsBatchFinished(false)
                setShuffleTrigger((t) => t + 1)
              }}
              className="rounded-xl border border-stone-200 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Повторить эту пачку
            </button>
          </div>
        </div>
      ) : !currentWord ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-stone-500">
          <BookOpen className="mx-auto h-10 w-10 text-stone-300" />
          <p className="text-sm font-medium">
            {excludeLearned
              ? 'Все слова в этой теме уже выучены (10/10)!'
              : 'В этой теме пока нет сохранённых слов.'}
          </p>
          {excludeLearned && (
            <button
              type="button"
              onClick={() => setExcludeLearned(false)}
              className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800"
            >
              Показать изученные
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  sfx.playClick()
                  setIsRandom((r) => !r)
                  setShuffleTrigger((t) => t + 1)
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
                  isRandom
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-stone-200 text-stone-500'
                }`}
              >
                <Shuffle className="h-3.5 w-3.5" />
                {isRandom ? 'Случайно' : 'По порядку'}
              </button>

              <button
                type="button"
                onClick={() => {
                  sfx.playClick()
                  setExcludeLearned((v) => !v)
                }}
                className={`rounded-lg border px-2.5 py-1 font-medium ${
                  excludeLearned
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-stone-200 text-stone-500'
                }`}
              >
                Скрыть 10/10: {excludeLearned ? 'ВКЛ' : 'ВЫКЛ'}
              </button>

              <div className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setDifficulty(1)}
                  className={`rounded px-2 py-0.5 ${
                    difficulty === 1 ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                  }`}
                >
                  Легко
                </button>
                <button
                  type="button"
                  onClick={() => setDifficulty(2)}
                  className={`rounded px-2 py-0.5 ${
                    difficulty === 2 ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                  }`}
                >
                  Сложно
                </button>
              </div>
            </div>

            <div className="mb-4 flex items-center justify-between text-xs text-stone-500">
              <span>
                Слово {currentIndex + 1} из {activeBatch.length}
              </span>
              <span className="font-mono font-semibold text-stone-700">
                Прогресс: {currentWord.progress || 0}/10
              </span>
            </div>

            <h2 className="mb-4 text-center text-2xl font-bold text-stone-900">
              {currentWord.translation}
            </h2>

            <div className="mb-4 flex justify-center">
              <button
                type="button"
                disabled={status !== 'idle'}
                onClick={handleRevealNextLetter}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
              >
                <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                Подсказать букву
              </button>
            </div>

            <div className="mb-3 flex flex-wrap justify-center gap-1.5">
              {currentWord.term
                .toUpperCase()
                .split('')
                .map((char, i) => {
                  if (!/[A-Z]/.test(char)) {
                    return (
                      <span key={i} className="px-0.5 text-lg font-bold text-stone-400">
                        {char === ' ' ? '\u00A0' : char}
                      </span>
                    )
                  }
                  const letterIdx = currentWord.term
                    .slice(0, i)
                    .toUpperCase()
                    .replace(/[^A-Z]/g, '').length
                  const filled = letterIdx < userInput.length
                  const isErr = status === 'error' && letterIdx === userInput.length - 1

                  return (
                    <div
                      key={i}
                      className={`flex h-10 w-8 items-center justify-center rounded-lg border text-base font-bold ${
                        status === 'success'
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                          : status === 'revealed'
                            ? 'border-amber-400 bg-amber-50 text-amber-800'
                            : isErr
                              ? 'border-red-500 bg-red-50 text-red-600'
                              : filled
                                ? 'border-stone-900 bg-stone-900 text-white'
                                : 'border-stone-300 bg-stone-50 text-transparent'
                      }`}
                    >
                      {filled ? userInput[letterIdx] : ''}
                    </div>
                  )
                })}
            </div>

            {status === 'success' && (
              <p className="text-center text-xs font-bold text-emerald-600">
                Верно! +10
              </p>
            )}
          </div>

          {status === 'success' || status === 'revealed' ? (
            <button
              type="button"
              onClick={() => {
                sfx.playClick()
                if (currentIndex >= activeBatch.length - 1) {
                  setIsBatchFinished(true)
                } else {
                  setCurrentIndex((i) => i + 1)
                }
              }}
              className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-stone-900 py-3.5 text-sm font-semibold text-white hover:bg-stone-800"
            >
              Дальше <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-4 gap-2">
                {keyboardLetters.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => handleKey(l)}
                    className="h-12 rounded-xl border border-stone-200 bg-white text-base font-bold text-stone-800 shadow-xs transition hover:bg-stone-50 active:translate-y-0.5"
                  >
                    {l}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    sfx.playClick()
                    setUserInput((u) => u.slice(0, -1))
                  }}
                  className="flex h-12 items-center justify-center rounded-xl border border-stone-200 bg-stone-100 text-stone-600 hover:bg-stone-200"
                  aria-label="Удалить букву"
                >
                  <Delete className="h-5 w-5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  sfx.playClick()
                  setStatus('revealed')
                  setUserInput(currentWord.term.toUpperCase().replace(/[^A-Z]/g, ''))
                }}
                className="w-full rounded-xl border border-stone-200 bg-white py-2.5 text-xs font-medium text-stone-500 hover:bg-stone-50"
              >
                Я забыл это слово (показать)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
