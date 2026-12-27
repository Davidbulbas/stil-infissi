# Stil Infissi · Instalare tehnică

Versiunea din această ramură este pentru test. Proiectul static din f8fc4eb rămâne sursa șabloanelor. Paginile sunt generate pe server din acele fișiere și din starea salvată. Nu edita manual structura șabloanelor după inițializare. Cheile editorului sunt derivate din ordinea nodurilor. Pentru schimbări structurale viitoare ale codului, verifică migrarea cheilor într-o copie înainte de a înlocui șabloanele.

## Instalare locală izolată

Folosește Node.js 24 cu npm. Rulează comenzile din rădăcina proiectului. Comanda de inițializare necesită adresa autorizată și un fișier privat nou, în afara depozitului. Nu include fișierul în Git sau în directorul servit.

```sh
npm ci
npm test
node studio/setup.js "$ADMIN_EMAIL" "$HOME/stil-activare.txt"
HOST=127.0.0.1 STUDIO_HTTP=localhost npm start
```

Deschide http://127.0.0.1:3000/admin pe calculatorul local. Variabila STUDIO_HTTP este exclusiv pentru HTTP local. În rest folosește HTTPS și un proxy care transmite cookie-urile. SQLite folosește implicit .data/studio.sqlite. Pentru disc persistent alternativ setează STUDIO_DIR la o cale privată, cu permisiuni limitate la contul aplicației. Nu servi rădăcina depozitului printr-un server static. Nu folosi SQLite pe funcții serverless sau pe un disc efemer.

## Migrare ulterioară către Neon și un preview separat

1. Descarcă din Setări arhiva de siguranță după ultima editare. Păstrează și arhiva codului aferent. Extrage copia de siguranță de încredere într-un dosar privat.
2. Creează în Vercel Storage un proiect Neon Free dedicat testului. Confirmă că planul rămâne gratuit. Verifică limitele de stocare, calcul, trafic, suspendare și restaurare la furnizor. Fișierele WebP sunt stocate în PostgreSQL și consumă din aceeași cotă. Pentru utilizarea comercială verifică separat condițiile găzduirii, inclusiv restricțiile planului Hobby Vercel.
3. Configurează STUDIO_DATABASE_URL numai în mediul de server al preview-ului acestei ramuri și în sesiunea de inițializare securizată. Folosește conexiunea PostgreSQL cu TLS de la Neon. Nu atașa variabile la producție. Nu publica secrete în fișiere, în interfața client sau în jurnale. Aplicația nu acceptă instalări Vercel sau NODE_ENV=production fără PostgreSQL.
4. Rulează următoarele comenzi pe stația de încredere cu acces la noua bază. Rolul de inițializare este proprietarul tabelelor dedicate. RLS exclude celelalte roluri, fără politici de acces public. Numai backendul folosește rolul proprietar. Autorizarea administratorului este verificată pe server. Nu conecta rolul aplicației la o bază comună altor proiecte.

```sh
npm ci
node studio/setup.js "$ADMIN_EMAIL" "$HOME/stil-neon-activare.txt"
node studio/import.js "$DOSAR_COPIE_EXTRASA"
```

Importul este opțional pe o instalare fără date anterioare. Este permis doar la revizia 1. Copiază datele și fișierele, fără a muta parolele sau sesiunile. Pentru o instanță nouă folosește noul cod unic.

5. Creează exclusiv un preview cu Node 24, funcția api/index.js și regulile din vercel.json. Alternativ folosește npm start pe un server Node cu PostgreSQL, HTTPS și portul PORT. Nu expune fișierele proiectului sau baza de date prin altă rută. Verifică din nou autentificarea, schițele, încărcarea, limitele de transfer și ZIP, SEO și publicarea în test. Conectarea Neon și execuția serverless nu au fost testate în versiunea locală.
6. Nu promova acest mediu de test în producție. Pentru lansare este necesară aprobarea proprietarului, izolarea credențialelor și datelor de producție, schimbarea mesajelor explicite de test, revizuirea securității și verificarea restaurării.

## Întreținere

Comenzile npm test și npm audit --omit=dev verifică operațiile principale și dependențele. Testele folosesc o bază temporară separată. Exporturile ZIP conțin schițe private. Ștergerea logică din bibliotecă nu eliberează automat spațiu. Înainte de curățarea manuală a fișierelor verifică referințele din versiunea publicată, schițe și istoric. Păstrează licențele și atribuirile asociate imaginilor. Imaginea originală a profilului PVC aparține lui Kozuch, Wikimedia Commons, CC BY-SA 3.0. Versiunea WebP redimensionată păstrează licența.

- https://commons.wikimedia.org/wiki/File:5-chamber_plastic_window_profile.JPG
- https://creativecommons.org/licenses/by-sa/3.0/
