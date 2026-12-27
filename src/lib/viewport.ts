const FIELD = 'input, select, textarea'

function isField(target: EventTarget | null): target is HTMLElement {
  return target instanceof HTMLElement && target.matches(FIELD)
}

function reveal(field: HTMLElement) {
  field.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

export function bindAppViewport() {
  const root = document.documentElement

  const sync = () => {
    const viewport = window.visualViewport
    const height = viewport?.height ?? window.innerHeight
    const offsetTop = viewport?.offsetTop ?? 0
    root.style.setProperty('--vv-height', `${Math.round(height)}px`)
    root.style.setProperty('--vv-offset-top', `${Math.round(offsetTop)}px`)
    const active = document.activeElement
    if (isField(active)) reveal(active)
  }

  sync()
  window.visualViewport?.addEventListener('resize', sync)
  window.visualViewport?.addEventListener('scroll', sync)
  window.addEventListener('resize', sync)
  window.addEventListener('orientationchange', sync)

  document.addEventListener('focusin', (event) => {
    if (!isField(event.target)) return
    const field = event.target
    reveal(field)
    window.setTimeout(() => reveal(field), 50)
    window.setTimeout(() => reveal(field), 300)
  })
}
