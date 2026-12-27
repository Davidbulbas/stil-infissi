import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { load } from '../studio/dom.js'
import sharp from 'sharp'
import { initial, render, validate } from '../studio/model.js'

process.env.STUDIO_DIR = mkdtempSync(join(tmpdir(), 'stil-test-'))
process.env.STUDIO_HTTP = 'localhost'
delete process.env.STUDIO_DATABASE_URL
delete process.env.VERCEL
delete process.env.VERCEL_ENV
delete process.env.STUDIO_MODE
process.env.NODE_ENV = 'test'
const { provision, token } = await import('../studio/db.js')
const { default: app } = await import('../studio/server.js')
test('Paginile inițiale își păstrează textele și imaginile', () => {
  for (const page of initial.pages) {
    const before = load(readFileSync(page.base + '.html', 'utf8')),
      after = load(render(initial, page).html)
    for (const $ of [before, after]) $('style,script').remove()
    assert.equal(after('body').text().replace(/\s/g, ''), before('body').text().replace(/\s/g, ''))
    const media = ($) =>
      $('img')
        .map((i, n) => $(n).attr('src'))
        .get()
    assert.deepEqual(media(after), media(before))
    assert.equal(after('[data-key]').length, 0)
  }
})
test('Conținut controlat, secțiuni, produse, companie și SEO', () => {
  const s = structuredClone(initial),
    p = s.pages[0],
    model = render(s, p, 'edit'),
    $ = load(model.html)
  const key = (selector) => $(selector).first().attr('data-key')
  p.edits[key('#produs-01 h3')] = { text: ['<script>alert(1)</script>'], color: '#88ccaa' }
  p.edits[key('.hero a')] = { href: 'javascript:alert(1)' }
  assert.throws(() => validate(s))
  p.edits[key('.hero a')] = { href: '/test' }
  p.blocks[0].hidden = true
  p.blocks.push({ key: 'newproject', type: 'proiect' })
  p.edits['newproject-0'] = { text: ['Un progetto'] }
  const list = Object.values(p.lists).find((l) => l[0].type === 'produs')
  list.push({ ...list[0], key: 't9' })
  list.reverse()
  p.title = 'Titolo'
  s.company.telefon = '+39 222 222 2222'
  validate(s)
  const out = load(render(s, p).html)
  assert.equal(out('title').text(), 'Titolo')
  assert.equal(out('.hero').length, 0)
  assert.equal(out('.studio-block h2').text(), 'Un progetto')
  assert.equal(out('.service').first().attr('id'), 'produs-t9')
  assert.equal(out('#produs-01 h3 script').length, 0)
  for (const x of s.pages) assert.ok(render(s, x).html.includes('tel:+392222222222'))
})
test('Sesiuni, acces fișiere, conflict între dispozitive, publicare, restaurare, recuperare', async (t) => {
  const email = 'admin@example.com',
    password = token(),
    code = token()
  await provision(email, code)
  const srv = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => srv.once('listening', resolve))
  t.after(() => srv.close())
  const base = 'http://127.0.0.1:' + srv.address().port
  let session = ''
  const api = (path, body, cookie = session, raw = false) =>
    fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: { cookie, 'x-studio': '1', 'content-type': raw ? 'image/webp' : 'application/json' },
      body: raw ? body : JSON.stringify(body),
    })
  for (const path of ['/admin/state', '/preview/', '/admin/backup'])
    assert.equal((await api(path)).status, 401)
  for (const path of ['/studio/server.js', '/.data/studio.sqlite', '/.git/config'])
    assert.equal((await api(path)).status, 404)
  assert.equal((await api('/admin/change', {})).status, 401)
  assert.equal((await api('/admin/register', {})).status, 401)
  assert.equal((await api('/admin/auth', { email, password, code: 'abc' })).status, 401)
  assert.equal((await api('/admin/auth', { email: 'other@example.com', password, code })).status, 401)
  const auth = await api('/admin/auth', { email, password, code })
  const { recovery } = await auth.json()
  assert.ok(recovery)
  assert.equal((await api('/admin/auth', { email, password, code })).status, 401)
  const login = await api('/admin/auth', { email, password })
  session = login.headers.get('set-cookie').split(';')[0]
  const read = async () => await (await api('/admin/state')).json()
  const { draft, rev } = await read()
  const img = await api('/admin/upload', readFileSync('images/persiane.webp'), session, true)
  const { src } = await img.json()
  assert.equal((await api(src, undefined, '')).status, 404)
  assert.equal((await sharp(Buffer.from(await (await api(src)).arrayBuffer())).metadata()).format, 'webp')
  const p = draft.pages[0],
    $ = load(render(draft, p, 'edit').html)
  p.edits[$('#produs-01 img').attr('data-key')] = { src, alt: 'Foto prova' }
  p.title = 'Riservato'
  let update = { action: 'save', rev, draft }
  assert.equal((await api('/admin/change', update)).status, 200)
  assert.equal((await api('/admin/change', update)).status, 409)
  assert.equal((await read()).draft.pages[0].title, 'Riservato')
  assert.ok(!(await (await api('/')).text()).includes('Riservato'))
  assert.ok((await (await api('/preview/')).text()).includes('Riservato'))
  assert.equal((await api(src, undefined, '')).status, 404)
  const act = async (action, index) =>
    assert.equal((await api('/admin/change', { action, index, rev: (await read()).rev })).status, 200)
  await act('publish')
  assert.equal((await api(src, undefined, '')).status, 200)
  assert.ok((await (await api('/', undefined, '')).text()).includes('Riservato'))
  await act('restore', 2)
  await act('publish')
  assert.equal((await api(src, undefined, '')).status, 404)
  assert.ok(!(await (await api('/')).text()).includes('Riservato'))
  assert.equal(
    Buffer.from(await (await api('/admin/backup')).arrayBuffer())
      .subarray(0, 2)
      .toString(),
    'PK',
  )
  const next = token()
  assert.equal((await api('/admin/auth', { email, code: recovery, password: next })).status, 200)
  assert.equal((await api('/admin/state')).status, 401)
  assert.equal((await api('/admin/auth', { email, password })).status, 401)
  assert.equal((await api('/admin/auth', { email, password: next })).status, 200)
})
