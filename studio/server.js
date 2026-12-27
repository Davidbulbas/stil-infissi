import express from 'express'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { ZipArchive } from 'archiver'
import { initial, render, validate, mediaSrcs, assets } from './model.js'
import { read, first, rows, cloud, hash, token } from './db.js'
const app = express()
export default app
app.disable('x-powered-by')
const error = (status, message) => {
  throw Object.assign(Error(message), { status })
}
const official = process.env.VERCEL_ENV === 'production' || process.env.STUDIO_MODE === 'production'
if (official && !cloud) throw Error('Production requires a dedicated PostgreSQL database')
const secure = process.env.STUDIO_HTTP !== 'localhost' || cloud
const cookie = secure ? '__Host-stil' : 'stil-test'
const options = { httpOnly: true, secure, sameSite: 'lax', path: '/' }
const ttl = 12 * 3600 * 1000
const derive = async (p, s) =>
  Buffer.from(await promisify(scrypt)(p, s, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })).toString('hex')
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'private, no-store',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  })
  if (!official || /^\/(admin|preview|media)(\/|$)/i.test(req.path))
    res.set('X-Robots-Tag', 'noindex, nofollow, noarchive')
  if (req.method === 'POST' && (req.get('x-studio') !== '1' || req.get('sec-fetch-site') === 'cross-site'))
    return res.sendStatus(403)
  req.digest = hash(
    (req.get('cookie') || '')
      .split(/;\s*/)
      .find((x) => x.startsWith(cookie + '='))
      ?.slice(cookie.length + 1) || '',
  )
  next()
})
app.use('/images', express.static('images', { index: false, redirect: false }))
app.use(express.json({ limit: '1500kb' }))
app.get('/healthz', async (req, res) => {
  const ready = await first('select 1 as ok from studio_site s join studio_owner o on s.id=o.id where s.id=1')
  res.status(ready ? 200 : 503).json({ ready: !!ready })
})
app.get('/favicon.ico', (req, res) => res.status(204).end())
app.get('/robots.txt', (req, res) =>
  res.type('text/plain').send('User-agent: *\nDisallow: /admin\nDisallow: /preview/\n'),
)
const session = (req) =>
  first(
    'select email from studio_owner o join studio_sessions s on o.epoch=s.epoch where digest=$1 and expires>$2',
    [req.digest, Date.now()],
  )
const guard = async (req, res, next) => {
  const u = await session(req)
  if (!u) return res.status(401).json({ error: 'Autentifică-te din nou.' })
  req.email = u.email
  next()
}
app.use('/admin', (req, res, next) => {
  res.set(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data: blob:; frame-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  )
  next()
})
app.get('/admin', (req, res) => res.sendFile(resolve('studio/ui/index.html')))
app.use('/admin/ui', express.static('studio/ui', { index: false }))
app.post('/admin/auth', async (req, res) => {
  const { email, password, code } = req.body || {}
  const deny = () => error(401, 'Date invalide sau cod expirat.')
  if (typeof password !== 'string' || password.length > 256 || typeof email !== 'string') deny()
  const now = Date.now()
  const u = await first(
    'update studio_owner set attempts=case when deadline<$1 then 1 else attempts+1 end,deadline=case when deadline<$2 then $3 else deadline end where id=1 and (attempts<12 or deadline<$4) returning *',
    [now, now, now + 600000, now],
  )
  if (!u) error(429, 'Încearcă din nou peste 10 minute.')
  if (email.trim().toLowerCase() !== u.email) deny()
  let epoch = u.epoch,
    recovery
  if (code) {
    if (typeof code !== 'string' || !timingSafeEqual(Buffer.from(hash(code.trim())), Buffer.from(u.recovery)))
      deny()
    if (password.length < 12) error(400, 'Alege cel puțin 12 caractere.')
    const salt = token()
    recovery = token()
    const changed = await first(
      'update studio_owner set password=$1,recovery=$2,epoch=epoch+1 where recovery=$3 returning epoch',
      [salt + ':' + (await derive(password, salt)), hash(recovery), u.recovery],
    )
    if (!changed) deny()
    epoch = changed.epoch
  } else {
    if (!u.password) deny()
    const [salt, digest] = u.password.split(':')
    if (!timingSafeEqual(Buffer.from(digest), Buffer.from(await derive(password, salt)))) deny()
  }
  const key = token()
  await rows('update studio_owner set attempts=0 where id=1')
  await rows('delete from studio_sessions where expires<$1', [now])
  await rows('insert into studio_sessions values($1,$2,$3)', [hash(key), epoch, now + ttl])
  res.cookie(cookie, key, { ...options, maxAge: ttl }).json({ recovery })
})
app.use('/admin', guard)
app.post('/admin/logout', async (req, res) => {
  await rows('delete from studio_sessions where digest=$1', [req.digest])
  res.clearCookie(cookie, options).json({})
})
const info = (s) => ({
  rev: s.rev,
  draft: s.draft,
  history: s.history.map(({ date, label }) => ({ date, label })),
  dirty: JSON.stringify(s.draft) !== JSON.stringify(s.live),
})
app.get('/admin/revision', async (req, res) =>
  res.json(await first('select rev from studio_site where id=1')),
)
app.get('/admin/state', async (req, res) =>
  res.json({ ...info(await read()), email: req.email, mediaSrcs, cloud, official, templates: initial.pages }),
)
app.post('/admin/render', (req, res) => {
  const { state, index } = req.body
  validate(state)
  res.json(render(state, state.pages[index], 'edit'))
})
app.post('/admin/change', async (req, res) => {
  const { rev, action, draft, index } = req.body,
    s = await read()
  const conflict = () =>
    error(409, 'Schița s-a schimbat pe alt dispozitiv. Exportă modificările locale înainte de reîncărcare.')
  if (rev !== s.rev) conflict()
  let label = 'Schiță'
  if (action === 'save') {
    validate(draft)
    s.draft = draft
  } else if (action === 'restore' && Number.isInteger(index) && s.history[index]) {
    s.draft = s.history[index].state
    label = 'Restaurare'
  } else if (action === 'publish') {
    validate(s.draft)
    for (const p of s.draft.pages) render(s.draft, p)
    s.live = s.draft
    label = 'Publicare'
  } else error(400, 'Acțiune necunoscută')
  s.history.unshift({ label, date: Date.now(), state: s.draft })
  if (s.history.length > 61) s.history.splice(60, s.history.length - 61)
  const result = await first('update studio_site set rev=rev+1,data=$1 where id=1 and rev=$2 returning rev', [
    JSON.stringify({ draft: s.draft, live: s.live, history: s.history }),
    rev,
  ])
  if (!result) conflict()
  s.rev = result.rev
  res.json(info(s))
})
// Only the fixed, legacy asset list is eligible for importing. Never follow redirects.
app.get('/admin/source/:i', async (req, res) => {
  const src = mediaSrcs[Number(req.params.i)]
  if (!src?.startsWith('https://')) return res.sendStatus(404)
  const r = await fetch(src, { redirect: 'error', signal: AbortSignal.timeout(10000) })
  if (!r.ok || !r.headers.get('content-type')?.startsWith('image/')) return res.sendStatus(422)
  let size = 0
  const chunks = []
  for await (const part of r.body) {
    size += part.length
    if (size > 12000000) return res.sendStatus(413)
    chunks.push(part)
  }
  const output = await sharp(Buffer.concat(chunks), { limitInputPixels: 50000000 })
    .rotate()
    .resize(2400, 2400, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 92 })
    .toBuffer()
  res.type('image/webp').send(output)
})
app.post('/admin/upload', express.raw({ type: 'image/*', limit: '4mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body)) error(400, 'Alege o fotografie.')
  const image = sharp(req.body, { limitInputPixels: 50000000 })
  const meta = await image.metadata().catch(() => ({}))
  if (!['jpeg', 'png', 'webp', 'avif', 'heif'].includes(meta.format))
    error(400, 'Format incompatibil. Alege JPEG, PNG sau WebP.')
  const content = await image
    .rotate()
    .resize(2400, 2400, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer()
  if (content.length > 3500000) error(400, 'Redu dimensiunea imaginii.')
  const id = randomBytes(16).toString('hex')
  await rows('insert into studio_media values($1,$2)', [id, content])
  res.json({ src: '/media/' + id, size: content.length })
})
// Cache only server-rendered published pages. Always verify the database revision.
let published
async function publication() {
  const { rev } = await first('select rev from studio_site where id=1')
  if (published?.rev === rev) return published
  const s = await read()
  const output = new Map()
  published = {
    rev: s.rev,
    state: s.live,
    html(page) {
      if (!output.has(page)) output.set(page, render(s.live, page).html)
      return output.get(page)
    },
  }
  return published
}
app.get('/media/:id', async (req, res) => {
  const { id } = req.params
  if (!/^[a-f0-9]{32}$/.test(id)) return res.sendStatus(404)
  if (!(await session(req))) {
    const current = await publication()
    if (!current.state.pages.some((p) => !p.hidden && current.html(p).includes('/media/' + id)))
      return res.sendStatus(404)
  }
  const file = await first('select content from studio_media where id=$1', [id])
  if (!file) return res.sendStatus(404)
  res.type('image/webp').send(Buffer.from(file.content))
})
app.get('/admin/backup', async (req, res) => {
  const s = await read(),
    zip = new ZipArchive({ zlib: { level: 4 } })
  res.attachment('stil-infissi.zip')
  zip.pipe(res)
  zip.append(JSON.stringify(s), { name: 'studio.json' })
  for (const path of [...assets, 'index.html', 'chi-siamo.html', 'contatti.html'])
    zip.file(path, { name: path })
  for (const { id } of await rows('select id from studio_media')) {
    const row = await first('select content from studio_media where id=$1', [id])
    zip.append(Buffer.from(row.content), { name: 'media/' + id + '.webp' })
  }
  await zip.finalize()
})
app.use('/preview', guard)
app.get(/^\/(preview\/)?[a-z0-9.-]*$/, async (req, res) => {
  const preview = req.path.startsWith('/preview/'),
    slug = req.path.replace(/^\/(preview\/)?/, '')
  const current = preview ? null : await publication(),
    state = preview ? (await read()).draft : current.state
  const p = state.pages.find(
    (d) => d.slug === slug || ((!slug || slug === 'index.html') && d === state.pages[0]),
  )
  if (!p || (!preview && p.hidden)) return res.status(404).send('Pagina non trovata')
  let output = preview ? render(state, p, 'preview').html : current.html(p)
  if (preview) output = output.replace('<head>', '<head><base href="/">')
  res.type('html').send(output)
})
app.use((e, req, res, next) => {
  if (res.headersSent) return next(e)
  res.status(e.status || 500).json({
    error:
      e.status && e.status !== 413
        ? e.message
        : e.status === 413
          ? 'Fișier prea mare'
          : 'Operația a eșuat. Verifică serverul și încearcă din nou.',
  })
})
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  app.listen(Number(process.env.PORT) || 3000, process.env.HOST || '0.0.0.0')
