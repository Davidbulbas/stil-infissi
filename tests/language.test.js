import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'

const { window } = new JSDOM('', { url: 'https://test.invalid/admin' })
globalThis.document = window.document
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: window.localStorage })
const ui = await import('../studio/ui/i18n.js')

test('The administrator chooses a language independently from the Italian page content', async () => {
  assert.equal(ui.language, 'ro')
  ui.setLanguage('ro')
  document.body.innerHTML = ui.languagePicker()
  assert.equal(document.querySelector('#language').value, 'ro')
  assert.deepEqual(
    [...document.querySelectorAll('option')].map((o) => o.textContent),
    ['Română', 'Italiano'],
  )
  ui.setLanguage('it')
  document.body.innerHTML = ui.languagePicker()
  assert.equal(document.querySelector('#language').value, 'it')
  assert.equal(document.querySelector('#language').getAttribute('aria-label'), 'Lingua dell’interfaccia')
  assert.equal(document.documentElement.lang, 'it')
  assert.equal(document.title, 'Stil Infissi · Amministrazione')
  assert.equal(ui.t('Publică modificările'), 'Pubblica modifiche')
  assert.equal(ui.t('Date invalide sau cod expirat.'), 'Dati non validi o codice scaduto.')
  assert.equal(ui.t('Trattiamo profili di nuova generazione'), 'Trattiamo profili di nuova generazione')
  ui.setLanguage('en')
  assert.equal(ui.language, 'it')
  const reload = await import('../studio/ui/i18n.js?reload')
  assert.equal(reload.language, 'it')
  reload.setLanguage('ro')
  assert.equal(reload.t('Publică modificările'), 'Publică modificările')
  assert.equal(document.documentElement.lang, 'ro')
  assert.equal((await import('../studio/ui/i18n.js?back')).language, 'ro')
})

test('All literal panel labels, server errors and revision types have Italian translations', () => {
  ui.setLanguage('it')
  const source = (file) => readFileSync(new URL('../studio/' + file, import.meta.url), 'utf8')
  const labels = [
    ...source('ui/app.js').matchAll(/(?<![\w.])t\(\s*'([^']+)'\s*,?\s*\)/gu),
    ...source('server.js').matchAll(/(?:error\(\d+,\s*|label = |error: )'([^']+)'/gu),
  ]
  assert.ok(labels.length > 150)
  for (const [, label] of labels) assert.notEqual(ui.t(label), label)
  ui.setLanguage('ro')
})

test('Language selection works for the current page with storage disabled', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('Storage disabled')
      },
    })
    const page = await import('../studio/ui/i18n.js?blocked')
    assert.equal(page.language, 'ro')
    page.setLanguage('it')
    assert.equal(page.t('Autentificare'), 'Accedi')
  } finally {
    Object.defineProperty(globalThis, 'localStorage', previous)
  }
})
