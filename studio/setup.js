import { provision, token } from './db.js'
import { writeFileSync, existsSync } from 'node:fs'
const email = process.argv[2]?.toLowerCase(),
  dest = process.argv[3]
if (!dest || existsSync(dest) || !/^\S+@\S+\.\S+$/.test(email))
  throw Error('Indică e-mailul și un fișier privat nou, în afara proiectului')
const code = token()
if (!(await provision(email, code))) throw Error('Contul există deja')
writeFileSync(
  dest,
  'Stil Infissi – activare privată\nCont: ' +
    email +
    '\nCod unic: ' +
    code +
    '\n\nÎn /admin alege „Activare sau recuperare”. După activare, păstrează noul cod de recuperare separat. Acest cod inițial va expira.\n',
  { mode: 0o600, flag: 'wx' },
)
