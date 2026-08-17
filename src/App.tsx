import { useEffect, useState } from 'react'
import type { Settings, Style } from './settings/types'
import { getSettings, saveSettings, defaultSettings } from './settings/storage'
import { listSttProviders, listLlmProviders } from './providers'
import './App.css'

const STT_PROVIDER_LIST = listSttProviders()
const LLM_PROVIDER_LIST = listLlmProviders()

function makeStyleId(existing: Style[]): string {
  let id = `style-${Date.now()}`
  while (existing.some((style) => style.id === id)) {
    id = `style-${Date.now()}-${Math.floor(Math.random() * 1000)}`
  }
  return id
}

export function App() {
  const [settings, setSettings] = useState<Settings>(defaultSettings)
  const [loaded, setLoaded] = useState(false)
  const [savedAt, setSavedAt] = useState<number | null>(null)

  useEffect(() => {
    void getSettings().then((value) => {
      setSettings(value)
      setLoaded(true)
    })
  }, [])

  function update(patch: Partial<Settings>) {
    setSettings((prev) => ({ ...prev, ...patch }))
    setSavedAt(null)
  }

  function setApiKey(providerId: string, value: string) {
    update({ apiKeys: { ...settings.apiKeys, [providerId]: value } })
  }

  function setModel(providerId: string, value: string) {
    update({ models: { ...settings.models, [providerId]: value } })
  }

  function updateStyle(id: string, patch: Partial<Style>) {
    update({
      styles: settings.styles.map((style) =>
        style.id === id ? { ...style, ...patch } : style
      ),
    })
  }

  function addStyle() {
    const id = makeStyleId(settings.styles)
    update({
      styles: [
        ...settings.styles,
        { id, label: 'New style', description: '', systemPrompt: '' },
      ],
    })
  }

  function deleteStyle(id: string) {
    const remaining = settings.styles.filter((style) => style.id !== id)
    if (remaining.length === 0) return
    update({
      styles: remaining,
      defaultStyleId:
        settings.defaultStyleId === id ? remaining[0].id : settings.defaultStyleId,
    })
  }

  async function onSave() {
    await saveSettings(settings)
    setSavedAt(Date.now())
  }

  if (!loaded) {
    return <div className="app">Loading settings...</div>
  }

  const selectedLlm = LLM_PROVIDER_LIST.find((p) => p.id === settings.llmProvider)
  const selectedStt = STT_PROVIDER_LIST.find((p) => p.id === settings.sttProvider)

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-header-row">
          <div>
            <h1>Voice Dictation</h1>
            <p>Configure speech-to-text, the rewrite model, and your writing styles.</p>
          </div>
          <div className="app-actions">
            <button type="button" className="primary" onClick={onSave}>
              Save
            </button>
            {savedAt && <span className="saved">Saved</span>}
          </div>
        </div>
      </header>

      <section className="card">
        <h2>Speech-to-text</h2>
        <label className="field">
          <span>Provider</span>
          <select
            value={settings.sttProvider}
            onChange={(e) => update({ sttProvider: e.target.value })}
          >
            {STT_PROVIDER_LIST.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{sttLabel(settings.sttProvider)} API key</span>
          <SecretInput
            placeholder="Paste your STT API key"
            value={settings.apiKeys[settings.sttProvider] ?? ''}
            onChange={(value) => setApiKey(settings.sttProvider, value)}
          />
        </label>
        <label className="field">
          <span>Model</span>
          <input
            type="text"
            placeholder={selectedStt?.defaultModel}
            value={settings.models[settings.sttProvider] ?? ''}
            onChange={(e) => setModel(settings.sttProvider, e.target.value)}
          />
          <small>Leave blank to use the default ({selectedStt?.defaultModel}).</small>
        </label>
      </section>

      <section className="card">
        <h2>Text improvement (LLM)</h2>
        <label className="field">
          <span>Provider</span>
          <select
            value={settings.llmProvider}
            onChange={(e) => update({ llmProvider: e.target.value })}
          >
            {LLM_PROVIDER_LIST.map((provider) => (
              <option key={provider.id} value={provider.id}>
                {provider.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{selectedLlm?.label} API key</span>
          <SecretInput
            placeholder="Paste your LLM API key"
            value={settings.apiKeys[settings.llmProvider] ?? ''}
            onChange={(value) => setApiKey(settings.llmProvider, value)}
          />
        </label>
        <label className="field">
          <span>Model</span>
          <input
            type="text"
            placeholder={selectedLlm?.defaultModel}
            value={settings.models[settings.llmProvider] ?? ''}
            onChange={(e) => setModel(settings.llmProvider, e.target.value)}
          />
          <small>Leave blank to use the default ({selectedLlm?.defaultModel}).</small>
        </label>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Writing styles</h2>
          <button type="button" className="secondary" onClick={addStyle}>
            + Add style
          </button>
        </div>

        <label className="field">
          <span>Default style</span>
          <select
            value={settings.defaultStyleId}
            onChange={(e) => update({ defaultStyleId: e.target.value })}
          >
            {settings.styles.map((style) => (
              <option key={style.id} value={style.id}>
                {style.label}
              </option>
            ))}
          </select>
        </label>

        <div className="styles">
          {settings.styles.map((style) => (
            <div className="style-item" key={style.id}>
              <div className="style-row">
                <input
                  className="style-label"
                  type="text"
                  value={style.label}
                  placeholder="Label"
                  onChange={(e) => updateStyle(style.id, { label: e.target.value })}
                />
                <button
                  type="button"
                  className="danger"
                  disabled={settings.styles.length <= 1}
                  onClick={() => deleteStyle(style.id)}
                >
                  Delete
                </button>
              </div>
              <input
                type="text"
                value={style.description}
                placeholder="Short description"
                onChange={(e) => updateStyle(style.id, { description: e.target.value })}
              />
              <textarea
                rows={3}
                value={style.systemPrompt}
                placeholder="System prompt used to rewrite the transcript"
                onChange={(e) => updateStyle(style.id, { systemPrompt: e.target.value })}
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function sttLabel(id: string): string {
  return STT_PROVIDER_LIST.find((provider) => provider.id === id)?.label ?? id
}

function SecretInput({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="secret-input">
      <input
        type={visible ? 'text' : 'password'}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="secret-toggle"
        aria-label={visible ? 'Hide API key' : 'Show API key'}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  )
}

function EyeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 5C7 5 2.73 8.11 1 12c1.73 3.89 6 7 11 7s9.27-3.11 11-7c-1.73-3.89-6-7-11-7zm0 11.5A4.5 4.5 0 1 1 12 8a4.5 4.5 0 0 1 0 9.5z"
      />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-3.89-6-7-11-7-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46A11.804 11.804 0 0 0 1 12c1.73 3.89 6 7 11 7 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.33-.08.67-.08 1.02 0 2.48 2.02 4.5 4.5 4.5.35 0 .69-.03 1.02-.08l1.55 1.55A7.028 7.028 0 0 1 12 17.5c-2.76 0-5-2.24-5-5 0-1.74.89-3.27 2.24-4.17z"
      />
    </svg>
  )
}
