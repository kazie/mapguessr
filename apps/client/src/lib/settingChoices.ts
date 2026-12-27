import { MAX_SPEED_BONUS, type Settings } from '@mapguessr/shared'

export interface SettingOption {
  id: string
  label: string
  explain: string
  isIn(settings: Settings): boolean
  change: Partial<Settings>
}

export interface SettingChoice {
  id: keyof Settings
  label: string
  options: SettingOption[]
}

function choice<K extends keyof Settings>(
  key: K,
  label: string,
  options: { value: Settings[K]; label: string; explain: string }[],
): SettingChoice {
  return {
    id: key,
    label,
    options: options.map(({ value, ...text }) => ({
      ...text,
      id: String(value),
      isIn: (settings) => settings[key] === value,
      change: { [key]: value },
    })),
  }
}

export const chosenOption = ({ options }: SettingChoice, settings: Settings): SettingOption | undefined =>
  options.find((option) => option.isIn(settings))

export const MAIN_CHOICES: readonly SettingChoice[] = [
  choice('mode', 'Who plays', [
    { value: 'battle', label: 'Everyone', explain: 'The host plays too. Nobody knows the questions beforehand.' },
    {
      value: 'hosted',
      label: 'All but the host',
      explain: 'The host sets the pace instead of playing, and gets no answers early.',
    },
  ]),
  choice('region', 'Where', [
    { value: 'mix', label: 'Mixed', explain: 'All over the world, with extra from the Nordics and Europe.' },
    { value: 'world', label: 'Worldwide', explain: 'Every part of the world comes up equally often.' },
    { value: 'europe', label: 'Europe', explain: 'Only places in Europe, the Nordics included.' },
    { value: 'nordics', label: 'Nordics', explain: 'Only places in the Nordic countries.' },
  ]),
  choice('difficulty', 'How hard', [
    { value: 'any', label: 'Any', explain: 'Easy, normal and hard questions mixed.' },
    { value: 'easy', label: 'Easy', explain: 'Things most people have heard of.' },
    { value: 'normal', label: 'Normal', explain: 'You may know it, or can work out roughly where it is.' },
    { value: 'hard', label: 'Hard', explain: 'Little-known places. Expect to be far off.' },
  ]),
  choice('darkestTone', 'How dark', [
    { value: 'light', label: 'Light only', explain: 'Family friendly. No wars, crimes or disasters.' },
    {
      value: 'dark-history',
      label: 'Old tragedies',
      explain: 'Light questions, plus wars and disasters from long ago.',
    },
    { value: 'dark-recent', label: 'Recent too', explain: 'Everything, including tragedies people here may remember.' },
  ]),
  choice('rounds', 'Questions', [
    { value: 5, label: '5', explain: 'A short game, about 8 minutes.' },
    { value: 10, label: '10', explain: 'About a quarter of an hour.' },
    { value: 15, label: '15', explain: 'A long game, close to half an hour.' },
  ]),
]

const TALK_TIME = choice('breakSec', 'Time to talk after an answer', [
  { value: 15, label: '15 s', explain: 'The next question comes 15 seconds after each answer.' },
  { value: 30, label: '30 s', explain: 'The next question comes 30 seconds after each answer.' },
  { value: 60, label: '60 s', explain: 'The next question comes a minute after each answer.' },
  { value: null, label: 'Host decides', explain: 'The next question waits until the host taps Next.' },
])

const EXTRA_CHOICES: readonly SettingChoice[] = [
  choice('doubleFinal', 'Double final', [
    { value: true, label: 'On', explain: 'The last question gives double points, so the lead can change.' },
    { value: false, label: 'Off', explain: 'All questions count the same.' },
  ]),
  choice('speedBonus', 'Speed bonus', [
    {
      value: true,
      label: 'On',
      explain: `Up to ${MAX_SPEED_BONUS} extra points for locking in early. A pin far away gets almost none.`,
    },
    { value: false, label: 'Off', explain: 'Only the distance counts, not how fast you are.' },
  ]),
  choice('circles', 'Confidence circle', [
    {
      value: true,
      label: 'On',
      explain: 'Draw a circle around your pin. The smaller it is, the more it gives if it holds the answer.',
    },
    { value: false, label: 'Off', explain: 'Players only place a pin.' },
  ]),
  choice('globe', 'Globe', [
    { value: true, label: 'On', explain: 'Questions about the whole world use a 3D globe you can spin.' },
    { value: false, label: 'Off', explain: 'The world is always a flat map.' },
  ]),
  choice('guessSec', 'Time to place a pin', [
    { value: 30, label: '30 s', explain: 'Quick. Best when everyone knows the game.' },
    { value: 45, label: '45 s', explain: 'Enough to find the place and zoom in.' },
    { value: 60, label: '60 s', explain: 'Some time to think it over.' },
    { value: 90, label: '90 s', explain: 'Plenty of time to look around.' },
  ]),
  TALK_TIME,
]

/** Hosted games always wait for the host, so the talk time does nothing there. */
export const extraChoices = ({ mode }: Settings): readonly SettingChoice[] =>
  mode === 'hosted' ? EXTRA_CHOICES.filter((extra) => extra !== TALK_TIME) : EXTRA_CHOICES
