import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'

/**
 * Adds to the built page the list of addresses it may use. Runs only during the build,
 * never in the browser, and not in `npm run dev`, which needs connections of its own.
 */
export function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: {
      // After other changes of the page, because the hash must match the final script.
      order: 'post',
      handler: (html) => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: createPolicy(html) },
          // The policy does not cover scripts placed above it.
          injectTo: 'head-prepend',
        },
      ],
    },
  }
}

export function createPolicy(html: string): string {
  return [
    // Everything that is not listed below is blocked.
    "default-src 'none'",
    ["script-src 'self' https://www.youtube.com", ...hashInlineScripts(html)].join(' '),
    "style-src 'self'",
    "img-src 'self'",
    'frame-src https://www.youtube.com',
    "connect-src 'self' https://openrouter.ai",
    // These two are not covered by default-src.
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}

/** A changed script has another hash, so the browser runs only the one from index.html. */
function hashInlineScripts(html: string): string[] {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code = '']) => {
    // The browser changes Windows line ends before it counts the hash.
    const hash = createHash('sha256').update(code.replaceAll('\r\n', '\n')).digest('base64')
    return `'sha256-${hash}'`
  })
}
