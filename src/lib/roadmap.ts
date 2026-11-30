export type RoadmapItemStatus = 'planned' | 'in_progress' | 'shipped'

export interface RoadmapItem {
  id: number
  status: RoadmapItemStatus
  public_title: string
  public_title_hi: string | null
  public_note: string | null
  release_id: string | null
  created_at: string
  updated_at: string
  vote_count: number
  voted: boolean
}

export interface RoadmapPayload {
  items: RoadmapItem[]
  counts: {
    planned: number
    in_progress: number
    shipped: number
  }
}

export const EMPTY_ROADMAP: RoadmapPayload = {
  items: [],
  counts: { planned: 0, in_progress: 0, shipped: 0 },
}

export const ROADMAP_SECTIONS: { id: RoadmapItemStatus; en: string; hi: string }[] = [
  { id: 'in_progress', en: 'In progress', hi: 'काम चल रहा है' },
  { id: 'planned', en: 'Planned', hi: 'नियोजित' },
  { id: 'shipped', en: 'Shipped', hi: 'रिलीज़ हो गया' },
]

export const roadmapTitle = (
  item: Pick<RoadmapItem, 'public_title' | 'public_title_hi'>,
  language: 'en' | 'hi'
) => (language === 'hi' && item.public_title_hi ? item.public_title_hi : item.public_title)

export const isRoadmapItemStatus = (value: unknown): value is RoadmapItemStatus =>
  value === 'planned' || value === 'in_progress' || value === 'shipped'
