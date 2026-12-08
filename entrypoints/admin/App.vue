<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import {
  Activity, Cpu, Database, FileJson, Globe, KeyRound, LayoutGrid, Monitor,
  NotebookText, Puzzle, Settings, Languages,
} from '@lucide/vue';

type AnyObj = Record<string, any>;

const VIEWS: Record<string, AnyObj> = {
  overview: { g: 'monitor', t: 'Overview', icon: LayoutGrid },
  browsers: { g: 'monitor', t: 'Browsers', s: 'connected extension instances', icon: Monitor },
  backend: { g: 'configure', t: 'Backend', s: 'adapter and model for the next session', icon: Cpu },
  keys: { g: 'configure', t: 'API keys', s: 'stored in the local keystore — write-only', icon: KeyRound },
  plugins: { g: 'configure', t: 'Plugins', s: 'enabled plugins inject prompts and gate tools per session', icon: Puzzle },
  translation: { g: 'configure', t: 'Translation', s: 'page translation pipeline', icon: Languages },
  remote: { g: 'configure', t: 'Remote access', s: 'tailnet relay for off-machine clients', icon: Globe },
  notes: { g: 'data', t: 'Notes', s: 'sidebar quotes, markdown bodies, tags', icon: NotebookText },
  config: { g: 'data', t: 'Raw config', s: 'config.json — invalid JSON is rejected', icon: FileJson },
};
const GROUPS = [
  { id: 'monitor', label: 'Monitor', first: 'overview', icon: Activity },
  { id: 'configure', label: 'Configure', first: 'backend', icon: Settings },
  { id: 'data', label: 'Data', first: 'notes', icon: Database },
];
const MARK_COLORS: AnyObj = { yellow: '#ffdb3c', green: '#8ce99a', blue: '#74c0fc', pink: '#faa2c1', purple: '#b197fc' };

const state = ref<AnyObj | null>(null);
const view = ref(location.hash.slice(1) || 'overview');
if (!VIEWS[view.value]) view.value = 'overview';
const toastText = ref('');
const notes = ref<AnyObj>({ notes: [], tags: [], stats: {}, marks: [] });
const nq = ref('');
const nTagFilter = ref('');
const openNoteId = ref('');
const openNote = ref<AnyObj | null>(null);
const promptOpen = reactive<Record<string, boolean>>({});
const keyInputs = reactive<Record<string, string>>({});
const backend = reactive({ adapter: '', model: '' });
const tr = reactive({ provider: 'auto', model: '', targetLang: 'zh', mode: 'bilingual', wordHover: false });
const remote = reactive({ enabled: false, port: 9011, host: '', allowTools: '', allowPlugins: '' });
const rawConfig = ref('');
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let searchTimer: ReturnType<typeof setTimeout> | undefined;
let timer: ReturnType<typeof setInterval> | undefined;

async function api(path: string, body?: AnyObj) {
  const r = await fetch('/admin/api/' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  return r.json();
}
function toast(m: string) {
  toastText.value = m;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastText.value = ''; }, 1800);
}
function showView(id: string, push = true) {
  if (!VIEWS[id]) id = 'overview';
  view.value = id;
  if (push && location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
}
function csv(s: string) { return s.split(',').map((x) => x.trim()).filter(Boolean); }
function modelValue(m: any) { return typeof m === 'string' ? m : (m.id ?? m.name ?? ''); }
function modelLabel(m: any) { return typeof m === 'string' ? m : (m.label ?? m.id ?? m.name ?? ''); }
function pluginCustom(p: AnyObj) { return !!((state.value?.config?.plugins || {})[p.id] || {}).ui; }
function enabledPlugins() { return (state.value?.plugins || []).filter((p: AnyObj) => p.enabled).length; }
function heroText() {
  if (!state.value) return 'connecting to hub…';
  return `adapter ${state.value.config?.adapter || '?'} · ${enabledPlugins()}/${(state.value.plugins || []).length} plugins enabled`;
}
const currentView = computed(() => VIEWS[view.value] || VIEWS.overview);
const viewTitle = computed(() => currentView.value!.t);
const viewSub = computed(() => view.value === 'overview' ? heroText() : currentView.value!.s);
const pageHost = location.host;
const browserStatus = computed(() => {
  const n = (state.value?.browsers || []).length;
  return n ? `${n} browser${n > 1 ? 's' : ''} connected` : 'hub online · no browsers';
});
const overviewTiles = computed(() => state.value ? [
  [(state.value.browsers || []).length, 'browsers connected'],
  [state.value.config?.adapter || '—', 'adapter', true],
  [state.value.config?.model || 'default', 'model', true],
  [`${enabledPlugins()}/${(state.value.plugins || []).length}`, 'plugins enabled'],
  [state.value.translateProvider || '—', 'translation provider', true],
  [state.value.remote?.running ? 'running' : 'off', 'remote relay', true],
] : []);
const runtimeRows = computed(() => {
  if (!state.value) return [];
  const r = state.value.remote || {};
  return [
    ['hub endpoint', 'ws://' + location.host],
    ['protocol', 'v' + (state.value.version || '?')],
    ['default adapter', `${state.value.config?.adapter || '?'} · ${state.value.config?.model || 'default'}`],
    ['remote relay', r.running ? `ws://${r.host}:${r.port}` : (r.enabled ? 'enabled (not running)' : 'off')],
  ];
});
const models = computed(() => {
  const a = (state.value?.adapters || []).find((x: AnyObj) => x.name === backend.adapter);
  return a?.models || [];
});
const noteStats = computed(() => notes.value.stats || {});
const colorBars = computed(() => {
  const s = noteStats.value;
  if (!s.colorCounts || !s.marks) return [];
  return Object.entries(MARK_COLORS)
    .map(([color, hex]) => ({ color, hex, width: ((s.colorCounts[color] || 0) / s.marks) * 100 }))
    .filter((x) => x.width > 0);
});

function syncForms() {
  const s = state.value;
  if (!s) return;
  backend.adapter = s.config?.adapter || '';
  const a = (s.adapters || []).find((x: AnyObj) => x.name === backend.adapter);
  backend.model = s.config?.model || a?.defaultModel || '';
  const t = s.translate || {};
  Object.assign(tr, {
    provider: t.provider || 'auto', model: t.model || '', targetLang: t.targetLang || 'zh',
    mode: t.mode || 'bilingual', wordHover: !!t.wordHover,
  });
  const r = s.remote || {};
  const cfg = s.config?.remote || {};
  Object.assign(remote, {
    enabled: !!r.enabled, port: cfg.port || r.port || 9011, host: cfg.host || '',
    allowTools: (r.allowTools || []).join(', '), allowPlugins: (r.allowPlugins || []).join(', '),
  });
  rawConfig.value = JSON.stringify(s.config, null, 2);
}
async function loadNotes() {
  const q = new URLSearchParams();
  q.set('marks', '1');
  if (nTagFilter.value) q.set('tag', nTagFilter.value);
  if (nq.value) q.set('q', nq.value);
  const r = await api('notes?' + q.toString());
  if (!r.error) notes.value = r;
}
async function refresh() {
  state.value = await api('state');
  syncForms();
  await loadNotes();
}
async function viewNote(id: string) {
  if (openNoteId.value === id) {
    openNoteId.value = '';
    openNote.value = null;
    return;
  }
  const r = await api('notes?id=' + encodeURIComponent(id));
  if (r.error) return toast(r.error);
  openNoteId.value = id;
  openNote.value = r.note;
}
async function deleteNote(id: string) {
  const r = await api('notes', { op: 'delete', id });
  toast(r.error || 'deleted');
  openNoteId.value = '';
  openNote.value = null;
  await loadNotes();
}
async function saveBackend() {
  const r = await api('config', { adapter: backend.adapter, model: backend.model });
  toast(r.error || 'saved'); await refresh();
}
async function saveKey(provider: string) {
  const r = await api('key', { provider, key: keyInputs[provider] || '' });
  toast(r.error || 'saved'); keyInputs[provider] = ''; await refresh();
}
async function clearKey(provider: string) {
  const r = await api('key', { provider, key: null });
  toast(r.error || 'cleared'); await refresh();
}
async function togglePlugin(p: AnyObj, enabled: boolean) {
  const r = await api('plugin', { id: p.id, enabled });
  toast(r.error || (enabled ? 'enabled' : 'disabled')); await refresh();
}
async function savePalette(p: AnyObj, name: string, value: string) {
  const r = await api('plugin_ui', { id: p.id, ui: { palette: { [name]: value } } });
  toast(r.error || 'saved'); await refresh();
}
async function resetPalette(p: AnyObj) {
  const r = await api('plugin_ui', { id: p.id, uiReset: true });
  toast(r.error || 'reset to plugin defaults'); await refresh();
}
async function saveTranslate() {
  const r = await api('translate', {
    provider: tr.provider, model: tr.model || undefined, targetLang: tr.targetLang,
    mode: tr.mode, wordHover: tr.wordHover,
  });
  toast(r.error || 'saved'); await refresh();
}
async function saveRemote() {
  const r = await api('remote', {
    enabled: remote.enabled, port: Number(remote.port) || 9011, host: remote.host.trim() || 'auto',
    allowTools: csv(remote.allowTools), allowPlugins: csv(remote.allowPlugins),
  });
  toast(r.error || (r.remote?.running ? 'relay running' : 'saved')); await refresh();
}
async function rotateToken() {
  const r = await api('remote', { regenerateToken: true });
  toast(r.error || 'token rotated — old URLs revoked'); await refresh();
}
async function saveRawConfig() {
  let parsed;
  try { parsed = JSON.parse(rawConfig.value); } catch { toast('invalid JSON'); return; }
  const r = await api('config', parsed);
  toast(r.error || 'saved'); await refresh();
}
function toggleTag(tag: string) {
  nTagFilter.value = nTagFilter.value === tag ? '' : tag;
  loadNotes();
}
function noteText(n: AnyObj) {
  return `# ${n.title}\n${n.url}\ntags: ${(n.tags || []).join(', ')}\n\n${n.content || '(empty)'}` +
    ((n.quotes || []).length ? `\n\n## quotes\n${n.quotes.map((q: AnyObj) => `> ${q.text}`).join('\n')}` : '');
}

watch(nq, () => { clearTimeout(searchTimer); searchTimer = setTimeout(loadNotes, 300); });
watch(() => backend.adapter, () => {
  if (!models.value.length) backend.model = '';
});
function onHash() { showView(location.hash.slice(1), false); }
onMounted(() => {
  window.addEventListener('hashchange', onHash);
  refresh();
  timer = setInterval(refresh, 15000);
});
onUnmounted(() => { window.removeEventListener('hashchange', onHash); clearInterval(timer); });
</script>

<template>
  <div class="shell">
    <nav class="rail">
      <img class="mark" :src="'/admin/logo.png'" alt="">
      <button v-for="g in GROUPS" :key="g.id" class="rbtn group-only" :class="{on: currentView?.g===g.id}" :title="g.label" @click="showView(g.first)"><component :is="g.icon" :size="18" /></button>
      <button v-for="(v,id) in VIEWS" :key="id" class="rbtn view-only" :class="{on: view===id}" :title="v.t" @click="showView(id)"><component :is="v.icon" :size="18" /></button>
    </nav>

    <aside class="side">
      <div class="brand">Myna <span>Console</span></div>
      <nav class="nav">
        <div v-for="g in GROUPS" :key="g.id" class="ng">
          <div class="gh">{{ g.label }}</div>
          <a v-for="(v,id) in Object.fromEntries(Object.entries(VIEWS).filter(([,x])=>x.g===g.id))" :key="id" class="ni" :class="{on: view===id}" :href="'#'+id" @click.prevent="showView(id)">
            <component :is="v.icon" :size="15" />{{ v.t }}
          </a>
        </div>
      </nav>
      <div class="sidemid">
        <div class="sm-sec"><div class="gh">Now</div><div id="sm-now">
          <template v-if="state?.browsers?.length"><a v-for="b in state.browsers" :key="b.name" class="sm-item" href="#browsers" :title="b.name"><span class="d"></span><span class="lbl">{{ b.name }}</span></a></template>
          <div v-else class="sm-empty">no browsers connected</div>
        </div></div>
        <div class="sm-sec"><div class="gh">Recent notes</div><div id="sm-notes">
          <template v-if="notes.notes?.length"><a v-for="n in notes.notes.slice(0,4)" :key="n.id" class="sm-item" href="#notes" :title="n.title"><span class="lbl">{{ n.title || '(untitled)' }}</span></a></template>
          <div v-else class="sm-empty">no notes yet</div>
        </div></div>
      </div>
      <div class="sidefoot">
        <span class="sf-status" :class="{on: state?.browsers?.length}"><span class="d"></span><span>{{ browserStatus }}</span></span>
        <span class="sf-meta">{{ pageHost }}</span>
        <span class="sf-meta">protocol v{{ state?.version || '?' }}<template v-if="state?.browsers?.find((b:any)=>b.version)"> · ext v{{ state.browsers.find((b:any)=>b.version).version }}</template></span>
      </div>
    </aside>

    <main class="main"><div class="mwrap">
      <header class="pagehead"><h1>{{ viewTitle }}</h1><div class="sub">{{ viewSub }}</div></header>

      <section v-if="view==='overview'" class="view on">
        <div class="tiles"><div v-for="t in overviewTiles" :key="String(t[1])" class="tile"><b :class="{long:t[2]}">{{ t[0] }}</b><span>{{ t[1] }}</span></div></div>
        <div class="card"><div class="chead"><div class="ic"><Activity :size="17" /></div><div class="t">Runtime</div></div><div class="cbody">
          <div v-for="r in runtimeRows" :key="String(r[0])" class="krow"><span class="k">{{ r[0] }}</span><span class="v">{{ r[1] }}</span></div>
        </div></div>
      </section>

      <section v-if="view==='browsers'" class="view on"><div class="card">
        <div class="chead"><div class="ic"><Monitor :size="17" /></div><div class="t">Browsers</div><div class="h">{{ state?.browsers?.length ? state.browsers.length+' online' : 'none' }}</div></div>
        <div class="cbody"><span v-if="!state?.browsers?.length" class="sub">No browsers connected — install the extension to link one.</span>
          <span v-for="b in state?.browsers || []" :key="b.name" class="bchip" :class="{primary:b.default}"><span class="d"></span>{{ b.name }}<span v-if="b.default" class="prim">primary</span></span>
        </div>
      </div></section>

      <section v-if="view==='backend'" class="view on"><div class="card">
        <div class="chead"><div class="ic"><Cpu :size="17" /></div><div class="t">Backend</div><div class="h">next session</div></div>
        <div class="cbody"><div class="row">
          <label>adapter</label><select v-model="backend.adapter"><option v-for="a in state?.adapters || []" :key="a.name" :value="a.name">{{ a.label }}{{ a.ready===false?' (not ready)':'' }}</option></select>
          <label>model</label><select v-model="backend.model"><option v-for="m in models" :key="modelValue(m)" :value="modelValue(m)">{{ modelLabel(m) }}</option><option v-if="!models.length" value=""></option></select>
          <button @click="saveBackend">Save</button>
        </div><div style="margin-top:12px">
          <div v-for="a in state?.adapters || []" :key="a.name" class="adrow"><span class="n">{{ a.name }}</span><span class="l">{{ a.label }}</span><span class="st">{{ a.ready===false?'not ready':a.keyConfigured?'key set':'' }}</span></div>
        </div></div>
      </div></section>

      <section v-if="view==='keys'" class="view on"><div class="card">
        <div class="chead"><div class="ic"><KeyRound :size="17" /></div><div class="t">API keys</div><div class="h">keystore, write-only</div></div>
        <div class="cbody"><table><tr><th>provider</th><th>status</th><th style="width:1%"></th></tr>
          <tr v-for="(configured,p) in state?.keys || {}" :key="p"><td style="font-weight:500">{{ p }}</td><td><span class="pill" :class="configured?'on':'bad'">{{ configured?'configured':'missing' }}</span></td><td><input v-model="keyInputs[p]" type="password" :placeholder="configured?'replace key':'paste key'" style="width:170px"> <button @click="saveKey(String(p))">Save</button> <button class="ghost" @click="clearKey(String(p))">Clear</button></td></tr>
        </table></div>
      </div></section>

      <section v-if="view==='plugins'" class="view on"><div class="card">
        <div class="chead"><div class="ic"><Puzzle :size="17" /></div><div class="t">Plugins</div><div class="h">{{ enabledPlugins() }}/{{ state?.plugins?.length || 0 }} enabled</div></div>
        <div class="cdesc">enabled plugins inject prompts and gate tools per session</div><div class="cbody">
          <div v-for="p in state?.plugins || []" :key="p.id" class="plug"><div>
            <div class="pname">{{ p.name }} <span class="pmeta">v{{ p.version }}{{ p.builtin?' · built-in':'' }}</span></div>
            <div class="pdesc">{{ p.description }}</div><div class="ptools">{{ (p.tools || []).join(', ') || 'no tools' }}</div>
            <div v-if="p.ui?.palette && Object.keys(p.ui.palette).length" class="ppal">
              <label v-for="(hex,name) in p.ui.palette" :key="name" class="psw" :title="`${p.ui.paletteNames?.[name] || name} · ${hex}`"><input type="color" :value="/^#[0-9a-f]{6}$/i.test(hex)?hex:'#000000'" @change="savePalette(p,String(name),($event.target as HTMLInputElement).value)">{{ p.ui.paletteNames?.[name] || name }}</label>
              <template v-if="pluginCustom(p)"><span class="pcustom">custom</span><button class="preset" @click="resetPalette(p)">reset</button></template>
            </div>
            <pre v-if="promptOpen[p.id]" class="pview">{{ p.prompt || '(no prompt)' }}</pre>
          </div><div class="ctl">
            <button class="link" @click="promptOpen[p.id]=!promptOpen[p.id]">prompt</button>
            <label class="sw"><input type="checkbox" :checked="!!p.enabled" @change="togglePlugin(p,($event.target as HTMLInputElement).checked)"><span class="tr"></span></label>
          </div></div>
        </div>
      </div></section>

      <section v-if="view==='translation'" class="view on"><div class="card">
        <div class="chead"><div class="ic"><Languages :size="17" /></div><div class="t">Translation</div><div class="h">active: {{ state?.translateProvider || '?' }}</div></div>
        <div class="cbody"><div class="row">
          <label>provider</label><select v-model="tr.provider"><option>auto</option><option>openai</option><option>anthropic</option><option>deepl</option><option>microsoft</option><option>free</option></select>
          <label>model</label><input v-model="tr.model" type="text" placeholder="provider default">
          <label>target</label><input v-model="tr.targetLang" type="text" style="width:70px">
          <label>mode</label><select v-model="tr.mode"><option>bilingual</option><option>card</option><option>dim</option><option>replace</option><option>ondemand</option></select>
          <label><input v-model="tr.wordHover" type="checkbox"> word hover</label><button @click="saveTranslate">Save</button>
        </div></div>
      </div></section>

      <section v-if="view==='remote'" class="view on"><div class="card">
        <div class="chead"><div class="ic"><Globe :size="17" /></div><div class="t">Remote access</div><div class="h">{{ state?.remote?.running ? `ws://${state.remote.host}:${state.remote.port}` : state?.remote?.enabled ? 'enabled (not running)' : 'off' }}</div></div>
        <div class="cdesc">tailnet relay for off-machine AIs — they connect as harness clients with the token URL; allowlists decide which tools/plugins are shared</div>
        <div class="cbody"><div class="row">
          <label><input v-model="remote.enabled" type="checkbox"> enabled</label><label>port</label><input v-model="remote.port" type="text" style="width:60px"><label>host</label><input v-model="remote.host" type="text" placeholder="auto = tailscale ip" style="width:150px"><button @click="saveRemote">Save</button><button class="ghost" @click="rotateToken">rotate token</button>
        </div><div class="row" style="margin-top:8px"><label>allowTools</label><input v-model="remote.allowTools" type="text" placeholder="comma separated tool names" style="flex:1"></div>
        <div class="row" style="margin-top:8px"><label>allowPlugins</label><input v-model="remote.allowPlugins" type="text" placeholder="comma separated plugin ids" style="flex:1"></div>
        <div style="margin-top:10px;font-family:monospace;font-size:11.5px;word-break:break-all">{{ state?.remote?.tokenSet ? `remote clients use: ws://${state.remote.host || '<tailscale ip>'}:${remote.port || 9011}/?token=${state.remote.token}` : 'token generates on first enable' }}</div></div>
      </div></section>

      <section v-if="view==='notes'" class="view on"><div class="card">
        <div class="chead"><div class="ic"><NotebookText :size="17" /></div><div class="t">Notes</div><div class="h">{{ noteStats.notes||0 }} notes · {{ noteStats.quotes||0 }} quotes · {{ noteStats.tags||0 }} tags · {{ noteStats.marks||0 }} marks</div></div>
        <div class="cdesc">page notes collected by the notes plugin — sidebar quotes, markdown bodies, tags</div><div class="cbody">
          <div class="row" style="margin-bottom:10px"><input v-model="nq" type="text" placeholder="search title / body / domain" style="width:220px"><div><span v-for="t in notes.tags || []" :key="t.tag" class="ntag" :class="{on:nTagFilter===t.tag}" @click="toggleTag(t.tag)">#{{ t.tag }} {{ t.count }}</span></div></div>
          <div class="nstat"><div v-for="cell in [[noteStats.notes||0,'notes'],[noteStats.marks||0,'marks'],[noteStats.marksNoted||0,'annotated'],[noteStats.quotes||0,'quotes'],[noteStats.tags||0,'tags'],[noteStats.assets||0,'assets']]" :key="String(cell[1])" class="nsc"><b>{{ cell[0] }}</b><span>{{ cell[1] }}</span></div><div v-if="colorBars.length" class="nbars" style="width:100%"><i v-for="b in colorBars" :key="b.color" :style="`width:${b.width}%;background:${b.hex}`"></i></div></div>
          <div v-if="notes.marks?.length"><table class="nmk"><tr><th>color</th><th>highlight</th><th>page</th><th>note</th><th>time</th></tr><tr v-for="m in notes.marks.slice(0,200)" :key="m.id || m.ts+m.text"><td><span class="dot" :style="`background:${MARK_COLORS[m.color] || 'var(--ac-border)'}`"></span>{{ m.color }}</td><td><div class="mtxt">{{ m.text }}</div></td><td>{{ m.domain || '' }}</td><td :class="m.noted?'yes':'no'">{{ m.noted?'annotated':'—' }}</td><td>{{ new Date(m.ts).toLocaleDateString() }}</td></tr></table></div>
          <div><div v-for="n in notes.notes || []" :key="n.id" class="ncard" @click="viewNote(n.id)"><div class="nt">{{ n.title || '(untitled)' }}</div><div class="ns">{{ n.domain || '' }} · {{ new Date(n.updated || n.created || 0).toLocaleDateString() }} · {{ n.quoteCount || 0 }} quotes{{ n.markId?' · highlighted note':'' }}</div><div class="ns">{{ (n.tags || []).map((t:string)=>'#'+t).join(' ') }}</div></div><span v-if="!notes.notes?.length" class="sub">No notes yet — select text on a page and use the notes actions, or ask the agent to take a note.</span></div>
          <div v-if="openNote"><div class="row" style="margin:10px 0"><a :href="'/admin/api/notes/export?id='+encodeURIComponent(openNoteId)"><button class="ghost">export .md</button></a><button class="ghost" @click="deleteNote(openNoteId)">delete</button></div><pre>{{ noteText(openNote) }}</pre></div>
        </div>
      </div></section>

      <section v-if="view==='config'" class="view on"><div class="card">
        <div class="chead"><div class="ic"><FileJson :size="17" /></div><div class="t">config.json</div><div class="h">invalid JSON is rejected before saving</div></div>
        <div class="cbody"><textarea v-model="rawConfig" id="raw-config"></textarea><div class="row" style="margin-top:10px"><button @click="saveRawConfig">Save config</button></div></div>
      </div></section>
    </div></main>
  </div>
  <div class="toast" :class="{show:!!toastText}">{{ toastText }}</div>
</template>
