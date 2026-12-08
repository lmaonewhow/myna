// Typed Vue-friendly wrapper over the classic-script runtime in
// extension/i18n.js. Entrypoints must import '../../extension/i18n.js' (or
// '../extension/i18n.js') for side effects before this wrapper is used, so
// globalThis.MynaI18n exists in the bundle. The uiLang ref makes t() reactive
// in Vue templates: reading it here registers the dependency during render.
import { ref } from 'vue';

type Vars = Record<string, string | number>;
interface MynaI18nApi {
  t(key: string, vars?: Vars): string;
  tIn?(lang: string, key: string, vars?: Vars): string;
  lang(): 'en' | 'zh' | string;
  override(): string;
  setOverride(value: string): void;
  onChange(fn: (lang: string) => void): () => void;
}

function api(): MynaI18nApi | null {
  return (globalThis as { MynaI18n?: MynaI18nApi }).MynaI18n || null;
}

export const uiLang = ref<string>(api()?.lang?.() || 'en');
export const uiOverride = ref<string>(api()?.override?.() || 'auto');
api()?.onChange?.((l) => {
  uiLang.value = l;
  uiOverride.value = api()?.override?.() || 'auto';
});

export function t(key: string, vars?: Vars): string {
  const rt = api();
  if (!rt) return key;
  // uiLang.value must be a genuine input to the computation: a bare `void
  // uiLang.value` dependency read is stripped as side-effect-free dead code by
  // production minification, which leaves computed() consumers permanently
  // cached in the first-render language.
  if (rt.tIn) return rt.tIn(uiLang.value, key, vars);
  void uiLang.value;
  return rt.t(key, vars);
}

export function languageOverride(): string {
  return uiOverride.value;
}

export function setLanguageOverride(value: string): void {
  api()?.setOverride?.(value);
  uiLang.value = api()?.lang?.() || uiLang.value;
  uiOverride.value = api()?.override?.() || 'auto';
}
