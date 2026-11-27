import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Accent = 'terracotta' | 'rose' | 'sage'
export type ThemeMode = 'light' | 'dark'
export type ThemePreset = 'cozy' | 'winter' | 'spring'

interface ThemeContextValue {
  mode: ThemeMode
  accent: Accent
  preset: ThemePreset
  setMode: (mode: ThemeMode) => void
  setAccent: (accent: Accent) => void
  setPreset: (preset: ThemePreset) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, updateMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('us-theme-mode')
    return saved === 'dark' ? 'dark' : 'light'
  })
  const [accent, updateAccent] = useState<Accent>(() => {
    const saved = localStorage.getItem('us-theme-accent')
    return saved === 'rose' || saved === 'sage' ? saved : 'terracotta'
  })
  const [preset, updatePreset] = useState<ThemePreset>(() => {
    const saved = localStorage.getItem('us-theme-preset')
    return saved === 'winter' || saved === 'spring' ? saved : 'cozy'
  })

  const setMode = useCallback((value: ThemeMode) => updateMode(value), [])
  const setAccent = useCallback((value: Accent) => updateAccent(value), [])
  const setPreset = useCallback((value: ThemePreset) => updatePreset(value), [])

  useEffect(() => {
    document.documentElement.dataset.theme = mode
    document.documentElement.dataset.accent = accent
    document.documentElement.dataset.preset = preset
    document.documentElement.classList.toggle('dark', mode === 'dark')
    localStorage.setItem('us-theme-mode', mode)
    localStorage.setItem('us-theme-accent', accent)
    localStorage.setItem('us-theme-preset', preset)
  }, [mode, accent, preset])

  const value = useMemo(() => ({ mode, accent, preset, setMode, setAccent, setPreset }), [mode, accent, preset, setMode, setAccent, setPreset])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
