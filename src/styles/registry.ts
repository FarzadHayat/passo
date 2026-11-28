import type {
  DanceFamilyId,
  DanceFamilyMeta,
  DanceStyleDefinition,
} from '../types/music'
import { ZOUK_LAMBADA_STYLES } from './zoukLambada'

export const DANCE_FAMILIES: readonly DanceFamilyMeta[] = [
  { id: 'zouk-lambada', name: 'Zouk & Lambada', available: true },
  { id: 'bachata', name: 'Bachata', available: false },
  { id: 'salsa', name: 'Salsa', available: false },
  { id: 'kizomba', name: 'Kizomba', available: false },
  { id: 'wcs', name: 'West Coast Swing', available: false },
]

export const DEFAULT_STYLE_ID = 'club-zouk'

const styleRegistry = new Map<string, DanceStyleDefinition>()

for (const style of ZOUK_LAMBADA_STYLES) {
  styleRegistry.set(style.id, style)
}

export function registerDanceStyle(style: DanceStyleDefinition): void {
  styleRegistry.set(style.id, style)
}

export function getAllStyles(): readonly DanceStyleDefinition[] {
  return Array.from(styleRegistry.values())
}

export function getStylesByFamily(
  family: DanceFamilyId,
): readonly DanceStyleDefinition[] {
  return Array.from(styleRegistry.values()).filter((style) => style.family === family)
}

export function getStyleById(id: string): DanceStyleDefinition {
  const found = styleRegistry.get(id)
  if (found) {
    return found
  }
  const fallback = styleRegistry.get(DEFAULT_STYLE_ID)
  if (fallback) {
    return fallback
  }
  const first = styleRegistry.values().next().value
  if (!first) {
    throw new Error('No dance styles registered')
  }
  return first
}
