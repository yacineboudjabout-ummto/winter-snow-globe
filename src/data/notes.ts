/**
 * Everything written in the app lives here. Edit freely.
 */

/** Engraved on the brass plaque. */
export const ENGRAVING = 'Winter'

export const HEADER = 'For You'
export const SUBTITLE = 'Winter Wonderland ✦'

export interface Note {
  /** Which glowing orb opens this note. */
  id: 'cabin' | 'tree' | 'sky'
  title: string
  message: string
}

export const notes: Note[] = [
  {
    id: 'cabin',
    title: 'Come in and warm up',
    message: 'The fire is lit, the cocoa is warm, and the best seat by the window is saved for you.',
  },
  {
    id: 'tree',
    title: 'Under the pine',
    message: 'Wishing you slow mornings, fresh snow, good food, and zero alarm clocks.',
  },
  {
    id: 'sky',
    title: 'A little light',
    message: 'This one is yours. It stays lit all winter, just in case you need some extra sparkle.',
  },
]
