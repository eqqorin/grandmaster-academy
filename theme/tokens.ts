/** Shared Arena theme. CSS names follow --gm-{group}-{key}. */
export const colors = {
  canvas: '#101915', text: '#eef3ed', muted: '#bccfc1', surface: '#192720',
  border: '#32483c', divider: '#405447', control: '#30483b',
  accent: '#c8e9ac', contrast: '#10251c', warning: '#ffda8c', danger: '#ff9393',
  piece: '#111b17', light: '#e7dec8', dark: '#78977c', last: '#e9d465', target: '#af7521',
} as const

export const spacing = {
  xs: '3px', sm: '6px', md: '12px', lg: '16px', xl: '20px', xxl: '24px',
  gutter: '3vw', touch: '44px',
} as const

export const shadows = {
  panel: '0 4px 18px rgb(0 0 0 / 14%)',
  selection: `inset 0 0 0 4px ${colors.target}`,
  focus: `0 0 0 3px ${colors.accent}`,
} as const

export const radii = { clock: '6px', control: '9px', panel: '18px', pill: '999px' } as const

export const typography = {
  body: '16px system-ui', heading: 'Georgia, serif', title: '600 21px Georgia, serif',
  clock: 'bold 20px monospace', reading: '1.55', history: '1.7',
  mobileTitle: '17px', mobileHeading: '22px',
} as const

export const animations = {
  enter: 'gm-enter 180ms ease-out', pulse: 'gm-pulse 900ms ease-in-out infinite',
} as const

export const transitions = {
  control: 'background-color 120ms ease, color 120ms ease, opacity 120ms ease',
  panel: 'opacity 180ms ease-out, transform 180ms ease-out',
} as const

export const tokens = { colors, spacing, shadows, radii, typography, animations, transitions } as const
export type Theme = typeof tokens

function declarations(groups: Partial<Theme>, reduced = false): string {
  return Object.entries(groups).flatMap(([group, values]) =>
    Object.entries(values).map(([key, value]) =>
      `--gm-${group}-${key}: ${reduced ? 'none' : value};`
    )
  ).join('\n')
}

export const themeCSS = `
:root { ${declarations(tokens)} }
@keyframes gm-enter { from { opacity: 0 } to { opacity: 1 } }
@keyframes gm-pulse { 50% { opacity: .8 } }
@media (prefers-reduced-motion: reduce) {
  :root { ${declarations({ animations, transitions }, true)} }
}`
