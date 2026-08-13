import { useEffect, useState } from 'react'
import type { Settings, Style } from './lib/types'
import { getSettings, saveSettings, defaultSettings } from './lib/storage'
import { STT_PROVIDER_LIST } from './lib/providers/stt'
import { LLM_PROVIDER_LIST } from './lib/providers/llm'
import './App.css'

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

  return (
    <div className="app">
      <header className="app-header">
        <h1>Voice Dictation</h1>
        <p>Configure speech-to-text, the rewrite model, and your writing styles.</p>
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
          <input
            type="password"
            autoComplete="off"
            placeholder="Paste your STT API key"
            value={settings.apiKeys[settings.sttProvider] ?? ''}
            onChange={(e) => setApiKey(settings.sttProvider, e.target.value)}
          />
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
          <input
            type="password"
            autoComplete="off"
            placeholder="Paste your LLM API key"
            value={settings.apiKeys[settings.llmProvider] ?? ''}
            onChange={(e) => setApiKey(settings.llmProvider, e.target.value)}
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

      <footer className="app-footer">
        <button type="button" className="primary" onClick={onSave}>
          Save settings
        </button>
        {savedAt && <span className="saved">Saved</span>}
      </footer>
    </div>
  )
}

function sttLabel(id: string): string {
  return STT_PROVIDER_LIST.find((provider) => provider.id === id)?.label ?? id
}
