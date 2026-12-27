// One-time migration to a new, empty PostgreSQL database. Never migrate login sessions.
import { DatabaseSync } from 'node:sqlite'
import pg from 'pg'
import { createSchema } from './db.js'
import { validate, render } from './model.js'

const connectionString = process.env.STUDIO_DATABASE_URL
if (!connectionString || !process.argv[2]) throw Error('Indică baza PostgreSQL și calea sursei SQLite.')
const source = new DatabaseSync(process.argv[2], { readOnly: true })
const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10000 })
const execute = (q, values) => client.query(q, values)
try {
  source.exec('BEGIN')
  const account = source.prepare('select email,password,recovery from studio_owner where id=1').get()
  if (!account?.password) throw Error('Contul sursă nu este activat.')
  const { rev, data } = source.prepare('select rev,data from studio_site where id=1').get()
  const { draft, live } = JSON.parse(data)
  validate(draft)
  validate(live)
  for (const p of live.pages) render(live, p)
  await client.connect()
  await execute('BEGIN')
  const {
    rows: [check],
  } = await execute("select count(*) as n from pg_tables where schemaname='public'")
  if (Number(check.n) !== 0) throw Error('Folosește o bază nouă, fără tabele existente.')
  await createSchema(execute, true)
  await execute('insert into studio_owner(id,email,password,recovery) values(1,$1,$2,$3)', [
    account.email,
    account.password,
    account.recovery,
  ])
  await execute('insert into studio_site(id,rev,data) values(1,$1,$2)', [rev, data])
  let files = 0
  for (const file of source.prepare('select id,content from studio_media').iterate()) {
    await execute('insert into studio_media values($1,$2)', [file.id, Buffer.from(file.content)])
    files++
  }
  const {
    rows: [verify],
  } = await execute(
    'select s.rev, s.data=$1 as exact, (select count(*) from studio_media) as files, o.password=$2 and o.recovery=$3 as account from studio_site s join studio_owner o on s.id=o.id where s.id=1',
    [data, account.password, account.recovery],
  )
  if (!verify?.exact || !verify.account || verify.rev !== rev || Number(verify.files) !== files)
    throw Error('Verificarea transferului a eșuat.')
  await execute('COMMIT')
  console.log('Migrare verificată', { rev, files })
} catch (error) {
  await execute('ROLLBACK').catch(() => {})
  console.error('Migrarea s-a oprit.', error.code || 'Verifică baza de destinație și sursa.')
  process.exitCode = 1
} finally {
  source.close()
  await client.end()
}
