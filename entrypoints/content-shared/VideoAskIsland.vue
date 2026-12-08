<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, shallowRef } from 'vue';
import { browser } from 'wxt/browser';
import { AtSign, BookOpen, Captions, Download, MessageSquareText, X } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { MessageResponse } from '@/components/ai-elements/message';

type AnyObj = Record<string, any>;
const HIDE_DELAY_MS = 600;
const FLOAT_THEME_KEY = 'floatTheme';
const FLOAT_THEMES = new Set(['frost', 'ink', 'paper']);
const CONTROL_BARS = [
  { match: /(^|\.)youtube\.com$/, bar: '.ytp-right-controls', anchor: '.ytp-fullscreen-button' },
  { match: /(^|\.)youtube-nocookie\.com$/, bar: '.ytp-right-controls', anchor: '.ytp-fullscreen-button' },
  { match: /(^|\.)bilibili\.com$/, bar: '.bpx-player-control-bottom-right, .bilibili-player-video-control', anchor: '.bpx-player-ctrl-full' },
  {
    match: /(^|\.)(twitter\.com|x\.com)$/,
    resolve(video: HTMLVideoElement) {
      const box = video.closest("[data-testid='videoPlayer'],[data-testid='videoComponent'],[data-testid='videoPlayerContainer']") || video.parentElement;
      if (!box || !box.querySelector("[role='slider']")) return null;
      const svg = box.querySelector("button[role='button'] > div > svg");
      return (svg?.parentElement?.parentElement?.parentElement?.parentElement as HTMLElement | null) || null;
    },
    anchorLast: true,
  },
];

const hoverEl = shallowRef<HTMLElement | null>(null);
const hoverKind = ref<'video' | 'image' | null>(null);
const hoverMode = ref<'float' | 'control' | null>(null);
const btnVisible = ref(false);
const btnPos = reactive({ left: 0, top: 0 });
const menuOpen = ref(false);
const menuPos = reactive({ left: 0, top: 0 });
const menuBusy = reactive<Record<string, boolean>>({});
const toast = reactive({ visible: false, text: '', err: false, left: 0, top: 0 });
const floatTheme = ref('ink');
const learnOpen = ref(false);
const learnTabKey = ref<'cues' | 'summary' | 'danmaku'>('cues');
const learnCues = ref<Array<{ start: number; text: string; tr: string }>>([]);
const learnCuesFor = ref('');
const learnLoading = ref(false);
const learnError = ref('');
const learnFollow = ref(true);
const learnLive = ref(false);
const nowIndex = ref(-1);
const learnVideo = shallowRef<HTMLVideoElement | null>(null);
const generation = reactive({ kind: '', text: '', running: false });
let hideTimer: ReturnType<typeof setTimeout> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let tick: ReturnType<typeof setInterval> | null = null;
let dlDone: ((ok: boolean, detail: string) => void) | null = null;
let lastPos: { left: number; top: number } | null = null;

const hasSubtitleSite = computed(() => subtitleSite() !== null);
const hasDanmaku = computed(() => /(^|\.)bilibili\.com$/.test(location.hostname));

function isContextValid() {
  return typeof browser !== 'undefined' && !!browser.runtime?.id;
}
function logWarn(context: string, err?: unknown) {
  console.warn('[agentbrowser] video-ask:', context, err);
}
function fmtSec(sec: number) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const mm = Math.floor(s / 60) % 60;
  const ss = s % 60;
  const hh = Math.floor(s / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  return hh ? `${hh}:${pad(mm)}:${pad(ss)}` : `${mm}:${pad(ss)}`;
}
function subtitleSite() {
  if (/youtube\.com\/watch|youtu\.be\//.test(location.href)) return 'youtube';
  if (/bilibili\.com\/video\/|b23\.tv\//.test(location.href)) return 'bilibili';
  if (/\/\/(?:[a-z0-9-]+\.)*(x|twitter)\.com\//.test(location.href)) return 'x';
  return null;
}
function serviceCall(service: string, op: string, args: AnyObj = {}) {
  return browser.runtime.sendMessage({ target: 'sw', cmd: 'service_call', service, op, args });
}
function clearHideTimer() {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
}
function hideButton(clearHover = true) {
  clearHideTimer();
  btnVisible.value = false;
  lastPos = null;
  if (clearHover) {
    hoverEl.value = null;
    hoverKind.value = null;
    hoverMode.value = null;
  }
}
function scheduleHide() {
  clearHideTimer();
  hideTimer = setTimeout(() => {
    if (!menuOpen.value) hideButton();
  }, HIDE_DELAY_MS);
}
function ours(node: Element | null) {
  return !!(node && (node.id?.startsWith('agentbrowser-') || node.closest('myna-video-ask-ui')));
}
function mediaCovered(stack: Element[], el: Element) {
  let top: Element | null = null;
  for (const n of stack) {
    if (!ours(n)) { top = n; break; }
  }
  if (!top) return true;
  if (top === el || top.contains(el) || el.contains(top)) return false;
  const mr = el.getBoundingClientRect();
  const tr = top.getBoundingClientRect();
  const M = 4;
  return tr.left < mr.left - M || tr.right > mr.right + M || tr.top < mr.top - M || tr.bottom > mr.bottom + M;
}
function pickMedia(target: EventTarget | null) {
  let el = target && (target as Element).nodeType === 1 ? target as HTMLElement : null;
  while (el) {
    if (el.isConnected && (el.tagName === 'VIDEO' || el.tagName === 'IMG')) {
      return { el, kind: el.tagName === 'VIDEO' ? 'video' as const : 'image' as const };
    }
    el = el.parentElement;
  }
  return null;
}
function pickMediaAt(e: MouseEvent) {
  const direct = pickMedia(e.target);
  if (direct) return direct;
  if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY) || typeof document.elementsFromPoint !== 'function') return null;
  let stack: Element[];
  try { stack = document.elementsFromPoint(e.clientX, e.clientY); } catch (err) { logWarn('elementsFromPoint failed', err); return null; }
  if (hoverEl.value && stack.includes(hoverEl.value)) {
    return { el: hoverEl.value, kind: hoverEl.value.tagName === 'VIDEO' ? 'video' as const : 'image' as const };
  }
  for (const el of stack) {
    if (el.id?.startsWith('agentbrowser-')) continue;
    if (el.tagName === 'VIDEO' && !mediaCovered(stack, el)) return { el: el as HTMLElement, kind: 'video' as const };
  }
  return null;
}
function placeButton(el: HTMLElement, kind: string) {
  const r = el.getBoundingClientRect();
  if (r.width < (kind === 'video' ? 120 : 80) || r.height < 80) return false;
  const left = Math.round(Math.max(4, r.left + 8));
  if (left > window.innerWidth - 28) return false;
  let top = -1;
  const hi = Math.min(r.bottom - 24, window.innerHeight - 28);
  for (let y = Math.round(Math.max(4, r.top + 8)); y <= hi; y += 24) {
    let stack: Element[];
    try { stack = document.elementsFromPoint(left + 10, y + 10); } catch (err) { logWarn('elementsFromPoint failed', err); top = y; break; }
    if (!mediaCovered(stack, el)) { top = y; break; }
  }
  if (top < 0) return false;
  if (!lastPos || lastPos.left !== left || lastPos.top !== top || !btnVisible.value) {
    lastPos = { left, top };
    btnPos.left = left;
    btnPos.top = top;
    btnVisible.value = true;
  }
  return true;
}
function findControlBar(video: HTMLVideoElement) {
  for (const site of CONTROL_BARS) {
    if (!site.match.test(location.hostname)) continue;
    if ('resolve' in site && site.resolve) {
      try {
        const bar = site.resolve(video);
        if (bar && bar.isConnected) return { bar, site };
      } catch (err) { logWarn('control bar resolve failed', err); }
    }
  }
  let el: HTMLElement | null = video;
  for (let i = 0; el && i < 8; i++) {
    for (const site of CONTROL_BARS) {
      if (!site.match.test(location.hostname) || !('bar' in site) || !site.bar) continue;
      const bar = el.querySelector?.(site.bar) as HTMLElement | null;
      if (bar?.isConnected) return { bar, site };
    }
    el = el.parentElement;
  }
  return null;
}
function mountControlIcon(video: HTMLVideoElement) {
  const found = findControlBar(video);
  if (!found) return false;
  const { bar, site } = found;
  if (bar.querySelector('.myna-media-cb')) return true;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'myna-media-cb';
  b.title = 'Myna';
  b.textContent = '@';
  b.style.display = 'inline-flex';
  b.style.alignItems = 'center';
  b.style.justifyContent = 'center';
  b.style.color = 'inherit';
  b.style.opacity = '0.92';
  b.style.width = '36px';
  b.style.height = '36px';
  b.addEventListener('mousedown', (e) => e.preventDefault());
  b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    hoverEl.value = video;
    hoverKind.value = 'video';
    hoverMode.value = 'control';
    openMenu(b.getBoundingClientRect());
  });
  const anchorEl = 'anchor' in site && site.anchor ? bar.querySelector(site.anchor) : null;
  let ref: Node | null = anchorEl;
  while (ref && ref.parentNode !== bar) ref = ref.parentNode;
  if (!ref && 'anchorLast' in site && site.anchorLast) ref = bar.lastElementChild;
  if (ref) bar.insertBefore(b, ref);
  else bar.appendChild(b);
  return true;
}
function openMenu(rect: DOMRect) {
  if (!hoverEl.value) return;
  const width = 170;
  const height = menuOpen.value ? 150 : 120;
  menuPos.left = Math.max(4, Math.min(rect.left, window.innerWidth - width - 8));
  menuPos.top = rect.top - height - 8 > 4 ? rect.top - height - 8 : rect.bottom + 8;
  menuOpen.value = true;
  clearHideTimer();
}
function toggleMenu(rect: DOMRect) {
  if (menuOpen.value) closeMenu();
  else openMenu(rect);
}
function closeMenu() {
  menuOpen.value = false;
  menuBusy.download = false;
  scheduleHide();
}
function showToast(anchor: DOMRect | { left: number; top: number; bottom?: number }, text: string, err = false) {
  toast.text = String(text || '').slice(0, 200);
  toast.err = err;
  toast.left = Math.max(4, Math.min(anchor.left, window.innerWidth - 300));
  toast.top = Math.max(4, anchor.top - 44);
  toast.visible = true;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.visible = false; }, 4000);
}
async function onAsk() {
  const v = hoverEl.value;
  if (!isContextValid() || !v) return;
  const r = v.getBoundingClientRect();
  const ctx: AnyObj = {
    kind: hoverKind.value || 'video', url: String(location.href), title: String(document.title || ''),
    rect: { left: r.left, top: r.top, width: r.width, height: r.height },
    viewport: { w: window.innerWidth, h: window.innerHeight },
  };
  if (ctx.kind === 'video') {
    const video = v as HTMLVideoElement;
    ctx.currentTime = Number(video.currentTime) || 0;
    ctx.duration = Number.isFinite(video.duration) ? Number(video.duration) : null;
    ctx.paused = !!video.paused;
  } else {
    const img = v as HTMLImageElement;
    ctx.src = String(img.currentSrc || img.src || '');
    ctx.alt = String(img.alt || '').slice(0, 300);
    ctx.naturalWidth = Number(img.naturalWidth) || 0;
    ctx.naturalHeight = Number(img.naturalHeight) || 0;
  }
  try {
    await browser.runtime.sendMessage({ target: 'sw', cmd: 'video_ask', video: ctx });
  } catch (err) { logWarn('video_ask send failed', err); }
  closeMenu();
  hideButton();
}
function onDownload(done: (ok: boolean, detail: string) => void) {
  if (!isContextValid()) return done(false, 'extension context invalid');
  const reqId = `dl-${Date.now()}`;
  dlDone = done;
  serviceCall('media', 'download', { id: reqId, url: String(location.href) }).then((res: AnyObj) => {
    if (res?.success === false && dlDone === done) {
      dlDone = null;
      done(false, String(res.error || 'download rejected'));
    }
  }).catch((err: unknown) => logWarn('media download service call failed', err));
}
function downloadVideo(anchor: DOMRect) {
  if (menuBusy.download) return;
  menuBusy.download = true;
  onDownload((ok, detail) => {
    menuBusy.download = false;
    showToast(anchor, ok ? `已下载: ${detail}` : detail, !ok);
    setTimeout(closeMenu, 1600);
  });
}
function fetchSubs(kind: string, anchor: DOMRect | { left: number; top: number }) {
  const key = kind === 'danmaku' ? 'danmaku' : 'subs';
  if (menuBusy[key]) return;
  menuBusy[key] = true;
  serviceCall('media', 'subtitleFetch', { kind }).then((res: AnyObj) => {
    menuBusy[key] = false;
    const ok = !!res?.success;
    showToast(anchor, ok ? `已保存: ${res.name || 'saved'}` : String(res?.error || 'fetch failed'), !ok);
    if (menuOpen.value) setTimeout(closeMenu, 1600);
  }).catch((err: unknown) => {
    menuBusy[key] = false;
    logWarn('subtitle fetch service call failed', err);
    showToast(anchor, String((err as Error)?.message || err), true);
  });
}
function learnAsk(kind: string) {
  return serviceCall('media', kind === 'cues' ? 'learnCues' : 'learnAnalyze', { kind, title: String(document.title || '') })
    .catch((err: unknown) => {
      logWarn('media learn service call failed', err);
      return { success: false, error: String((err as Error)?.message || err) };
    });
}
function targetVideo() {
  if (learnVideo.value?.isConnected) return learnVideo.value;
  return document.querySelector('video');
}
function openLearn() {
  if (hoverEl.value?.tagName === 'VIDEO') learnVideo.value = hoverEl.value as HTMLVideoElement;
  closeMenu();
  learnOpen.value = true;
  learnTabKey.value = 'cues';
  if (!learnCues.value.length || learnCuesFor.value !== location.href) loadCues();
  startTick();
}
function closeLearn() {
  learnOpen.value = false;
  generation.running = false;
}
async function loadCues() {
  learnLoading.value = true;
  learnError.value = '';
  learnCues.value = [];
  learnCuesFor.value = location.href;
  const res = await learnAsk('cues');
  learnLoading.value = false;
  if (!res?.success || !res.cues?.length) {
    learnError.value = `没有可用字幕${res?.error ? `：${res.error}` : ''}`;
    return;
  }
  learnCues.value = res.cues.map((c: AnyObj) => ({ start: Number(c.start) || 0, text: String(c.text || ''), tr: '' }));
  translateCues();
}
async function translateCues() {
  const CHUNK = 24;
  const href = location.href;
  for (let i = 0; i < learnCues.value.length; i += CHUNK) {
    if (learnCuesFor.value !== href || !isContextValid()) return;
    const slice = learnCues.value.slice(i, i + CHUNK);
    try {
      const res = await serviceCall('translate', 'askBatch', { items: slice.map((r) => r.text) });
      if (!res?.success || !res.results) return;
      slice.forEach((row, j) => {
        const text = res.results[String(j)];
        if (text && text !== '{{NO_TRANSLATION_NEEDED}}') row.tr = String(text);
      });
    } catch (err) { logWarn('translate batch service call failed', err); return; }
  }
}
function seekCue(start: number) {
  const v = targetVideo();
  if (v) v.currentTime = start;
}
function runGeneration(kind: 'summary' | 'danmaku') {
  if (generation.running) return;
  generation.kind = kind;
  generation.text = '生成中…';
  generation.running = true;
  learnAsk(kind).then((res: AnyObj) => {
    if (!res?.success) {
      generation.text = `生成失败：${res?.error || '未知错误'}`;
      generation.running = false;
    }
  });
}
function startTick() {
  if (tick) return;
  tick = setInterval(() => {
    if (!learnOpen.value) return;
    const v = targetVideo();
    learnLive.value = !!(v && !v.paused);
    if (!v || !learnCues.value.length) return;
    const t = Number(v.currentTime) || 0;
    let hit = -1;
    learnCues.value.forEach((c, i) => { if (c.start <= t) hit = i; });
    nowIndex.value = hit;
  }, 500);
}
function onMouseOver(e: MouseEvent) {
  const hit = pickMediaAt(e);
  if (!hit) {
    if (hoverEl.value) scheduleHide();
    return;
  }
  if (hit.kind === 'video' && mountControlIcon(hit.el as HTMLVideoElement)) {
    if (hoverMode.value === 'float') hideButton();
    return;
  }
  clearHideTimer();
  if (hit.el === hoverEl.value) {
    if (!btnVisible.value && !placeButton(hoverEl.value!, hoverKind.value || 'video')) hideButton(false);
    return;
  }
  hoverEl.value = hit.el;
  hoverKind.value = hit.kind;
  hoverMode.value = 'float';
  if (!placeButton(hit.el, hit.kind)) hideButton(false);
}
function onMouseOut(e: MouseEvent) {
  if (!pickMediaAt(e) && hoverEl.value) scheduleHide();
}
function onScroll(e: Event) {
  if (hoverMode.value !== 'float' || !hoverEl.value) return;
  const t = e.target as HTMLElement | Document;
  const docScroll = t === document || t === document.documentElement || t === document.body;
  if (!docScroll && !(t && 'contains' in t && t.contains(hoverEl.value))) return;
  if (!hoverEl.value.isConnected) hideButton();
  else if (!placeButton(hoverEl.value, hoverKind.value || 'video')) hideButton(false);
}
function onMouseDown(e: MouseEvent) {
  const target = e.target as Element | null;
  if (menuOpen.value && !target?.closest?.('#agentbrowser-media-menu,#agentbrowser-video-ask-btn,.myna-media-cb,myna-video-ask-ui')) closeMenu();
}
function chipRect() { return new DOMRect(btnPos.left, btnPos.top, 36, 32); }
function menuAnchorRect() { return new DOMRect(menuPos.left, menuPos.top, 160, 40); }
function runtimeMessage(msg: AnyObj, _sender: AnyObj, sendResponse: (v: AnyObj) => void) {
  if (!msg || msg.target !== 'video-ask') return true;
  if (msg.cmd === 'download_result') {
    const cb = dlDone;
    dlDone = null;
    if (cb) cb(!!msg.ok, String(msg.file || msg.error || ''));
    sendResponse({ ok: true });
    return true;
  }
  if (msg.cmd === 'learn_event') {
    const ev = msg.event || {};
    if (generation.running) {
      if (ev.kind === 'token' && ev.text) generation.text = generation.text === '生成中…' ? String(ev.text) : generation.text + String(ev.text);
      if (ev.kind === 'error') {
        generation.text += `\n\n生成出错：${ev.message || 'error'}`;
        generation.running = false;
      }
      if (ev.kind === 'done') generation.running = false;
    }
    sendResponse({ ok: true });
    return true;
  }
  return true;
}
function storageChanged(changes: AnyObj, area: string) {
  if (area !== 'local' || !(FLOAT_THEME_KEY in changes)) return;
  const v = changes[FLOAT_THEME_KEY].newValue;
  floatTheme.value = FLOAT_THEMES.has(v) ? v : 'ink';
}

onMounted(() => {
  if (isContextValid()) {
    browser.storage.local.get({ [FLOAT_THEME_KEY]: 'ink' }).then((r) => {
      const v = r[FLOAT_THEME_KEY];
      const theme = String(v || 'ink');
      floatTheme.value = FLOAT_THEMES.has(theme) ? theme : 'ink';
    }).catch((err) => logWarn('floatTheme read failed', err));
    browser.storage.onChanged.addListener(storageChanged);
    browser.runtime.onMessage.addListener(runtimeMessage);
  }
  document.addEventListener('mouseover', onMouseOver, true);
  document.addEventListener('mouseout', onMouseOut, true);
  document.addEventListener('mousedown', onMouseDown, true);
  window.addEventListener('scroll', onScroll, true);
  document.addEventListener('fullscreenchange', () => hideButton());
});
onUnmounted(() => {
  document.removeEventListener('mouseover', onMouseOver, true);
  document.removeEventListener('mouseout', onMouseOut, true);
  document.removeEventListener('mousedown', onMouseDown, true);
  window.removeEventListener('scroll', onScroll, true);
  if (isContextValid()) {
    browser.storage.onChanged.removeListener(storageChanged);
    browser.runtime.onMessage.removeListener(runtimeMessage);
  }
  if (tick) clearInterval(tick);
});
</script>

<template>
  <div>
    <div
      v-if="btnVisible"
      id="agentbrowser-video-ask-btn"
      class="myna-media-chip"
      :data-abtheme="floatTheme"
      :style="{ left: `${btnPos.left}px`, top: `${btnPos.top}px` }"
      title="Myna"
      @mouseenter="clearHideTimer"
      @mouseleave="scheduleHide"
    >
      <Button type="button" size="sm" class="h-8 rounded-full px-3 text-xs shadow-lg" @mousedown.prevent @click.prevent.stop="toggleMenu(chipRect())">
        <AtSign :size="14" /><span>引用</span>
      </Button>
    </div>

    <div
      v-if="menuOpen"
      id="agentbrowser-media-menu"
      class="myna-menu myna-media-menu"
      :data-abtheme="floatTheme"
      :style="{ left: `${menuPos.left}px`, top: `${menuPos.top}px` }"
      @mouseenter="clearHideTimer"
      @mouseleave="scheduleHide"
    >
      <div class="myna-menu-label">媒体操作</div>
      <Button type="button" variant="ghost" size="sm" class="myna-menu-item" @click="onAsk">
        <AtSign :size="14" /><span>引用到 Myna</span>
      </Button>
      <Button v-if="hoverKind==='video' && hasSubtitleSite" type="button" variant="ghost" size="sm" class="myna-menu-item" @click="openLearn">
        <BookOpen :size="14" /><span>学习弹窗</span>
      </Button>
      <Button v-if="hoverKind==='video' && hasSubtitleSite" type="button" variant="ghost" size="sm" class="myna-menu-item" :disabled="menuBusy.subs" @click="fetchSubs('subs',{left:menuPos.left,top:menuPos.top})">
        <Captions :size="14" /><span>{{ menuBusy.subs?'获取中…':'获取字幕' }}</span>
      </Button>
      <Button v-if="hoverKind==='video' && hasDanmaku" type="button" variant="ghost" size="sm" class="myna-menu-item" :disabled="menuBusy.danmaku" @click="fetchSubs('danmaku',{left:menuPos.left,top:menuPos.top})">
        <MessageSquareText :size="14" /><span>{{ menuBusy.danmaku?'获取中…':'获取弹幕' }}</span>
      </Button>
      <Button v-if="hoverKind==='video'" type="button" variant="ghost" size="sm" class="myna-menu-item" :disabled="menuBusy.download" @click="downloadVideo(menuAnchorRect())">
        <Download :size="14" /><span>{{ menuBusy.download?'下载中…':'下载视频' }}</span>
      </Button>
    </div>

    <div
      v-if="toast.visible"
      id="agentbrowser-media-toast"
      class="myna-media-toast"
      :class="{ 'is-error': toast.err }"
      :style="{ left: `${toast.left}px`, top: `${toast.top}px` }"
    >
      {{ toast.text }}
    </div>

    <aside v-if="learnOpen" id="agentbrowser-learn" class="myna-learn" :data-abtheme="floatTheme">
      <div class="myna-card-header">
        <div class="myna-learn-tabs">
          <Button type="button" :variant="learnTabKey==='cues'?'secondary':'ghost'" size="xs" @click="learnTabKey='cues'">逐句</Button>
          <Button type="button" :variant="learnTabKey==='summary'?'secondary':'ghost'" size="xs" @click="learnTabKey='summary'">AI 摘要</Button>
          <Button v-if="hasDanmaku" type="button" :variant="learnTabKey==='danmaku'?'secondary':'ghost'" size="xs" @click="learnTabKey='danmaku'">弹幕热议</Button>
        </div>
        <Button type="button" variant="ghost" size="icon-xs" title="关闭" @click="closeLearn"><X :size="14" /></Button>
      </div>
      <div class="myna-learn-tools">
        <Button type="button" variant="outline" size="xs" :disabled="menuBusy.subs" title="导出字幕文件" @click="fetchSubs('subs',{left:menuPos.left,top:menuPos.top})">SRT</Button>
        <Button type="button" :variant="learnFollow?'secondary':'outline'" size="xs" title="跟随播放头滚动" @click="learnFollow=!learnFollow">跟随</Button>
        <span class="myna-learn-live" :class="{ 'is-live': learnLive }"><i />LIVE</span>
      </div>
      <div class="myna-learn-body">
        <div v-if="learnTabKey==='cues'" class="myna-learn-pane">
          <div v-if="learnLoading" class="myna-learn-note">读取字幕…</div>
          <div v-else-if="learnError" class="myna-learn-note">{{ learnError }}</div>
          <template v-else>
            <button v-for="(cue,i) in learnCues" :key="i" type="button" class="myna-learn-cue" :class="{'is-now':i===nowIndex}" @click="seekCue(cue.start)">
              <span class="myna-cue-time">{{ fmtSec(cue.start) }}</span>
              <span class="myna-cue-text">{{ cue.text }}<small v-if="cue.tr">{{ cue.tr }}</small></span>
            </button>
          </template>
        </div>
        <div v-else-if="learnTabKey==='summary'" class="myna-learn-pane myna-ai-pane">
          <MessageResponse v-if="generation.kind==='summary'" :content="generation.text" />
          <Button type="button" variant="secondary" size="sm" :disabled="generation.running&&generation.kind==='summary'" @click="runGeneration('summary')">
            {{ generation.running&&generation.kind==='summary' ? '生成中…' : '生成汇总' }}
          </Button>
        </div>
        <div v-else class="myna-learn-pane myna-ai-pane">
          <MessageResponse v-if="generation.kind==='danmaku'" :content="generation.text" />
          <Button type="button" variant="secondary" size="sm" :disabled="generation.running&&generation.kind==='danmaku'" @click="runGeneration('danmaku')">
            {{ generation.running&&generation.kind==='danmaku' ? '生成中…' : '生成热议分析' }}
          </Button>
        </div>
      </div>
    </aside>
  </div>
</template>
