// NOTE: content scripts run as classic (non-module) scripts, so this file must
// bundle with no runtime imports. Only type-only imports (erased at build) are
// used here; settings are read inline instead of importing ./lib/storage.
import type { Style, TranscribeAndImproveResponse } from './lib/types'

const OVERLAY_ID = 'voice-dictation-overlay-v1'
const SETTINGS_STORAGE_KEY = 'voiceDictationSettings'

const FALLBACK_STYLES: Style[] = [
  { id: 'email', label: 'Email', description: 'Polite, clear, professional email text', systemPrompt: '' },
  { id: 'note', label: 'Note', description: 'Short, readable note or memo', systemPrompt: '' },
  { id: 'social', label: 'Social', description: 'Friendly social media style post', systemPrompt: '' },
  { id: 'plain', label: 'Plain', description: 'Simple clean-up with no extra formatting', systemPrompt: '' },
]

type OverlaySettings = { styles: Style[]; defaultStyleId: string }

async function readOverlaySettings(): Promise<OverlaySettings> {
  const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY)
  const value = stored?.[SETTINGS_STORAGE_KEY] as
    | { styles?: Style[]; defaultStyleId?: string }
    | undefined

  const styles =
    value?.styles && value.styles.length > 0 ? value.styles : FALLBACK_STYLES
  const defaultStyleId =
    value?.defaultStyleId && styles.some((s) => s.id === value.defaultStyleId)
      ? value.defaultStyleId
      : styles[0].id
  return { styles, defaultStyleId }
}

let mediaRecorder: MediaRecorder | null = null
let activeStream: MediaStream | null = null
let chunks: Blob[] = []

// Remember the editable element that was focused when dictation started, since
// clicking the overlay moves focus away from it.
let targetElement: HTMLElement | null = null

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'startVoiceWrite') {
    void startVoiceWrite()
  }
})

async function startVoiceWrite() {
  const existing = document.getElementById(OVERLAY_ID)
  if (existing) {
    existing.remove()
  }

  targetElement = isEditable(document.activeElement)
    ? (document.activeElement as HTMLElement)
    : findEditableElement()

  const settings = await readOverlaySettings()
  const overlay = buildOverlay(settings)
  document.body.appendChild(overlay)
}

function buildOverlay(settings: OverlaySettings): HTMLElement {
  const overlay = document.createElement('div')
  overlay.id = OVERLAY_ID
  overlay.style.cssText = `
    position: fixed; z-index: 2147483647; right: 16px; bottom: 16px; width: 340px;
    font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a;
  `

  const styleOptions = settings.styles
    .map(
      (style) =>
        `<option value="${escapeHtml(style.id)}" title="${escapeHtml(
          style.description
        )}">${escapeHtml(style.label)}</option>`
    )
    .join('')

  overlay.innerHTML = `
    <div class="vd-panel">
      <div class="vd-header">
        <span>Voice dictation</span>
        <button class="vd-close" title="Close">&times;</button>
      </div>
      <label class="vd-label">Style</label>
      <select class="vd-style">${styleOptions}</select>
      <button class="vd-record" type="button">Start recording</button>
      <div class="vd-status">Ready.</div>
      <div class="vd-result" hidden></div>
    </div>
  `

  injectStyles(overlay)

  const styleSelect = overlay.querySelector<HTMLSelectElement>('.vd-style')!
  styleSelect.value = settings.defaultStyleId

  overlay.querySelector<HTMLButtonElement>('.vd-close')!.addEventListener('click', () => {
    stopStream()
    overlay.remove()
  })

  const recordButton = overlay.querySelector<HTMLButtonElement>('.vd-record')!
  const status = overlay.querySelector<HTMLDivElement>('.vd-status')!
  const result = overlay.querySelector<HTMLDivElement>('.vd-result')!

  recordButton.addEventListener('click', () => {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      stopRecording(recordButton, status)
    } else {
      void beginRecording(recordButton, status, styleSelect, result)
    }
  })

  return overlay
}

async function beginRecording(
  recordButton: HTMLButtonElement,
  status: HTMLDivElement,
  styleSelect: HTMLSelectElement,
  result: HTMLDivElement
) {
  result.hidden = true
  result.textContent = ''

  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (error) {
    status.textContent =
      'Microphone access was blocked. Allow the mic for this page and try again.'
    console.warn('getUserMedia failed', error)
    return
  }

  activeStream = stream
  chunks = []
  const mimeType = pickMimeType()
  mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)

  mediaRecorder.addEventListener('dataavailable', (event) => {
    if (event.data.size > 0) {
      chunks.push(event.data)
    }
  })

  mediaRecorder.addEventListener('stop', () => {
    void handleRecordingStop(status, styleSelect, result)
  })

  mediaRecorder.start()
  recordButton.textContent = 'Stop recording'
  recordButton.classList.add('vd-recording')
  status.textContent = 'Recording... click stop when you are done.'
}

function stopRecording(recordButton: HTMLButtonElement, status: HTMLDivElement) {
  recordButton.disabled = true
  status.textContent = 'Processing...'
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop()
  }
}

async function handleRecordingStop(
  status: HTMLDivElement,
  styleSelect: HTMLSelectElement,
  result: HTMLDivElement
) {
  stopStream()

  const recordButton = document
    .getElementById(OVERLAY_ID)
    ?.querySelector<HTMLButtonElement>('.vd-record')

  const blob = new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' })
  chunks = []

  if (blob.size === 0) {
    status.textContent = 'No audio was captured. Please try again.'
    resetRecordButton(recordButton)
    return
  }

  let response: TranscribeAndImproveResponse
  try {
    const audioBase64 = await blobToBase64(blob)
    response = (await chrome.runtime.sendMessage({
      type: 'transcribe-and-improve',
      audioBase64,
      mimeType: blob.type,
      styleId: styleSelect.value,
    })) as TranscribeAndImproveResponse
  } catch (error) {
    status.textContent = `Something went wrong: ${
      error instanceof Error ? error.message : String(error)
    }`
    resetRecordButton(recordButton)
    return
  }

  if (!response || !response.ok) {
    status.textContent = response?.error ?? 'Unknown error.'
    resetRecordButton(recordButton)
    return
  }

  result.hidden = false
  result.textContent = response.improved

  const inserted = insertText(response.improved)
  if (inserted) {
    status.textContent = 'Inserted into the focused field.'
  } else {
    await copyToClipboard(response.improved)
    status.textContent = 'No text field focused - copied to clipboard.'
  }
  resetRecordButton(recordButton)
}

function resetRecordButton(recordButton: HTMLButtonElement | null | undefined) {
  if (!recordButton) return
  recordButton.disabled = false
  recordButton.textContent = 'Start recording'
  recordButton.classList.remove('vd-recording')
}

function stopStream() {
  activeStream?.getTracks().forEach((track) => track.stop())
  activeStream = null
  mediaRecorder = null
}

function pickMimeType(): string | undefined {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg']
  return candidates.find((type) => MediaRecorder.isTypeSupported(type))
}

// --- Text insertion -------------------------------------------------------

function insertText(text: string): boolean {
  const element =
    isEditable(document.activeElement) ? (document.activeElement as HTMLElement) : targetElement

  if (!element || !isEditable(element)) {
    return false
  }

  element.focus()

  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const start = element.selectionStart ?? element.value.length
    const end = element.selectionEnd ?? element.value.length
    element.value = element.value.slice(0, start) + text + element.value.slice(end)
    const caret = start + text.length
    element.setSelectionRange(caret, caret)
    element.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  }

  if (element.isContentEditable) {
    const selection = window.getSelection()
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0)
      range.deleteContents()
      const node = document.createTextNode(text)
      range.insertNode(node)
      range.setStartAfter(node)
      range.collapse(true)
      selection.removeAllRanges()
      selection.addRange(range)
    } else {
      element.textContent = (element.textContent ?? '') + text
    }
    element.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  }

  return false
}

function isEditable(element: Element | null): boolean {
  if (!element) return false
  if (element instanceof HTMLInputElement) {
    return !element.disabled && !element.readOnly
  }
  if (element instanceof HTMLTextAreaElement) {
    return !element.disabled && !element.readOnly
  }
  return element instanceof HTMLElement && element.isContentEditable
}

function findEditableElement(): HTMLElement | null {
  const fields = Array.from(
    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')
  )
  for (const field of fields) {
    if (isEditable(field) && field.offsetParent !== null) {
      return field
    }
  }
  const editable = document.querySelector<HTMLElement>(
    '[contenteditable="true"], [contenteditable=""]'
  )
  return editable && isEditable(editable) ? editable : null
}

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.left = '-9999px'
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    textarea.remove()
  }
}

// --- Helpers --------------------------------------------------------------

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = reader.result as string
      resolve(result.split(',')[1] ?? '')
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function injectStyles(overlay: HTMLElement) {
  const style = document.createElement('style')
  style.textContent = `
    #${OVERLAY_ID} .vd-panel {
      background: #ffffff; border: 1px solid rgba(15,23,42,0.12); border-radius: 14px;
      padding: 14px; box-shadow: 0 18px 45px rgba(15,23,42,0.18); display: grid; gap: 8px;
    }
    #${OVERLAY_ID} .vd-header {
      display: flex; align-items: center; justify-content: space-between;
      font-weight: 700; font-size: 15px;
    }
    #${OVERLAY_ID} .vd-close {
      border: none; background: transparent; font-size: 20px; line-height: 1;
      cursor: pointer; color: #64748b;
    }
    #${OVERLAY_ID} .vd-label { font-size: 12px; color: #475569; }
    #${OVERLAY_ID} .vd-style {
      width: 100%; padding: 7px 9px; border-radius: 8px; border: 1px solid rgba(15,23,42,0.18);
      background: #fff; color: #0f172a; box-sizing: border-box;
    }
    #${OVERLAY_ID} .vd-record {
      width: 100%; padding: 9px 12px; border: none; border-radius: 10px;
      background: #2563eb; color: #fff; font-weight: 600; cursor: pointer;
    }
    #${OVERLAY_ID} .vd-record:disabled { opacity: 0.65; cursor: default; }
    #${OVERLAY_ID} .vd-record.vd-recording { background: #dc2626; }
    #${OVERLAY_ID} .vd-status { font-size: 12.5px; color: #334155; line-height: 1.4; }
    #${OVERLAY_ID} .vd-result {
      font-size: 12.5px; color: #0f172a; background: #f1f5f9; border-radius: 8px;
      padding: 8px; max-height: 140px; overflow: auto; white-space: pre-wrap;
    }
  `
  overlay.appendChild(style)
}
