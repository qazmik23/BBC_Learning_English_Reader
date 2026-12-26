import { useEffect, useState, type MouseEvent } from 'react'
import {
  getLexilizeExportUrl,
  getVocabCount,
  getVocabDetail,
  listVocab,
  parseArticle,
  saveVocab,
  translateTerm,
} from './api/client'
import { ArticleReader } from './components/ArticleReader'
import { TopBar, type TranslationProvider } from './components/TopBar'
import { VocabularyDrawer } from './components/VocabularyDrawer'
import { WordModal } from './components/WordModal'
import { WordPopover } from './components/WordPopover'
import type {
  ActiveSelection,
  Segment,
  VocabExample,
  VocabListItem,
  VocabSaveRequest,
} from './types'

export function App() {
  const [title, setTitle] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [segments, setSegments] = useState<Segment[]>([])
  const [translationProvider, setTranslationProvider] =
    useState<TranslationProvider>('dictionary')

  const [loadingArticle, setLoadingArticle] = useState(false)
  const [articleError, setArticleError] = useState<string | null>(null)

  const [selection, setSelection] = useState<ActiveSelection | null>(null)
  const [translating, setTranslating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [popoverTranslation, setPopoverTranslation] = useState<string | null>(null)
  const [popoverError, setPopoverError] = useState<string | null>(null)
  const [modalInitialData, setModalInitialData] = useState<{
    term: string
    lemma: string
    phrase_type: string
    translation: string
    source_url: string
    examples: VocabExample[]
  } | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)
  const [totalVocabCount, setTotalVocabCount] = useState(0)
  const [vocabOpen, setVocabOpen] = useState(false)
  const [vocabItems, setVocabItems] = useState<VocabListItem[]>([])
  const [vocabLoading, setVocabLoading] = useState(false)
  const [vocabError, setVocabError] = useState<string | null>(null)

  useEffect(() => {
    void getVocabCount()
      .then(setTotalVocabCount)
      .catch(() => {})
  }, [])

  const runParse = async (req: { url?: string; text?: string; topic?: string }) => {
    setLoadingArticle(true)
    setArticleError(null)
    setSelection(null)
    try {
      const data = await parseArticle(req)
      setTitle(data.title)
      setSourceUrl(data.source_url)
      setSegments(data.segments)
    } catch (err) {
      setArticleError(err instanceof Error ? err.message : 'Ошибка загрузки статьи')
    } finally {
      setLoadingArticle(false)
    }
  }

  const handleChangeTranslationProvider = (provider: TranslationProvider) => {
    setTranslationProvider(provider)
    setSelection(null)
    setSegments((prev) =>
      prev.map((seg) =>
        !seg.in_vocab && seg.type === 'word'
          ? { ...seg, translation: null }
          : seg,
      ),
    )
  }

  const handleSelectSegment = async (
    index: number,
    segment: Segment,
    event: MouseEvent<HTMLButtonElement>,
  ) => {
    const rect = event.currentTarget.getBoundingClientRect()
    setSelection({
      index,
      segment,
      rect: { top: rect.top, left: rect.left, bottom: rect.bottom },
    })
    setPopoverError(null)

    if (segment.translation) {
      setPopoverTranslation(segment.translation)
      setTranslating(false)
      return
    }

    setPopoverTranslation(null)
    setTranslating(true)
    try {
      const res = await translateTerm(
        segment.text,
        segment.context_sentence || '',
        translationProvider,
      )
      setPopoverTranslation(res.translation)
      setSegments((prev) =>
        prev.map((seg, i) =>
          i === index ? { ...seg, translation: res.translation } : seg,
        ),
      )
    } catch (err) {
      setPopoverError(err instanceof Error ? err.message : 'Ошибка перевода')
    } finally {
      setTranslating(false)
    }
  }

  const loadVocabularyDrawer = async () => {
    setVocabOpen(true)
    setVocabLoading(true)
    setVocabError(null)
    try {
      const items = await listVocab()
      setVocabItems(items)
    } catch (err) {
      setVocabError(err instanceof Error ? err.message : 'Ошибка загрузки словаря')
    } finally {
      setVocabLoading(false)
    }
  }

  const handleSelectVocabItem = async (item: VocabListItem) => {
    setModalError(null)
    try {
      const detail = await getVocabDetail(item.term)
      setModalInitialData({
        term: detail.term,
        lemma: detail.lemma || '',
        phrase_type: detail.phrase_type || '',
        translation: detail.translation,
        source_url: detail.source_url || '',
        examples:
          detail.examples.length > 0
            ? detail.examples
            : detail.context_example
              ? [{ original_text: detail.context_example, translation: '' }]
              : [],
      })
    } catch {
      setModalInitialData({
        term: item.term,
        lemma: item.lemma || '',
        phrase_type: item.phrase_type || '',
        translation: item.translation,
        source_url: item.source_url || '',
        examples: item.context_example
          ? [{ original_text: item.context_example, translation: '' }]
          : [],
      })
    }
  }

  const handleOpenCard = async () => {
    if (!selection) return
    setModalError(null)
    const seg = selection.segment
    const baseData = {
      term: seg.text,
      lemma: seg.lemma || '',
      phrase_type: seg.phrase_type || '',
      translation: popoverTranslation || seg.translation || '',
      source_url: sourceUrl,
      examples: seg.context_sentence
        ? [{ original_text: seg.context_sentence, translation: '' }]
        : [],
    }

    if (seg.in_vocab) {
      try {
        const detail = await getVocabDetail(seg.text)
        setModalInitialData({
          term: detail.term,
          lemma: detail.lemma || baseData.lemma,
          phrase_type: detail.phrase_type || baseData.phrase_type,
          translation: detail.translation,
          source_url: detail.source_url || sourceUrl,
          examples:
            detail.examples.length > 0 ? detail.examples : baseData.examples,
        })
        return
      } catch {
        // Fallback to segment data if detail fetch fails
      }
    }

    setModalInitialData(baseData)
  }

  const handleSaveToVocab = async (payload: VocabSaveRequest) => {
    setSaving(true)
    setModalError(null)
    try {
      await saveVocab(payload)

      const normalized = payload.term.toLowerCase()
      setSegments((prev) =>
        prev.map((seg) =>
          seg.text.toLowerCase() === normalized
            ? {
                ...seg,
                in_vocab: true,
                translation: payload.translation,
                lemma: payload.lemma || seg.lemma,
                phrase_type: payload.phrase_type || seg.phrase_type,
              }
            : seg,
        ),
      )
      setSelection((prev) =>
        prev && prev.segment.text.toLowerCase() === normalized
          ? {
              ...prev,
              segment: {
                ...prev.segment,
                in_vocab: true,
                translation: payload.translation,
              },
            }
          : prev,
      )
      setPopoverTranslation(payload.translation)
      setModalInitialData(null)
      void getVocabCount()
        .then(setTotalVocabCount)
        .catch(() => {})
      if (vocabOpen) {
        void listVocab()
          .then(setVocabItems)
          .catch(() => {})
      }
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Ошибка сохранения')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-16">
      <TopBar
        loading={loadingArticle}
        vocabCount={totalVocabCount}
        sourceUrl={sourceUrl}
        translationProvider={translationProvider}
        onChangeTranslationProvider={handleChangeTranslationProvider}
        onOpenVocabulary={() => void loadVocabularyDrawer()}
        onLoadUrl={(url) => void runParse({ url })}
        onLoadText={(text, topic) => void runParse({ text, topic })}
        exportHref={getLexilizeExportUrl(sourceUrl)}
      />

      <main className="mx-auto max-w-4xl px-4 pt-8">
        {articleError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {articleError}
          </div>
        )}

        {segments.length > 0 ? (
          <ArticleReader
            title={title}
            segments={segments}
            activeIndex={selection?.index ?? null}
            onSelectSegment={handleSelectSegment}
          />
        ) : (
          <div className="mx-auto max-w-2xl rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-16 text-center text-stone-500">
            Вставьте текст (или нажмите <span className="font-medium text-stone-800">«Эталон Arnold»</span>) либо переключитесь на <span className="font-medium text-stone-800">URL</span>.
          </div>
        )}
      </main>

      {selection && (
        <WordPopover
          selection={selection}
          translating={translating}
          translation={popoverTranslation}
          error={popoverError}
          onOpenCard={() => void handleOpenCard()}
          onClose={() => setSelection(null)}
        />
      )}

      {vocabOpen && (
        <VocabularyDrawer
          items={vocabItems}
          loading={vocabLoading}
          error={vocabError}
          onSelectItem={(item) => void handleSelectVocabItem(item)}
          onClose={() => setVocabOpen(false)}
        />
      )}

      {modalInitialData && (
        <WordModal
          initialData={modalInitialData}
          saving={saving}
          error={modalError}
          onSave={(payload) => void handleSaveToVocab(payload)}
          onClose={() => setModalInitialData(null)}
        />
      )}
    </div>
  )
}

export default App
