import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'toolbox:pinned:v1'

function readPinned(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === null) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

export function usePinnedTools() {
  const [pinned, setPinned] = useState<string[]>(readPinned)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pinned))
    } catch {
      // 隐私模式下 localStorage 可能不可用，忽略即可
    }
  }, [pinned])

  const togglePin = useCallback((id: string) => {
    setPinned((current) => (current.includes(id) ? current.filter((item) => item !== id) : [id, ...current]))
  }, [])

  const isPinned = useCallback((id: string) => pinned.includes(id), [pinned])

  return { pinned, togglePin, isPinned }
}
