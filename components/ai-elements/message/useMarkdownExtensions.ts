import type { Extensions, MarkdownProviderContext } from 'vue-stream-markdown'
import { useMarkdownProvider } from 'vue-stream-markdown'

// Myna's panel starts with the lightweight markdown core. Optional renderers
// such as math, mermaid, and full code grammars are intentionally not part of
// the extension bundle yet; add them behind lazy boundaries when a feature
// needs them rather than making every panel open pay that cost.
export function useMarkdownExtensions(): {
  provider: MarkdownProviderContext | undefined
  extensions: Extensions | undefined
} {
  const provider = useMarkdownProvider()
  return { provider, extensions: undefined }
}
