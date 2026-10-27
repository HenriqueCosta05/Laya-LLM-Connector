import { styled } from '@mui/material/styles'

/**
 * Style kit shared by the SVG charts. Charts draw at their measured width (no viewBox
 * scaling), so axis text keeps its size on phones instead of shrinking with the plot.
 */
export const ChartBox = styled('div')({ width: '100%', minWidth: 0 })

export const Svg = styled('svg')(({ theme }) => ({
  display: 'block',
  overflow: 'visible',
  '& text': {
    ...theme.typography.axis,
    fill: theme.palette.text.secondary,
  },
  '& .grid': { stroke: theme.palette.divider, strokeWidth: 1 },
  '& .limit': {
    stroke: theme.palette.error.main,
    strokeWidth: 1.5,
    strokeDasharray: '5 4',
  },
  '& text.limit': { fill: theme.palette.error.main, stroke: 'none' },
  '& .path': {
    fill: 'none',
    stroke: theme.palette.text.disabled,
    strokeWidth: 1,
    opacity: 0.6,
  },
}))

export const ChartNote = styled('p')(({ theme }) => ({
  ...theme.typography.caption,
  margin: theme.spacing(1, 0, 0),
  color: theme.palette.text.secondary,
}))
