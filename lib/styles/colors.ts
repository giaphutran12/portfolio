export const colors = {
  background: '#0a0a08',
  text: '#e8e3d9',
  gold: '#c8a97e',
} as const

export const themes = {
  dark: {
    primary: colors.background,
    secondary: colors.text,
    contrast: colors.gold,
  },
} as const
