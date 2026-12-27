import { IncomingMessage } from 'node:http'
import { Socket } from 'node:net'
import { expect, it } from 'vitest'
import { clientAddress } from '../src/clients.ts'

function requestFrom(forwarded: string) {
  const request = new IncomingMessage(new Socket())
  Object.defineProperty(request.socket, 'remoteAddress', { value: '10.0.0.1' })
  request.headers['x-forwarded-for'] = forwarded
  return request
}

it('believes only the address its own proxy added', () => {
  expect(clientAddress(requestFrom('made up, 1.1.1.1'), true)).toBe('1.1.1.1')
  expect(clientAddress(requestFrom('1.1.1.1'), false)).toBe('10.0.0.1')
})
