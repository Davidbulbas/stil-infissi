// Run against a fresh installation only, from the project root.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { rows, first, read } from './db.js'
import { validate } from './model.js'
import sharp from 'sharp'
const dir = process.argv[2]
if (!dir) throw Error('Indică dosarul cu copia de siguranță extrasă')
const { draft, live, history } = JSON.parse(readFileSync(join(dir, 'studio.json'), 'utf8'))
for (const state of [draft, live, ...history.map((v) => v.state)]) validate(state)
if ((await read()).rev !== 1) throw Error('Importul cere o instalare nouă')
const media = join(dir, 'media')
for (const name of existsSync(media) ? readdirSync(media) : []) {
  if (!/^[a-f0-9]{32}\.webp$/.test(name)) throw Error('Nume media invalid')
  const content = readFileSync(join(media, name))
  if ((await sharp(content).metadata()).format !== 'webp') throw Error('Fișier media invalid')
  await rows('insert into studio_media(id,content) values($1,$2) on conflict do nothing', [
    name.slice(0, 32),
    content,
  ])
}
const saved = await first('update studio_site set rev=2,data=$1 where id=1 and rev=1 returning id', [
  JSON.stringify({ draft, live, history }),
])
if (!saved) throw Error('Versiune schimbată în timpul restaurării')
console.log('Import finalizat')
