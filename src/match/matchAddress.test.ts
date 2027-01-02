import { expect, test } from 'vitest'
import {
  AI_ADDRESS,
  matchAddress,
  parseAddress,
  reportAddress,
  rivalAddress,
  teamAddress,
} from './matchAddress'

test('adresy meczu i raportu', () => {
  expect(parseAddress(matchAddress('a'))).toEqual({ screen: 'match', id: 'a' })
  expect(parseAddress(reportAddress('a'))).toEqual({ screen: 'report', id: 'a' })
  expect(parseAddress('')).toBeNull()
  expect(parseAddress('#mecz=')).toBeNull()
})

test('adres rywala', () => {
  expect(parseAddress(rivalAddress('a'))).toEqual({ screen: 'rival', id: 'a' })
  expect(parseAddress('#rywal=')).toBeNull()
})

test('adres połączenia z AI', () => {
  expect(parseAddress(AI_ADDRESS)).toEqual({ screen: 'ai' })
  expect(parseAddress('#ai2')).toBeNull()
})

test.each(['Żółci Łódź', 'AMP/raport', '100% #1 & Co', 'a=b?c'])(
  'adres drużyny zachowuje jej nazwę: %s',
  (name) => {
    // The browser may change the address, so it goes through a real URL.
    const { hash } = new URL(teamAddress(name), 'https://example.com/ampai/')
    expect(parseAddress(hash)).toEqual({ screen: 'team', name })
  },
)

test('ucięty adres drużyny niczego nie otwiera', () => {
  expect(parseAddress('#druzyna=%C5')).toBeNull()
  expect(parseAddress('#druzyna=')).toBeNull()
})
