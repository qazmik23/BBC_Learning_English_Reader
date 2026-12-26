export type SegmentType = 'text' | 'word' | 'phrase' | 'entity'
export type FrequencyLevel = 'high' | 'medium' | 'low'
export type EntityCategory = 'PERSON' | 'GEO' | 'EVENT' | 'ORG'

export interface Segment {
  text: string
  type: SegmentType
  frequency: FrequencyLevel | null
  in_vocab: boolean
  translation: string | null
  lemma: string | null
  phrase_type: string | null
  entity_category?: EntityCategory | null
  ru_label?: string | null
  context_sentence: string | null
}

export interface ParseResponse {
  title: string
  source_url: string
  segments: Segment[]
}

export interface TranslateResponse {
  term: string
  translation: string
}

export interface VocabExample {
  original_text: string
  translation: string
}

export interface VocabSaveRequest {
  term: string
  translation: string
  context_example: string
  source_url: string
  lemma?: string
  phrase_type?: string
  is_active?: boolean
  examples?: VocabExample[]
}

export interface VocabCardDetail {
  id: number
  term: string
  lemma: string | null
  phrase_type: string | null
  translation: string
  context_example: string
  source_url: string
  progress?: number
  is_active?: boolean
  examples: VocabExample[]
}

export interface VocabListItem {
  id: number
  term: string
  lemma: string | null
  phrase_type: string | null
  translation: string
  context_example: string
  source_url: string
  progress?: number
  is_active?: boolean
  created_at: string
}

export interface SavedArticleItem {
  id: number
  source_url: string
  title: string
  created_at: string
}

export interface ActiveSelection {
  index: number
  segment: Segment
  rect: {
    top: number
    left: number
    bottom: number
  }
}
