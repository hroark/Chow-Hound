export type AppTheme = 'member' | 'admin'

const THEME_COLORS: Record<AppTheme, string> = {
  member: '#f4efe6',
  admin: '#f6e9f8',
}

export function applyTheme(theme: AppTheme) {
  document.documentElement.dataset.theme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', THEME_COLORS[theme])
}
