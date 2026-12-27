import { readStored, writeStored } from './storage.ts'

const STORAGE_KEY = 'mapguessr.name'

export const rememberedName = (): string => readStored(STORAGE_KEY) ?? ''
export const rememberName = (name: string): void => writeStored(STORAGE_KEY, name)
