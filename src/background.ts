import { getSettings } from './lib/storage'
import { getSttProvider } from './lib/providers/stt'
import { getLlmProvider } from './lib/providers/llm'
import type {
  TranscribeAndImproveRequest,
  TranscribeAndImproveResponse,
} from './lib/types'

const VOICE_WRITE_COMMAND = 'voice-write'

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== VOICE_WRITE_COMMAND || !tab?.id) {
    return
  }
  triggerVoiceWrite(tab.id)
})

// Ask the content script to open the recording overlay. If it isn't present
// yet (e.g. a tab loaded before the extension), inject it and retry once.
function triggerVoiceWrite(tabId: number) {
  chrome.tabs.sendMessage(tabId, { type: 'startVoiceWrite' }, () => {
    if (!chrome.runtime.lastError) {
      return
    }
    chrome.scripting.executeScript(
      { target: { tabId }, files: ['content.js'] },
      () => {
        if (chrome.runtime.lastError) {
          console.warn('Could not inject content script:', chrome.runtime.lastError.message)
          return
        }
        chrome.tabs.sendMessage(tabId, { type: 'startVoiceWrite' })
      }
    )
  })
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'transcribe-and-improve') {
    handleTranscribeAndImprove(message as TranscribeAndImproveRequest)
      .then(sendResponse)
      .catch((error: unknown) => {
        sendResponse({ ok: false, error: errorMessage(error) })
      })
    return true // keep the message channel open for the async response
  }
  return undefined
})

async function handleTranscribeAndImprove(
  request: TranscribeAndImproveRequest
): Promise<TranscribeAndImproveResponse> {
  const settings = await getSettings()

  const sttKey = settings.apiKeys[settings.sttProvider]?.trim()
  if (!sttKey) {
    return {
      ok: false,
      error: `No API key set for the ${settings.sttProvider} STT provider. Open the extension settings to add one.`,
    }
  }

  const llmKey = settings.apiKeys[settings.llmProvider]?.trim()
  if (!llmKey) {
    return {
      ok: false,
      error: `No API key set for the ${settings.llmProvider} LLM provider. Open the extension settings to add one.`,
    }
  }

  const style =
    settings.styles.find((item) => item.id === request.styleId) ?? settings.styles[0]
  if (!style) {
    return { ok: false, error: 'No writing styles are configured.' }
  }

  const stt = getSttProvider(settings.sttProvider)
  const transcript = await stt.transcribe({
    audio: base64ToBytes(request.audioBase64),
    mimeType: request.mimeType,
    apiKey: sttKey,
  })

  if (!transcript) {
    return { ok: false, error: 'No speech was detected. Please try again.' }
  }

  const llm = getLlmProvider(settings.llmProvider)
  const model = settings.models[settings.llmProvider]?.trim() || llm.defaultModel
  const improved = await llm.improve({
    text: transcript,
    systemPrompt: style.systemPrompt,
    apiKey: llmKey,
    model,
  })

  return { ok: true, transcript, improved }
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
