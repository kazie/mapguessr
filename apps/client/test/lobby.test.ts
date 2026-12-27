import { DEFAULT_SETTINGS, SettingsSchema } from '@mapguessr/shared'
import { describe, expect, it } from 'vitest'
import { poolWarning } from '@/lib/poolWarning.ts'
import { chosenOption, extraChoices, MAIN_CHOICES } from '@/lib/settingChoices.ts'

describe('the pool warning', () => {
  it('is silent when every question can be new', () => {
    expect(poolWarning({ unseen: 10, total: 40 }, 10)).toBeNull()
  })
  it('says when old questions will come back', () => {
    expect(poolWarning({ unseen: 4, total: 40 }, 10)).toContain('Only 4 are new')
    expect(poolWarning({ unseen: 0, total: 40 }, 10)).toContain('seen every matching question')
  })
  it('says when the game will be shorter', () => {
    expect(poolWarning({ unseen: 6, total: 6 }, 10)).toContain('Only 6 questions match')
  })
  it('says when there is nothing to play', () => {
    expect(poolWarning({ unseen: 0, total: 0 }, 10)).toContain('No questions match')
  })
})

describe('the settings on offer', () => {
  const all = [...MAIN_CHOICES, ...extraChoices(DEFAULT_SETTINGS)]

  it('cover every setting once', () => {
    expect(all.map(({ id }) => id).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort())
  })

  it('each give settings the server accepts, and show as chosen afterwards', () => {
    for (const choice of all) {
      for (const option of choice.options) {
        const settings = { ...DEFAULT_SETTINGS, ...option.change }
        expect(SettingsSchema.safeParse(settings).success).toBe(true)
        expect(chosenOption(choice, settings)).toBe(option)
      }
    }
  })

  it('leave out the talk time when the host sets the pace', () => {
    expect(extraChoices({ ...DEFAULT_SETTINGS, mode: 'hosted' }).map(({ id }) => id)).not.toContain('breakSec')
  })
})
