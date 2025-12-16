import { create } from 'zustand'
import { Currency, FieldMapping, MappedRow, WeightConfig } from '@/types'

export interface VideoItem {
  id: string
  fileName: string
  fileSize: number
  url: string
  uploadedAt: number
}

type DataState = {
  rawHeaders: string[]
  mappedRows: MappedRow[]
  droppedCount: number
  mapping: FieldMapping | null
  weights: WeightConfig
  currency: Currency
  goal: 'conversion' | 'view'
  dataSource: 'ttcx' | 'tiktok'
  videos: VideoItem[]
}

type Actions = {
  setHeaders: (headers: string[]) => void
  setData: (rows: MappedRow[], droppedCount: number) => void
  setMapping: (m: FieldMapping) => void
  setWeights: (w: WeightConfig) => void
  setCurrency: (c: Currency) => void
  setGoal: (g: 'conversion' | 'view') => void
  setDataSource: (ds: 'ttcx' | 'tiktok') => void
  setVideos: (videos: VideoItem[]) => void
  addVideo: (video: VideoItem) => void
  removeVideo: (videoId: string) => void
  hydrate: () => void
}

const defaultWeights: WeightConfig = { wCpa: 0.3, wCtr: 0, wCvr: 0.2, wConversions: 0.5, volumeTempering: false }

export const useAppStore = create<DataState & Actions>((set, get) => ({
  rawHeaders: [],
  mappedRows: [],
  droppedCount: 0,
  mapping: null,
  weights: defaultWeights,
  currency: 'USD',
  goal: 'conversion',
  dataSource: 'ttcx',
  videos: [],

  setHeaders: (headers) => set({ rawHeaders: headers }),
  setData: (rows, droppedCount) => set({ mappedRows: rows, droppedCount }),
  setMapping: (m) => {
    set({ mapping: m })
    if (typeof window !== 'undefined') localStorage.setItem('mapping', JSON.stringify(m))
  },
  setWeights: (w) => {
    set({ weights: w })
    if (typeof window !== 'undefined') localStorage.setItem('weights', JSON.stringify(w))
  },
  setCurrency: (c) => {
    set({ currency: c })
    if (typeof window !== 'undefined') localStorage.setItem('currency', c)
  },
  setGoal: (g) => {
    set({ goal: g })
    if (typeof window !== 'undefined') localStorage.setItem('goal', g)
  },
  setDataSource: (ds) => {
    set({ dataSource: ds })
    if (typeof window !== 'undefined') localStorage.setItem('dataSource', ds)
  },
  setVideos: (videos) => {
    set({ videos })
  },
  addVideo: (video) => {
    set((state) => ({ videos: [...state.videos, video] }))
  },
  removeVideo: (videoId) => {
    set((state) => {
      const video = state.videos.find(v => v.id === videoId)
      if (video) {
        URL.revokeObjectURL(video.url)
      }
      return { videos: state.videos.filter(v => v.id !== videoId) }
    })
  },
  hydrate: () => {
    if (typeof window === 'undefined') return
    const m = localStorage.getItem('mapping')
    const w = localStorage.getItem('weights')
    const c = localStorage.getItem('currency')
    const g = localStorage.getItem('goal')
    if (m) set({ mapping: JSON.parse(m) })
    // Only load weights from localStorage if they exist, otherwise use defaults
    if (w) {
      try {
        const parsedWeights = JSON.parse(w)
        // Check if the stored weights have the new structure (wCvr exists)
        if (parsedWeights.wCvr !== undefined) {
          set({ weights: parsedWeights })
        } else {
          // Old weights format, use defaults
          set({ weights: defaultWeights })
        }
      } catch {
        set({ weights: defaultWeights })
      }
    }
    if (c) set({ currency: c as any })
    if (g === 'conversion' || g === 'view') set({ goal: g })
    const ds = localStorage.getItem('dataSource')
    if (ds === 'ttcx' || ds === 'tiktok') set({ dataSource: ds })
  },
}))


