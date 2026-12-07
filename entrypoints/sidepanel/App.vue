<script setup lang="ts">
import type { PromptInputMessage } from '@/components/ai-elements/prompt-input'
import type { PluginActionKind } from '../../shared/domain/plugins'
import {
  GlobeIcon,
  LanguagesIcon,
  MoreHorizontalIcon,
  NotebookPenIcon,
  PanelRightIcon,
  PuzzleIcon,
  ShieldCheckIcon,
  XIcon,
} from '@lucide/vue'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { InputGroupAddon } from '@/components/ui/input-group'
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from '@/components/ai-elements/conversation'
import {
  Message,
  MessageContent,
  MessageResponse,
} from '@/components/ai-elements/message'
import {
  PromptInput,
  PromptInputActionAddAttachments,
  PromptInputActionMenu,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
  PromptInputBody,
  PromptInputSpeechButton,
  PromptInputSubmit,
  PromptInputTextarea,
} from '@/components/ai-elements/prompt-input'
import { createChromeHubTransport } from '../../shared/adapters/chrome-hub-transport'
import { createChromePluginPageBridge } from '../../shared/adapters/chrome-plugin-page-bridge'
import { createChromeTabContextSource } from '../../shared/adapters/chrome-tab-context'
import { useChatStore } from '../../shared/stores/chat'
import { usePluginStore } from '../../shared/stores/plugins'

const chat = useChatStore()
const plugins = usePluginStore()
const transport = createChromeHubTransport()
const tabContext = createChromeTabContextSource()
const pluginBridge = createChromePluginPageBridge()
const pluginsOpen = ref(false)

onMounted(() => {
  plugins.attach(transport)
  void chat.connect(transport).then(() => plugins.refresh())
  void chat.connectTabContext(tabContext)
})

onBeforeUnmount(() => {
  transport.close()
  chat.disconnectTabContext()
})

function attachmentBase64(url: string | undefined) {
  const index = url?.indexOf(',') ?? -1
  return index >= 0 ? url!.slice(index + 1) : ''
}

function handleSubmit(message: PromptInputMessage) {
  const attachments = message.files.map((file) => ({
    name: file.filename || 'attachment',
    mimeType: file.mediaType || 'application/octet-stream',
    base64: attachmentBase64(file.url),
  }))
  const invalid = attachments.filter(file => !file.base64)
  if (invalid.length) {
    console.warn('[myna] attachment data unavailable', invalid.map(file => file.name))
  }
  const usable = attachments.filter(file => file.base64)
  const text = message.text.trim() || (usable.length ? 'Sent with attachments' : '')
  if (!text) return
  chat.send(text, usable)
}

function handlePromptError(error: { code: string, message: string }) {
  console.warn('[myna] prompt input rejected', error)
}

function pluginIcon(id: string) {
  if (id === 'notes') return NotebookPenIcon
  if (id === 'translate') return LanguagesIcon
  if (id === 'margin') return PanelRightIcon
  if (id === 'tab-safety') return ShieldCheckIcon
  return PuzzleIcon
}

function actionsForPlugin(pluginId: string) {
  return plugins.actions.filter(action => action.pluginId === pluginId)
}

function actionLabel(kind: PluginActionKind, fallback: string) {
  if (kind === 'toggle-page-translate') return plugins.translate.active ? 'Stop translation' : 'Translate page'
  if (kind === 'toggle-reader-mode') return plugins.readerActive ? 'Exit reading mode' : 'Reading mode'
  return fallback
}

function runPluginAction(kind: PluginActionKind) {
  void plugins.runAction(kind, chat.currentTab?.tabId ?? null, pluginBridge)
}
</script>

<template>
  <div class="shell">
    <header class="topbar">
      <div class="brand-lockup">
        <img src="/icons/logo-22.png" alt="" width="18" height="18">
        <strong>Myna</strong>
      </div>
    </header>

    <section class="browser-status" :class="{ offline: !chat.connected }">
      <span class="status-dot" />
      <span class="status-copy">{{ chat.connected ? 'Myna can use this browser' : 'Waiting for the browser bridge' }}</span>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <button class="icon-button status-menu-button" type="button" aria-label="More actions">
            <MoreHorizontalIcon :size="16" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem @select="chat.newChat">
            New chat
          </DropdownMenuItem>
          <DropdownMenuItem :disabled="!chat.currentTab" @select="chat.toggleCurrentTabIncluded">
            {{ chat.currentTabIncluded ? 'Exclude current tab' : 'Include current tab' }}
          </DropdownMenuItem>
          <DropdownMenuItem @select="pluginsOpen = true">
            Built-in plugins
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </section>

    <div class="session-row">
      <button class="new-chat" type="button" @click="chat.newChat">
        New chat
      </button>
      <div class="mascot-mark" aria-label="小八">
        <img src="/icons/logo.png" alt="" width="52" height="52">
      </div>
      <span class="mascot-name">小八</span>
    </div>

    <Conversation v-if="chat.messages.length" class="conversation-region">
      <ConversationContent class="conversation-content">
        <Message
          v-for="message in chat.messages"
          :key="message.id"
          :from="message.role"
        >
          <MessageContent>
            <MessageResponse :content="message.text" />
            <div v-if="message.toolCalls?.length" class="tool-list">
              <span
                v-for="(call, index) in message.toolCalls"
                :key="call.id || `${call.tool}-${index}`"
                class="tool-pill"
                :class="call.status"
              >
                {{ call.tool }}<template v-if="call.label"> · {{ call.label }}</template>
              </span>
            </div>
          </MessageContent>
        </Message>
      </ConversationContent>
      <ConversationScrollButton />
    </Conversation>

    <main v-else class="empty-stage" />

    <footer class="bottom-dock">
      <button
        v-if="chat.currentTab"
        class="tab-context-card"
        :class="{ excluded: !chat.currentTabIncluded }"
        type="button"
        @click="chat.toggleCurrentTabIncluded"
      >
        <GlobeIcon class="tab-icon" :size="14" />
        <span class="tab-title">{{ chat.currentTab.title }}</span>
        <span class="tab-action">
          {{ chat.currentTabIncluded ? 'Controlling this tab' : 'Let Myna control this tab' }}
        </span>
      </button>

      <PromptInput
        class="myna-prompt"
        multiple
        @submit="handleSubmit"
        @error="handlePromptError"
      >
        <PromptInputBody>
          <InputGroupAddon align="inline-start" class="composer-start">
            <PromptInputActionMenu>
              <PromptInputActionMenuTrigger class="composer-icon" />
              <PromptInputActionMenuContent>
                <PromptInputActionAddAttachments />
              </PromptInputActionMenuContent>
            </PromptInputActionMenu>
          </InputGroupAddon>
          <PromptInputTextarea
            class="myna-textarea"
            placeholder="Message"
            :disabled="!chat.connected"
          />
          <InputGroupAddon align="inline-end" class="composer-end">
            <PromptInputSpeechButton class="composer-icon" />
            <PromptInputSubmit
              :class="['submit-button', chat.streaming ? 'streaming' : 'idle']"
              :disabled="!chat.connected"
              :status="chat.streaming ? 'streaming' : 'ready'"
            />
          </InputGroupAddon>
        </PromptInputBody>
      </PromptInput>
    </footer>

    <section v-if="pluginsOpen" class="plugin-overlay" aria-label="Built-in plugins">
      <header class="plugin-header">
        <div>
          <strong>Built-in plugins</strong>
          <span>{{ plugins.plugins.filter(plugin => plugin.enabled).length }} active</span>
        </div>
        <button class="icon-button" type="button" aria-label="Close plugins" @click="pluginsOpen = false">
          <XIcon :size="16" />
        </button>
      </header>

      <div class="plugin-scroll">
        <p v-if="plugins.error" class="plugin-error">
          {{ plugins.error }}
        </p>
        <p v-if="!plugins.loaded" class="plugin-empty">
          Loading plugins…
        </p>
        <p v-else-if="!plugins.plugins.length" class="plugin-empty">
          Plugins are available when the local hub is connected.
        </p>

        <article v-for="plugin in plugins.plugins" :key="plugin.id" class="plugin-card" :class="{ off: !plugin.enabled }">
          <div class="plugin-icon">
            <component :is="pluginIcon(plugin.id)" :size="17" />
          </div>
          <div class="plugin-main">
            <div class="plugin-title-row">
              <strong>{{ plugin.name }}</strong>
              <span v-if="plugin.builtin">Built in</span>
            </div>
            <p>{{ plugin.description }}</p>
            <div class="plugin-meta">
              <span>{{ plugin.tools.length }} agent {{ plugin.tools.length === 1 ? 'tool' : 'tools' }}</span>
              <span>v{{ plugin.version }}</span>
            </div>
            <div v-if="plugin.enabled && actionsForPlugin(plugin.id).length" class="plugin-actions">
              <button
                v-for="action in actionsForPlugin(plugin.id)"
                :key="action.kind"
                type="button"
                :disabled="!chat.currentTab || plugins.actionBusy[action.kind]"
                :title="action.description"
                @click="runPluginAction(action.kind)"
              >
                {{ actionLabel(action.kind, action.label) }}
              </button>
            </div>
          </div>
          <button
            class="plugin-switch"
            :class="{ on: plugin.enabled }"
            type="button"
            role="switch"
            :aria-checked="plugin.enabled"
            :aria-label="`${plugin.enabled ? 'Disable' : 'Enable'} ${plugin.name}`"
            @click="plugins.setEnabled(plugin.id, !plugin.enabled)"
          >
            <span />
          </button>
        </article>

        <p class="plugin-note">
          Page-side plugins may need a tab reload after being enabled for the first time.
        </p>
      </div>
    </section>
  </div>
</template>
