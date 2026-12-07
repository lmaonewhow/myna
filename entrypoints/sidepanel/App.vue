<script setup lang="ts">
import type { PromptInputMessage } from '@/components/ai-elements/prompt-input'
import { MoreHorizontalIcon } from '@lucide/vue'
import { onBeforeUnmount, onMounted } from 'vue'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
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
  PromptInputFooter,
  PromptInputSpeechButton,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from '@/components/ai-elements/prompt-input'
import { createChromeHubTransport } from '../../shared/adapters/chrome-hub-transport'
import { createChromeTabContextSource } from '../../shared/adapters/chrome-tab-context'
import { useChatStore } from '../../shared/stores/chat'

const chat = useChatStore()
const transport = createChromeHubTransport()
const tabContext = createChromeTabContextSource()

onMounted(() => {
  void chat.connect(transport)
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
</script>

<template>
  <div class="shell">
    <header class="topbar">
      <div class="brand-lockup">
        <img src="/icons/logo-22.png" alt="" width="18" height="18">
        <strong>Myna</strong>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <button class="icon-button" type="button" aria-label="More actions">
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
        </DropdownMenuContent>
      </DropdownMenu>
    </header>

    <section class="browser-status" :class="{ offline: !chat.connected }">
      <span class="status-dot" />
      <span>{{ chat.connected ? 'Myna can use this browser' : 'Waiting for the browser bridge' }}</span>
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

    <main v-else class="empty-stage">
      <ConversationEmptyState
        title="Read this page with 小八"
        description="Ask about the page, translate a passage, or keep a note while you read."
      />
    </main>

    <footer class="bottom-dock">
      <button
        v-if="chat.currentTab"
        class="tab-context-card"
        :class="{ excluded: !chat.currentTabIncluded }"
        type="button"
        @click="chat.toggleCurrentTabIncluded"
      >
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
          <PromptInputTextarea
            class="myna-textarea"
            placeholder="Message"
            :disabled="!chat.connected"
          />
        </PromptInputBody>
        <PromptInputFooter class="myna-composer-footer">
          <PromptInputTools>
            <PromptInputActionMenu>
              <PromptInputActionMenuTrigger class="composer-icon" />
              <PromptInputActionMenuContent>
                <PromptInputActionAddAttachments />
              </PromptInputActionMenuContent>
            </PromptInputActionMenu>
          </PromptInputTools>
          <div class="composer-actions">
            <PromptInputSpeechButton class="composer-icon" />
            <PromptInputSubmit
              class="submit-button"
              :disabled="!chat.connected"
              :status="chat.streaming ? 'streaming' : 'ready'"
            />
          </div>
        </PromptInputFooter>
      </PromptInput>
    </footer>
  </div>
</template>
