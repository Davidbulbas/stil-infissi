# Lansarea Stil Infissi Studio

Codul din această ramură include modificările de conținut și panoul de administrare. Versiunea oficială inițială este b702095. Pentru o instalare nouă cu un cont deja activat, folosește pașii de mai jos în locul configurării unui cont nou din INSTALARE.md.

1. Alege un serviciu Node.js 24 care permite găzduirea comercială și o bază PostgreSQL dedicată, goală. Folosește o bază separată pentru teste. Nu amesteca secretele celor două instalări. Nu folosi un disc efemer pentru SQLite.
2. Rulează npm ci și npm test. Configurează STUDIO_DATABASE_URL cu TLS prin gestionarea secretelor furnizorului și în sesiunea de migrare. Nu include fișiere .env sau .data în codul publicat.
3. Oprește editarea până la sfârșitul migrării. Verifică ultima schiță și versiunea publicată. Păstrează arhiva site-ului vechi și o copie privată a bazei. Din proiectul cu acces la sursa SQLite rulează comanda de mai jos. Este necesar ca la destinație să nu existe alte tabele în schema public.

```sh
node studio/migrate.js .data/studio.sqlite
```

Procedura citește o singură stare consistentă, transferă datele și verifică în aceeași tranzacție contul activ, starea, revizia și numărul de fișiere. Nu transferă sesiunile. Nu rula studio/setup.js sau studio/import.js peste baza migrată. Codul de recuperare activ rămâne valabil. După lansare, închide vechiul mediu de test sau izolează contul anterior.

4. Pentru găzduirea Node configurează NODE_ENV=production, STUDIO_MODE=production și npm start, cu HTTPS. Pe Vercel, VERCEL_ENV=production selectează automat mesajele oficiale. Instanțele de test nu trebuie să primească STUDIO_MODE=production. Nu configura STUDIO_HTTP=localhost pe un server extern.
5. Înainte de a direcționa vizitatorii, verifică /healthz, /, /chi-siamo.html, /contatti.html, imaginile, /admin și conectarea pe HTTPS. /admin/state și /preview/ trebuie să răspundă cu 401 fără autentificare. Verifică mesajul de confirmare a publicării și starea schițelor. Nu folosi date fictive pe baza oficială.
6. Dacă apare o problemă, oprește editările și revino la versiunea oficială anterioară. Păstrează baza migrată pentru a nu pierde modificările ulterioare. Nu suprascrie baza cu copia inițială.
