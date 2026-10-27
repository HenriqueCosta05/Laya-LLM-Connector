import { alpha, createTheme } from '@mui/material/styles'
import type { Theme } from '@mui/material/styles'
import { px, tokens } from '@laya/tokens'
import type { ColorScheme } from '@laya/tokens'
import type { Tone } from '@laya/contracts'

// Every value comes from @laya/tokens, generated from the repository's DESIGN.md:
// change the design system there and run `pnpm contracts`, never here.

export type ColorMode = ColorScheme

/* ---------- module augmentation ---------- */

declare module '@mui/material/styles' {
  interface PaletteColor {
    /** Soft background for tinted tiles, tags and selected items. */
    surface: string
    /** Text and icons on `surface`. */
    ink: string
  }
  interface SimplePaletteColorOptions {
    surface?: string
    ink?: string
  }
  interface TypeBackground {
    /** Menus, popovers, tags, chart grid fills. */
    raised: string
  }
  interface Palette {
    /** Borders of inputs and outlined controls. */
    outline: string
    focusRing: string
  }
  interface PaletteOptions {
    outline?: string
    focusRing?: string
  }
  interface TypographyVariants {
    code: React.CSSProperties
    axis: React.CSSProperties
  }
  interface TypographyVariantsOptions {
    code?: React.CSSProperties
    axis?: React.CSSProperties
  }
}

declare module '@mui/material/Typography' {
  interface TypographyPropsVariantOverrides {
    code: true
    axis: true
  }
}

/* ---------- tokens ---------- */

const { rounded, typography: type } = tokens

export const radius = {
  xs: px(rounded.xs),
  sm: px(rounded.sm),
  md: px(rounded.md),
  pill: px(rounded.pill),
  tag: px(rounded.tag),
} as const

export const zIndex = {
  appBar: 1100,
  drawer: 1200,
  modal: 1300,
  snackbar: 1400,
  tooltip: 1500,
} as const

type TypeToken = (typeof type)[keyof typeof type]

const font = (t: TypeToken) => ({
  fontFamily: t.fontFamily,
  fontSize: t.fontSize,
  fontWeight: t.fontWeight,
  ...('lineHeight' in t ? { lineHeight: t.lineHeight } : {}),
  ...('letterSpacing' in t ? { letterSpacing: t.letterSpacing } : {}),
})

/** Palette key that carries each semantic tone of @laya/contracts. */
const TONE_PALETTE = {
  ok: 'success',
  warn: 'warning',
  bad: 'error',
  info: 'info',
  neutral: 'secondary',
  accent: 'primary',
} as const satisfies Record<Tone, string>

export const toneColor = (theme: Theme, tone: Tone) =>
  theme.palette[TONE_PALETTE[tone]]

/* ---------- theme ---------- */

export function createAppTheme(mode: ColorMode = 'dark'): Theme {
  const c = tokens.colors[mode]
  const onAccent = mode === 'dark' ? c.bg : c.panel
  const focus = { outline: `2px solid ${c.accent}`, outlineOffset: 2 }

  return createTheme({
    palette: {
      mode,
      primary: {
        main: c.accent,
        contrastText: onAccent,
        surface: c['accent-soft'],
        ink: c.accent,
      },
      secondary: {
        main: c.neutral,
        contrastText: onAccent,
        surface: c.raise,
        ink: c['ink-2'],
      },
      success: {
        main: c.ok,
        contrastText: onAccent,
        surface: c['ok-soft'],
        ink: c.ok,
      },
      warning: {
        main: c.warn,
        contrastText: onAccent,
        surface: c['warn-soft'],
        ink: c['warn-ink'],
      },
      error: {
        main: c.bad,
        contrastText: onAccent,
        surface: c['bad-soft'],
        ink: c.bad,
      },
      info: {
        main: c.info,
        contrastText: onAccent,
        surface: alpha(c.info, mode === 'dark' ? 0.15 : 0.1),
        ink: c.info,
      },
      background: { default: c.bg, paper: c.panel, raised: c.raise },
      text: { primary: c.ink, secondary: c['ink-2'], disabled: c['ink-3'] },
      divider: c.line,
      outline: c['ink-3'],
      focusRing: c.accent,
      action: {
        hover: alpha(c.ink, 0.06),
        selected: c.raise,
        hoverOpacity: 0.06,
        selectedOpacity: 0.12,
      },
      contrastThreshold: 4.5,
    },
    shape: { borderRadius: radius.sm },
    spacing: 8,
    breakpoints: { values: { xs: 0, sm: 600, md: 900, lg: 1200, xl: 1536 } },
    zIndex,
    typography: {
      fontFamily: type.body.fontFamily,
      fontWeightRegular: 400,
      fontWeightMedium: 500,
      fontWeightBold: 600,
      h1: font(type.headline),
      h2: font(type.headline),
      h3: font(type.headline),
      h4: font(type.headline),
      h5: font(type.title),
      h6: font(type['title-widget']),
      subtitle1: font(type.title),
      subtitle2: font(type.label),
      body1: font(type.body),
      body2: font(type.body),
      button: { ...font(type.label), textTransform: 'none' },
      caption: font(type.caption),
      overline: { ...font(type.label), textTransform: 'none' },
      code: font(type.mono),
      axis: font(type.axis),
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          // Browser-drawn surfaces (scrollbars, form accents, caret, selection) follow the palette.
          html: {
            colorScheme: mode,
            accentColor: c.accent,
            caretColor: c.accent,
            scrollbarColor: `${c.line} transparent`,
          },
          '::selection': {
            backgroundColor: alpha(c.accent, 0.32),
            color: c.ink,
          },
          // Every type token in DESIGN.md sets tnum: numbers line up everywhere.
          body: {
            WebkitFontSmoothing: 'antialiased',
            fontVariantNumeric: 'tabular-nums',
          },
          '.fa-num': { fontVariantNumeric: 'tabular-nums' },
          code: { fontFamily: type.mono.fontFamily, fontSize: '0.95em' },
        },
      },
      MuiButtonBase: {
        styleOverrides: { root: { '&.Mui-focusVisible': focus } },
      },
      MuiPaper: {
        // Depth comes from the bg/panel/raise steps, not MUI's white overlay or shadows.
        styleOverrides: { root: { backgroundImage: 'none' } },
      },
      MuiMenu: {
        styleOverrides: {
          paper: { backgroundColor: c.raise, borderRadius: radius.md },
        },
      },
      MuiPopover: {
        styleOverrides: {
          paper: { backgroundColor: c.raise, borderRadius: radius.md },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderBottomColor: c.line,
            padding: '8px 10px',
            fontSize: type.body.fontSize,
          },
          head: {
            color: c['ink-2'],
            fontWeight: type.label.fontWeight,
            fontSize: type.label.fontSize,
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: c.raise,
            color: c.ink,
            border: `1px solid ${c.line}`,
            fontSize: type.caption.fontSize,
          },
        },
      },
    },
  })
}

export const darkTheme = createAppTheme('dark')
export const lightTheme = createAppTheme('light')
