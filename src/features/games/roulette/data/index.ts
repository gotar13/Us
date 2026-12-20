import type { RouletteActivity, RouletteCategory } from '../../../../types'
import cozyHome from './cozyHome.json'
import creativeDiy from './creativeDiy.json'
import deepTalks from './deepTalks.json'
import foodCooking from './foodCooking.json'
import longDistance from './longDistance.json'
import outdoorAdventure from './outdoorAdventure.json'
import spontaneousSilly from './spontaneousSilly.json'

export const ROULETTE_CATEGORIES: RouletteCategory[] = [
  'Cozy at Home',
  'Long-Distance / Virtual',
  'Food & Cooking',
  'Outdoor & Adventure',
  'Creative & DIY',
  'Deep Talks & Connection',
  'Spontaneous & Silly',
]

export const ROULETTE_ACTIVITIES: RouletteActivity[] = [
  ...(cozyHome as RouletteActivity[]),
  ...(longDistance as RouletteActivity[]),
  ...(foodCooking as RouletteActivity[]),
  ...(outdoorAdventure as RouletteActivity[]),
  ...(creativeDiy as RouletteActivity[]),
  ...(deepTalks as RouletteActivity[]),
  ...(spontaneousSilly as RouletteActivity[]),
]
