import { expect, test } from 'vitest'
import { createPolicy } from './contentSecurityPolicy'

// The hash of this script is an example from the CSP specification.
const SCRIPT = "alert('Hello, world.');"
const HASH = "'sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng='"

function readRule(policy: string, name: string): string[] | undefined {
  const rule = policy.split('; ').find((text) => text.startsWith(`${name} `))
  return rule?.split(' ').slice(1)
}

test('pozwala łączyć się tylko z własną stroną, YouTube i OpenRouter', () => {
  const policy = createPolicy('')
  expect(readRule(policy, 'default-src')).toEqual(["'none'"])
  expect(readRule(policy, 'script-src')).toEqual(["'self'", 'https://www.youtube.com'])
  expect(readRule(policy, 'frame-src')).toEqual(['https://www.youtube.com'])
  expect(readRule(policy, 'connect-src')).toEqual(["'self'", 'https://openrouter.ai'])
})

test('wbudowany skrypt dostaje zgodę przez swój skrót', () => {
  const policy = createPolicy(`<head><script>${SCRIPT}</script></head>`)
  expect(readRule(policy, 'script-src')).toContain(HASH)
  expect(policy).not.toContain('unsafe')
})

test('skrypt z pliku nie dostaje skrótu', () => {
  const policy = createPolicy('<script type="module" src="/ampai/a.js"></script>')
  expect(policy).not.toContain('sha256')
})

test('końce linii z Windows nie zmieniają skrótu, bo przeglądarka też je ujednolica', () => {
  expect(createPolicy('<script>\r\na()\r\n</script>')).toBe(createPolicy('<script>\na()\n</script>'))
})
