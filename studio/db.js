import pg from 'pg'
import { mkdirSync } from 'node:fs'
import { initial } from './model.js'
import { createHash, randomBytes } from 'node:crypto'
export const token = () => randomBytes(32).toString('base64url')
export const hash = (s) => createHash('sha256').update(s).digest('hex')
export const cloud = !!process.env.STUDIO_DATABASE_URL
let run
if (cloud) {
  const pool = new pg.Pool({
    connectionString: process.env.STUDIO_DATABASE_URL,
    max: 3,
    connectionTimeoutMillis: 10000,
  })
  run = async (sql, args) => (await pool.query(sql, args)).rows
  pool.on('error', () => console.error('Conexiune PostgreSQL întreruptă'))
} else {
  if (process.env.VERCEL || process.env.NODE_ENV === 'production')
    throw Error('STUDIO_DATABASE_URL is required')
  const { DatabaseSync } = await import('node:sqlite')
  const dir = process.env.STUDIO_DIR || '.data'
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(dir + '/studio.sqlite')
  db.exec('pragma busy_timeout=5000; pragma journal_mode=WAL')
  run = async (sql, args = []) => db.prepare(sql.replace(/\$\d+/g, '?')).all(...args)
}
export const rows = run
export const first = async (...args) => (await run(...args))[0]
export async function createSchema(execute, postgres) {
  for (const sql of [
    'create table if not exists studio_owner (id integer primary key check(id=1),email text not null, password text, recovery text not null, epoch integer default 1, attempts integer default 0, deadline bigint default 0)',
    'create table if not exists studio_sessions (digest text primary key, epoch integer not null, expires bigint not null)',
    'create table if not exists studio_site (id integer primary key check(id=1), rev integer not null, data text not null)',
    'create table if not exists studio_media (id text primary key, content bytea not null)',
  ])
    await execute(sql)
  if (postgres)
    for (const table of ['studio_owner', 'studio_sessions', 'studio_site', 'studio_media']) {
      await execute('revoke all on table ' + table + ' from public')
      await execute('alter table ' + table + ' enable row level security')
    }
}
export async function provision(email, code) {
  if (!email || !code || code.length < 32) throw Error('Missing local setup credentials')
  await createSchema(run, cloud)
  await run('insert into studio_site(id,rev,data) values(1,1,$1) on conflict do nothing', [
    JSON.stringify({
      draft: initial,
      live: initial,
      history: [{ date: Date.now(), label: 'Import inițial', state: initial }],
    }),
  ])
  return first(
    'insert into studio_owner(id,email,recovery) values(1,$1,$2) on conflict do nothing returning id',
    [email, hash(code)],
  )
}
export async function read() {
  const { rev, data } = await first('select rev,data from studio_site where id=1')
  return { rev, ...JSON.parse(data) }
}
