# Stil Infissi · pregătirea testului Cloudflare

Ramura `test/cloudflare-stil-infissi` păstrează aplicația din `acb1e35`, cu editorul RO/IT, șabloanele italiene și imaginile locale. Configurația de mai jos este pentru un test separat, fără domeniu propriu, modificări DNS sau publicare în producție. Sincronizarea Git nu pornește un tunel.

## Arhitectura

Păstrează Node.js 24 și Express pentru toate rutele. Aplicația citește șabloane și imagini de pe disc, procesează fotografii cu modulul nativ Sharp, gestionează autentificarea, schițele și exportul ZIP pe server. O publicare statică în Pages ar ocoli aceste funcții și ar putea expune fișiere interne. Nu indica rădăcina proiectului ca director public. Nu există un director de build static sau un Worker în această versiune. `vercel.json` și `api/index.js` deservesc integrarea Vercel existentă.

Pentru un test fără DNS, folosește un server Node separat și un [Cloudflare Quick Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/). Tunelul transmite cererile HTTP către server. Serverul trebuie să rămână pornit. Acest test nu asigură găzduire permanentă. Pentru funcționare independentă de mediul de dezvoltare, serverul și datele trebuie să fie pe infrastructură proprie sau la un furnizor separat. Verifică disponibilitatea, limitele și costurile înainte de alegerea furnizorului.

## Configurația unui test izolat

| Opțiune | Valoare |
|---|---|
| Ramură | `test/cloudflare-stil-infissi` |
| Director de lucru | Rădăcina unei clone noi, fără date de producție |
| Runtime | Node.js 24.x, npm, suport pentru binarele native Sharp |
| Instalare și verificări | `npm ci`, `npm test`, `sha256sum -c media.sha256` |
| Pornire | `npm start` execută `node studio/server.js` |
| Origine locală | `HOST=127.0.0.1`, `PORT=3100`, cloudflared pe aceeași mașină |
| Mod aplicație | `STUDIO_MODE=test`, fără `VERCEL_ENV` sau `STUDIO_HTTP` |
| Date pentru test local | `NODE_ENV=development` și `STUDIO_DIR` privat pe disc persistent, fără `STUDIO_DATABASE_URL` |
| Alternativă PostgreSQL | `NODE_ENV=production`, `STUDIO_MODE=test`, secret server `STUDIO_DATABASE_URL` cu TLS pentru o bază nouă de test. Fără SQLite în acest mod. |

Rulează comenzile următoare doar într-o sesiune curată, fără variabile sau secrete de producție. Exemplul folosește SQLite separat. Oprește-te la prima eroare. Păstrează calea creată pentru reutilizare la următoarea pornire. Înlocuiește adresa din exemplu cu adresa administratorului autorizat.

```sh
set -e
npm ci
npm test
sha256sum -c media.sha256
unset STUDIO_DATABASE_URL STUDIO_HTTP VERCEL VERCEL_ENV
export HOST=127.0.0.1 PORT=3100 NODE_ENV=development STUDIO_MODE=test
export STUDIO_DIR="$(mktemp -d "$HOME/stil-cloudflare-test.XXXXXXXX")"
echo "$STUDIO_DIR"
node studio/setup.js 'admin@example.invalid' "$STUDIO_DIR/activare.txt"
npm start
```

În alt terminal, verifică mai întâi `curl -fsS http://127.0.0.1:3100/healthz`. Doar când este autorizată expunerea temporară a testului, pornește `cloudflared tunnel --url http://127.0.0.1:3100`. Adresa HTTPS aleatorie de pe trycloudflare.com este publică. Folosește doar date de test. Deschide /admin prin HTTPS pentru cookie-ul Secure. Codul unic rămâne privat. Oprește tunelul după test. Pentru acces privat la întreaga versiune folosește un mediu cu acces restricționat în locul unui Quick Tunnel public.

## Verificări și date

- Transmite toate metodele, cookie-urile și antetul X-Studio către aceeași origine. Respectă Cache-Control și dezactivează cache-ul pentru rutele dinamice, inclusiv /admin, /preview/ și /media/. Nu aplica reguli Cache Everything. Păstrează fișierele încărcate de până la 4 MiB și răspunsurile ZIP.
- Verifică /healthz, /, /chi-siamo.html, /contatti.html, /images/ și /admin. Fără sesiune, /admin/state și /preview/ trebuie să răspundă cu 401. Verifică RO/IT, încărcarea, schițele, restaurarea, contactele, WhatsApp și galeriile. Publică numai în baza izolată de test.
- `media.sha256` verifică toate cele 13 fișiere din images/ la această revizie. Cele 7 fotografii externe sunt referite în index.html și chi-siamo.html. Arhiva lor de migrare se păstrează separat. Verifică drepturile de republicare înainte de a le introduce în depozitul public.
- Git nu include conturi, parole, coduri de recuperare, sesiuni sau baza editorului. La verificarea reviziei 1, schița și conținutul publicat coincideau cu starea inițială, cu zero încărcări suplimentare. Repetă verificarea înainte de migrarea efectivă.
- Pentru transferul real al contului și al conținutului urmează LANSARE.md pe o bază PostgreSQL nouă și goală. Nu executa setup.js înaintea migrării pe acea bază. Nu copia SQLite în Git. Păstrează privat o copie consistentă, inclusiv tranzacțiile WAL.
