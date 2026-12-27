/** Text comparison for the checks: leaks, names on a page and duplicates. */

const LETTERS: Record<string, string> = { ø: 'o', æ: 'ae', œ: 'oe', ł: 'l', ß: 'ss', þ: 'th', ð: 'd', đ: 'd', ı: 'i' }

/** Lower case, no accents, possessives or punctuation, single spaces: "Malmö's port" → "malmo port". */
export function fold(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[øæœłßþðđı]/g, (letter) => LETTERS[letter])
    .replace(/['’]s\b/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** Whether `text` contains `phrase` as whole words. */
export function mentions(text: string, phrase: string): boolean {
  const wanted = fold(phrase)
  return wanted !== '' && ` ${fold(text)} `.includes(` ${wanted} `)
}

const STOPWORDS = new Set(
  `a an and are as at be been by did do does for from had has have in into is it its of on or that the their them they
  this to was were what when where which who with`.split(/\s+/),
)

const contentWords = (text: string) =>
  fold(text)
    .split(' ')
    .filter((word) => word && !STOPWORDS.has(word))

function trigrams(text: string): Set<string> {
  const padded = ` ${text} `
  return new Set(Array.from({ length: Math.max(0, padded.length - 2) }, (_, i) => padded.slice(i, i + 3)))
}

function overlap(a: Set<string>, b: Set<string>): number {
  const union = a.union(b).size
  return union === 0 ? 0 : a.intersection(b).size / union
}

/** 0 to 1: shared words and shared letter groups count equally, so inflections don't hide a rewording. */
export function similarity(a: string, b: string): number {
  const [wordsA, wordsB] = [contentWords(a), contentWords(b)]
  return (
    (overlap(new Set(wordsA), new Set(wordsB)) + overlap(trigrams(wordsA.join(' ')), trigrams(wordsB.join(' ')))) / 2
  )
}

/** Whether every word of `name` that carries meaning is in `text`: "the stadium in Mudville" names "Mudville Stadium". */
export function wordsPresent(text: string, name: string): boolean {
  const words = contentWords(name)
  const present = new Set(contentWords(text))
  return words.length > 0 && words.every((word) => present.has(word))
}
