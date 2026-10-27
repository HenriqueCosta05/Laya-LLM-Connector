export { tokens } from './tokens.gen.ts'
export type { ColorScheme, Tokens } from './tokens.gen.ts'

/** '14px' -> 14, for platforms that take unitless numbers (MUI spacing, React Native). */
export const px = (value: string): number => Number.parseFloat(value)
