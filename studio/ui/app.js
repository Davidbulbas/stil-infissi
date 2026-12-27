import { t, language, languagePicker, setLanguage } from './i18n.js'
const $ = (s) => document.querySelector(s),
  root = $('#root'),
  dialog = $('#dialog')
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const uid = () => 'u' + crypto.randomUUID().replaceAll('-', '').slice(0, 10)
const brand = () =>
  '<div class="brand"><i class="mark"></i><div>Stil Infissi<small>' +
  t('Administrare') +
  '</small></div></div>'
const names = () => [
  'Dashboard',
  t('Editor vizual'),
  t('Pagini'),
  t('Fotografii și Media'),
  t('Produse'),
  t('Servicii'),
  t('Proiecte'),
  'Design',
  t('Informații companie'),
  'SEO',
  t('Istoricul modificărilor'),
  t('Setări'),
  t('Deconectare'),
]
const paths = [
  'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  'M3 3l18 8-8 2-2 8z M13 13l8 8',
  'M5 3h10l4 4v14H5z M9 11h6M9 15h6',
  'M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M15 8h1',
  'M12 2l10 5v10l-10 5-10-5V7z M2 7l10 5 10-5M12 12v10',
  'M3 7h18v13H3z M8 7V4h8v3 M3 12h18 M12 11v3',
  'M2 5h8l2 3h10v12H2z',
  'M3 21l5-1L22 6l-4-4L4 16z M14 6l4 4',
  'M5 21V3h14v18M2 21h20M9 7h1m4 0h1M9 11h1m4 0h1M11 21v-5h2v5',
  'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  'M3 10a9 9 0 1 1 1 7 M3 4v6h6M12 7v5l4 2',
  'M3 6h7m4 0h7M3 17h12m4 0h2M10 4h4v4h-4zM15 15h4v4h-4z',
  'M10 3H4v18h6M9 12h12m-5-5 5 5-5 5',
]
const icon = (i) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  paths[i] +
  '"/></svg>'
let data,
  state,
  index = 0,
  tab = 0,
  model,
  selected,
  screen = 0,
  preview = false,
  undo = [],
  redo = [],
  pending = 0,
  saved = 0,
  timer,
  toastTimer,
  queue = Promise.resolve(),
  generation = 0,
  scroll = 0
const page = () => state.pages[index],
  copy = structuredClone
const notify = (m) => {
  clearTimeout(toastTimer)
  $('#toast').textContent = t(m)
  toastTimer = setTimeout(() => ($('#toast').textContent = ''), 5200)
}
async function api(url, body) {
  const file = body instanceof Blob
  const r = await fetch(
    '/admin/' + url,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'X-Studio': '1', 'Content-Type': file ? body.type : 'application/json' },
          body: file ? body : JSON.stringify(body),
        },
  ).catch(() => {
    throw Error('Conexiune indisponibilă')
  })
  const value = await r.json().catch(() => ({}))
  if (!r.ok) throw Error(value.error || 'Conexiune indisponibilă')
  return value
}
window.addEventListener('unhandledrejection', (e) => {
  notify(e.reason.message)
  if (dialog.open) dialog.querySelector('.error').textContent = t(e.reason.message)
})
function loginError(message) {
  $('.error').dataset.issue = message
  $('.error').textContent = t(message)
}
function login(reset = false) {
  root.innerHTML =
    '<div id="auth"><form class="login"><div class="language-row">' +
    brand() +
    languagePicker() +
    '</div>' +
    '<h2>' +
    (reset ? t('Setează parola') : t('Bine ai revenit')) +
    '</h2><p>' +
    (reset
      ? t('Folosește codul privat de activare sau de recuperare.')
      : t('Acces privat pentru administrator.')) +
    '</p><label>E-mail<input type="email" name="email" autocomplete="username" required></label>' +
    (reset ? '<label>' + t('Cod unic') + '<input name="code" autocomplete="off" required></label>' : '') +
    '<label>' +
    (reset ? t('Parolă nouă · minimum 12 caractere') : t('Parolă')) +
    '<input type="password" name="password" autocomplete="' +
    (reset ? 'new' : 'current') +
    '" minlength="12" maxlength="256" required></label><div class="error"></div><button class="primary">' +
    (reset ? t('Salvează parola') : t('Autentificare')) +
    '</button><button type="button" class="plain">' +
    (reset ? t('Înapoi la autentificare') : t('Activare sau recuperare')) +
    '</button></form></div>'
  $('#language').onchange = (event) => {
    const form = $('form')
    const values = new FormData(form)
    const issue = $('.error').dataset.issue
    setLanguage(event.target.value)
    login(reset)
    for (const [name, value] of values) $('form').elements.namedItem(name).value = value
    if (issue) loginError(issue)
    $('#language').focus()
  }
  $('.plain').onclick = () => login(!reset)
  $('form').onsubmit = async (e) => {
    e.preventDefault()
    const b = $('.primary')
    b.disabled = true
    $('#language').disabled = true
    try {
      const r = await api('auth', Object.fromEntries(new FormData(e.target)))
      await init()
      if (r.recovery)
        popup(
          t('Păstrează acest cod privat'),
          '<p>' +
            t(
              'Acest cod înlocuiește codul anterior. Salvează-l într-un manager de parole. Este necesar dacă îți uiți parola.',
            ) +
            '</p><input readonly value="' +
            esc(r.recovery) +
            '">' +
            btn(
              t('Descarcă acest cod'),
              () => download(language === 'it' ? 'Recupero-Stil.txt' : 'Recuperare-Stil.txt', r.recovery),
              'primary',
            ),
        )
    } catch (err) {
      loginError(err.message)
      $('#language').disabled = false
      b.disabled = false
    }
  }
}
function download(name, text) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text]))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
let actions = new Map()
function bind(fn) {
  const id = uid()
  actions.set(id, fn)
  return ' data-act="' + id + '"'
}
const btn = (label, fn, cls = '', disabled = false) =>
  '<button type="button" class="' +
  cls +
  '"' +
  bind(fn) +
  (disabled ? ' disabled' : '') +
  '>' +
  esc(label) +
  '</button>'
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]')
  if (b) actions.get(b.dataset.act)?.(e)
})
document.addEventListener('input', (e) => {
  if (e.target.dataset.act) actions.get(e.target.dataset.act)?.(e.target)
})
function popup(title, body) {
  dialog.innerHTML =
    '<div class="line"><h2>' +
    esc(title) +
    '</h2>' +
    btn(t('Închide'), () => dialog.close(), 'plain') +
    '</div>' +
    body +
    '<p class="error"></p>'
  if (!dialog.open) dialog.showModal()
}
function field(label, obj, key, type = 'text', fallback = '', textIndex) {
  const value = textIndex === undefined ? (obj[key] ?? fallback) : (obj[key] ?? fallback)[textIndex]
  const attr = bind((input) => {
    change(() => {
      if (textIndex !== undefined) {
        obj[key] ??= copy(fallback)
        obj[key][textIndex] = input.value
      } else obj[key] = input.type === 'checkbox' ? input.checked : input.value
    })
    if (tab === 1 && !dialog.open) refresh()
  })
  const content = Array.isArray(type)
    ? '<select' +
      attr +
      '>' +
      type
        .map(
          (v) =>
            '<option value="' +
            esc(v) +
            '" ' +
            (value === v ? 'selected' : '') +
            '>' +
            esc(
              t(
                {
                  left: 'Stânga',
                  center: 'Centru',
                  right: 'Dreapta',
                  finestre: 'Ferestre',
                  porte: 'Uși',
                  protezione: 'Protecție',
                  materiali: 'Materiale',
                }[v] ||
                  v ||
                  'Implicit',
              ),
            ) +
            '</option>',
        )
        .join('') +
      '</select>'
    : type === 'textarea'
      ? '<textarea' + attr + '>' + esc(value) + '</textarea>'
      : '<input type="' +
        type +
        '" ' +
        (type === 'checkbox' ? (value ? 'checked' : '') : 'value="' + esc(value) + '"') +
        attr +
        '>'
  return '<label>' + (type === 'checkbox' ? content + esc(label) : esc(label) + content) + '</label>'
}
const panel = (title, body) => '<div class="panel"><h2>' + esc(title) + '</h2>' + body + '</div>'
const row = (body) => '<div class="row">' + body + '</div>'
const head = (title, text) => '<h1>' + esc(title) + '</h1><p>' + esc(text) + '</p>'
function change(fn) {
  undo.push(copy(state))
  if (undo.length > 60) undo.shift()
  redo = []
  fn()
  schedule()
}
function schedule() {
  pending++
  status(t('Se salvează…'))
  clearTimeout(timer)
  timer = setTimeout(() => flush().catch((e) => notify(e.message)), 760)
}
function flush(action, index) {
  clearTimeout(timer)
  queue = queue
    .catch(() => {})
    .then(async () => {
      if (pending !== saved) {
        const version = pending
        const r = await api('change', { action: 'save', rev: data.rev, draft: state })
        saved = version
        Object.assign(data, r)
      }
      if (action) {
        const r = await api('change', { action, index, rev: data.rev })
        Object.assign(data, r)
        if (action === 'restore') {
          state = r.draft
          undo = []
          redo = []
          selected = null
        }
      }
      status()
    })
    .catch((e) => {
      status(t('Nesalvat · ') + t(e.message))
      throw e
    })
  return queue
}
function status(text) {
  if (!$('#status')) return
  $('#status').textContent =
    text || (pending !== saved ? t('Modificări locale') : data.dirty ? t('Schiță salvată') : t('Sincronizat'))
  $('#undo').disabled = !undo.length
  $('#redo').disabled = !redo.length
  $('#publish').disabled = pending === saved && !data.dirty
}
function rewind(from, to) {
  if (!from.length) return
  to.push(copy(state))
  state = from.pop()
  index = Math.min(index, state.pages.length - 1)
  schedule()
  draw()
}
window.addEventListener('beforeunload', (e) => {
  if (saved !== pending) {
    e.preventDefault()
    e.returnValue = ''
  }
})
async function init() {
  data = await api('state')
  state = data.draft
  await showPanel()
}
async function showPanel() {
  root.innerHTML =
    '<div class="veil"></div><aside>' +
    brand() +
    '<nav>' +
    names()
      .map((n, i) => '<button>' + icon(i) + esc(n) + '</button>')
      .join('') +
    '</nav></aside><div id="main"><div class="bar line"><div class="line"><button class="menu" aria-label="' +
    t('Meniu') +
    '">☰</button>' +
    languagePicker() +
    '<span class="sub" id="status"></span></div><div class="tools"><button id="undo" aria-label="' +
    t('Anulare') +
    '" title="' +
    t('Anulare') +
    '">↶</button><button id="redo" aria-label="' +
    t('Refacere') +
    '" title="' +
    t('Refacere') +
    '">↷</button><button id="preview">' +
    t('Previzualizare') +
    '</button><button id="publish" class="primary">' +
    t('Publică modificările') +
    '</button></div></div><div id="view"></div></div>'
  $('#language').onchange = async (event) => {
    const y = window.scrollY
    const sideY = $('#side')?.scrollTop
    setLanguage(event.target.value)
    $('#toast').textContent = ''
    await showPanel()
    if ($('#side')) $('#side').scrollTop = sideY || 0
    window.scrollTo(0, y)
    $('#language').focus({ preventScroll: true })
  }
  $('.veil').onclick = () => root.classList.remove('open')
  $('.menu').onclick = () => root.classList.add('open')
  document.querySelectorAll('nav button').forEach((el, i) => (el.onclick = () => go(i)))
  $('#undo').onclick = () => rewind(undo, redo)
  $('#redo').onclick = () => rewind(redo, undo)
  $('#preview').onclick = async () => {
    await flush()
    preview = !preview
    tab = 1
    draw()
  }
  $('#publish').onclick = async () => {
    if (
      confirm(
        data.official
          ? t('Publici modificările pe site-ul oficial? Acestea vor fi vizibile tuturor vizitatorilor.')
          : t('Publici toate modificările pe site-ul de test?'),
      )
    ) {
      await flush('publish')
      notify(
        data.official
          ? t('Modificările sunt vizibile pe site-ul oficial.')
          : t('Versiune publicată pe site-ul de test.'),
      )
      draw()
    }
  }
  await draw()
}
async function go(i, p = index, key = null) {
  root.classList.remove('open')
  if (i === 12) {
    if (pending !== saved && !confirm(t('Ai modificări nesalvate. Renunți la ele?'))) return
    await api('logout', {})
    pending = saved
    location.reload()
    return
  }
  index = p
  tab = i
  selected = key
  preview = false
  scroll = 0
  window.scrollTo(0, 0)
  await draw()
}
const choosePage = () =>
  '<select aria-label="Pagina"' +
  bind((el) => {
    selected = null
    index = +el.value
    scroll = 0
    draw()
  }) +
  '>' +
  state.pages
    .map(
      (p, i) =>
        '<option value="' + i + '" ' + (i === index ? 'selected' : '') + '>' + esc(p.name) + '</option>',
    )
    .join('') +
  '</select>'
const files = () =>
  [
    ...state.library,
    ...data.mediaSrcs
      .filter((src) => !state.library.some((x) => x.src === src))
      .map((src) => ({ src, name: src.split('/').pop().split('?')[0], alt: '' })),
  ].filter((x) => !state.removed.includes(x.src))
async function draw() {
  const version = ++generation
  const view = $('#view')
  view.inert = true
  view.setAttribute('aria-busy', 'true')
  document.querySelectorAll('nav button').forEach((el, i) => el.classList.toggle('active', i === tab))
  $('#preview').textContent = preview ? t('Înapoi la editare') : t('Previzualizare')
  status()
  try {
    if ([1, 4, 5, 6].includes(tab)) {
      if ([4, 5].includes(tab)) index = 0
      if (preview) await flush()
      else {
        const response = await api('render', { state, index })
        if (version !== generation) return
        model = response
      }
    }
  } finally {
    if (version === generation) {
      view.inert = false
      view.removeAttribute('aria-busy')
    }
  }
  if (version !== generation) return
  actions.clear()
  if (tab === 0) {
    view.innerHTML =
      '<div class="eyebrow">' +
      t('Spațiu privat · ') +
      (data.official ? t('Site oficial') : t('Versiune de test')) +
      '</div>' +
      head('Dashboard', 'Stil Infissi   /   ' + data.email) +
      '<div class="hero"><div><div class="eyebrow">' +
      t('Site în italiană') +
      '</div><h2>' +
      t('Editează direct în pagină.') +
      '</h2><p>' +
      t('Selectează un text, un buton sau o fotografie. Verifică schița înainte de publicare.') +
      '</p>' +
      row(btn(t('Deschide editorul →'), () => go(1, 0))) +
      '</div><img src="/images/vetrate-angolo-giardino-900.webp" alt=""></div><div class="grid">' +
      [
        [2, state.pages.length],
        [3, files().length],
        [10, data.history.length],
      ]
        .map(([i, count]) =>
          panel(names()[i], '<span class="count">' + count + '</span>' + btn(t('Deschide →'), () => go(i))),
        )
        .join('') +
      '</div>' +
      panel(t('Ultima activitate'), historyLine(data.history[0], 0, false)) +
      backup()
  } else if (tab === 1) editor()
  else if (tab === 2)
    view.innerHTML =
      head(t('Pagini'), t('Gestionează structura site-ului și adresele paginilor.')) +
      row(btn(t('+ Pagină nouă'), () => addPage(), 'primary')) +
      state.pages
        .map(
          (p, i) =>
            '<div class="entry"><b>' +
            esc(p.name) +
            '<br><small>/' +
            esc(p.slug) +
            (p.hidden ? t(' · Ascunsă') : '') +
            '</small></b><div class="tools">' +
            btn(t('Editează'), () => go(1, i)) +
            btn(t('Opțiuni'), () => go(9, i)) +
            btn(t('Duplică'), () => addPage(p)) +
            (i ? btn(t('Șterge'), () => remove(state.pages, i), 'danger') : '') +
            '</div></div>',
        )
        .join('')
  else if (tab === 3)
    view.innerHTML =
      head(
        names()[3],
        t(
          'Fișiere locale și imagini externe utilizate în șabloane. Eliminarea din bibliotecă păstrează versiunile existente.',
        ),
      ) +
      row(btn(t('+ Încarcă fotografie'), () => upload(), 'primary')) +
      '<div class="grid">' +
      files()
        .map(
          (f) =>
            '<div class="panel"><img class="thumb" loading="lazy" src="' +
            esc(f.src) +
            '" alt="' +
            esc(f.alt) +
            '"><h3>' +
            esc(f.name.slice(0, 52)) +
            '</h3>' +
            row(
              btn(t('Detalii'), () => mediaInfo(f)) +
                btn(
                  t('Elimină'),
                  () => {
                    if (confirm(t('Elimini din bibliotecă?'))) {
                      change(() => state.removed.push(f.src))
                      draw()
                    }
                  },
                  'danger',
                ),
            ) +
            '</div>',
        )
        .join('') +
      '</div>'
  else if (tab === 4 || tab === 5)
    view.innerHTML =
      head(names()[tab], t('Editează cardurile și ordinea lor pe pagina principală.')) +
      collections(tab === 4 ? 'produs' : 'serviciu')
  else if (tab === 6)
    view.innerHTML =
      head(
        t('Proiecte'),
        t('Adaugă lucrări documentate ca secțiuni pe pagina aleasă. Galeria de inspirație rămâne separată.'),
      ) +
      choosePage() +
      row(btn(t('+ Adaugă proiect'), () => addBlock('proiect'), 'primary')) +
      blocks(true)
  else if (tab === 7)
    view.innerHTML =
      head(
        'Design',
        t('Setările se aplică tuturor paginilor. Verifică și tema închisă înainte de publicare.'),
      ) +
      panel(
        t('Identitate vizuală'),
        imageOption('Logo', state.theme, 'logo') + imageOption('Favicon', state.theme, 'icon'),
      ) +
      panel(
        t('Stil general'),
        font(state.theme) +
          '<div class="compact">' +
          field(t('Culoare titluri'), state.theme, 'brand', 'color', '#21466b') +
          field(t('Fundal pagină'), state.theme, 'bg', 'color', '#ffffff') +
          field(t('Culoare butoane'), state.theme, 'button', 'color', '#21466b') +
          field(t('Rotunjire butoane · px'), state.theme, 'radius', 'number') +
          field(t('Tranziții · ms'), state.theme, 'duration', 'number') +
          '</div>' +
          field(t('Oprește animațiile'), state.theme, 'still', 'checkbox') +
          btn(t('Restabilește designul inițial'), () => {
            if (confirm(t('Resetezi stilurile globale?'))) {
              change(() => (state.theme = {}))
              draw()
            }
          }),
      )
  else if (tab === 8)
    view.innerHTML =
      head(
        names()[8],
        t(
          'Numerele și linkurile originale se actualizează automat. Câmpurile suplimentare completate apar în subsol.',
        ),
      ) +
      panel(
        t('Contact'),
        '<div class="compact">' +
          Object.entries({
            telefon: t('Telefon cu prefix'),
            whatsapp: t('WhatsApp cu prefix'),
            email: 'E-mail',
            adresa: t('Stradă și număr'),
            oras: t('Cod poștal, oraș și țară'),
            harta: 'Google Maps',
            program: t('Program de lucru'),
            facebook: 'Facebook',
            instagram: 'Instagram',
            social: t('Altă rețea socială'),
            juridic: t('Informații juridice'),
          })
            .map(([k, l]) => field(l, state.company, k))
            .join('') +
          '</div>',
      )
  else if (tab === 9) {
    const p = page()
    view.innerHTML =
      head(t('SEO și opțiuni'), t('Selectează pagina. Textele alternative se editează direct pe imagini.')) +
      row(choosePage()) +
      panel(
        t('Pagină'),
        field(t('Nume'), p, 'name') +
          (index
            ? field(t('Adresă URL după /'), p, 'slug') + field(t('Ascunde pagina'), p, 'hidden', 'checkbox')
            : '<p>' + t('Pagina principală folosește adresa /') + '</p>') +
          field(t('Adaugă link suplimentar în meniul principal'), p, 'nav', 'checkbox') +
          field(t('Titlu SEO'), p, 'title') +
          field(t('Meta descriere'), p, 'description', 'textarea') +
          imageOption(t('Imagine de distribuire'), p, 'share') +
          btn(t('Editează conținutul'), () => go(1)),
      )
  } else if (tab === 10)
    view.innerHTML =
      head(
        names()[10],
        t('Ultimele 60 de salvări și importul inițial. Restaurarea creează o schiță privată.'),
      ) + data.history.map((v, i) => historyLine(v, i, true)).join('')
  else
    view.innerHTML =
      head(t('Setări'), t('Administrator unic · ') + data.email) +
      panel(
        t('Securitate'),
        '<p>' +
          t(
            'Pentru a schimba parola, deconectează-te și folosește codul privat de recuperare. Toate sesiunile existente vor expira.',
          ) +
          '</p>' +
          btn(t('Deconectare'), () => go(12)),
      ) +
      panel(
        t('Stocare'),
        '<p>' +
          (data.cloud ? t('PostgreSQL · server extern') : t('SQLite · disc persistent în mediul de test')) +
          '</p>',
      ) +
      backup()
  drag()
}
function backup() {
  return panel(
    t('Copie de siguranță'),
    row(
      btn(t('Descarcă arhiva ZIP'), async () => {
        await flush()
        location.href = '/admin/backup'
      }) +
        btn(t('Exportă schița locală'), () =>
          download(language === 'it' ? 'bozza.json' : 'schita.json', JSON.stringify(state)),
        ),
    ),
  )
}
function historyLine(v, i, restore) {
  return (
    '<div class="entry"><b>' +
    esc(t(v.label)) +
    '<br><small>' +
    new Date(v.date).toLocaleString(language === 'it' ? 'it-IT' : 'ro-RO') +
    '</small></b>' +
    (restore
      ? btn(t('Restaurează'), async () => {
          if (!confirm(t('Încarci această versiune în schiță?'))) return
          await flush()
          const n = data.history.findIndex((x) => x.date === v.date)
          await flush('restore', n)
          index = 0
          go(1)
        })
      : btn(t('Istoric'), () => go(10))) +
    '</div>'
  )
}
function addPage(base) {
  const name = prompt(t('Numele paginii în italiană'))
  if (!name?.trim()) return
  const p = copy(base || data.templates[0])
  Object.assign(p, {
    name,
    slug:
      (name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48) || 'pagina') +
      '-' +
      uid().slice(-4),
    original: false,
    hidden: false,
    nav: false,
  })
  if (!base) {
    p.blocks = [{ key: uid(), type: 'text' }]
    p.title = name
    p.description = ''
    p.edits[p.blocks[0].key + '-0'] = { text: [name] }
  }
  change(() => state.pages.push(p))
  go(9, state.pages.length - 1)
}
function remove(list, i) {
  if (confirm(t('Ștergi elementul din schiță?'))) {
    change(() => list.splice(i, 1))
    index = Math.min(index, state.pages.length - 1)
    selected = null
    draw()
  }
}
const font = (v) =>
  field('Font', v, 'font', [
    '',
    'Arial',
    'Georgia',
    'Verdana',
    'Tahoma',
    'Trebuchet MS',
    'Times New Roman',
    'Courier New',
    'system-ui',
  ])
let delay, observer
function editor() {
  const frameSrc = preview ? ' src="/preview/' + esc(page().slug) + '"' : ' referrerpolicy="no-referrer"'
  $('#view').innerHTML =
    '<div class="line toolbar">' +
    choosePage() +
    '<div class="tools">' +
    [
      [t('Automat'), 0],
      [t('Telefon'), 390],
      [t('Tabletă'), 820],
      ['Desktop', 1440],
    ]
      .map(([label, n]) =>
        btn(
          label,
          () => {
            screen = n
            draw()
          },
          screen === n ? 'primary' : '',
        ),
      )
      .join('') +
    '</div></div><div class="row"><small>' +
    (preview
      ? t('Previzualizare privată · Interacționează cu pagina')
      : t('Apasă pe un element pentru editare. Navigarea și animațiile sunt active în previzualizare.')) +
    '</small></div><div class="workspace" ' +
    (preview ? 'style="display:block"' : '') +
    '><div class="stage"><iframe title="' +
    t('Pagină') +
    '"' +
    frameSrc +
    '></iframe></div><div id="side"></div></div>'
  const f = $('iframe'),
    stage = $('.stage')
  function fit() {
    const width = screen || Math.max(stage.clientWidth, 320),
      ratio = Math.min(1, stage.clientWidth / width)
    Object.assign(f.style, {
      width: width + 'px',
      height: stage.clientHeight / ratio + 'px',
      transform: 'scale(' + ratio + ')',
      marginLeft: Math.max(0, (stage.clientWidth - width * ratio) / 2) + 'px',
    })
  }
  observer?.disconnect()
  observer = new ResizeObserver(fit)
  observer.observe(stage)
  fit()
  if (!preview) {
    fillFrame(f, true)
    side()
  }
}
function fillFrame(f, center = false) {
  const y = f.contentDocument?.documentElement?.scrollTop || scroll
  f.onload = () => {
    const d = f.contentDocument
    if (!d) return
    d.documentElement.scrollTop = y
    d.addEventListener(
      'click',
      (e) => {
        e.preventDefault()
        e.stopPropagation()
        let node = e.target
        const anchor = node.closest('a,button')
        if (anchor && model.fields[anchor.dataset.key]?.text.length) node = anchor
        while (node && !model.fields[node.dataset?.key]) node = node.parentElement
        if (node) pick(node.dataset.key)
      },
      true,
    )
    d.addEventListener('scroll', () => (scroll = d.documentElement.scrollTop))
    mark(center)
  }
  f.srcdoc = model.html
}
function mark(center = false) {
  const d = $('iframe')?.contentDocument
  d?.querySelector('.studio-focus')?.classList.remove('studio-focus')
  const el = d?.querySelector('[data-key="' + selected + '"]')
  el?.classList.add('studio-focus')
  if (center) el?.scrollIntoView({ block: 'center' })
}
function pick(k) {
  selected = k
  side()
  mark(true)
  if (innerWidth <= 760) $('#side').scrollIntoView({ block: 'start' })
  $('#side').scrollTop = 0
}
function refresh() {
  clearTimeout(delay)
  const version = ++generation
  delay = setTimeout(async () => {
    if (tab !== 1 || preview || generation !== version) return
    const fresh = await api('render', { state, index })
    if (generation !== version) return
    model = fresh
    fillFrame($('iframe'))
  }, 300)
}
// Rebuilding the translated controls or selecting an element must not create an edit.
function edit(key) {
  const { edits } = page()
  if (edits[key]) return edits[key]
  return new Proxy(
    {},
    {
      set(target, property, value) {
        target[property] = value
        edits[key] = target
        return true
      },
    },
  )
}
function side() {
  const box = $('#side'),
    p = page(),
    f = model.fields[selected],
    v = f ? edit(selected) : {}
  let content = ''
  if (f) {
    const k = selected,
      blk = p.blocks.find((b) => b.key === f.block)
    const text = f.text
      .map((s, i) => {
        return field(
          t('Text') + (f.text.length > 1 ? ' ' + (i + 1) : ''),
          v,
          'text',
          s.length > 50 ? 'textarea' : 'text',
          f.text,
          i,
        )
      })
      .join('')
    let props = text
    if (f.link !== undefined) props += field(t('Destinație'), v, 'href', 'text', f.link)
    if (f.label !== undefined) props += field(t('Etichetă accesibilă'), v, 'label', 'text', f.label)
    if (f.category)
      props += field(
        t('Categorie'),
        v,
        'category',
        ['finestre', 'porte', 'protezione', 'materiali'],
        f.category,
      )
    if (f.src !== undefined) {
      props +=
        (f.src ? '<img class="thumb" src="' + esc(f.src) + '" alt="">' : '') +
        row(
          btn(
            t('Alege fotografia'),
            () =>
              picker((file) => {
                change(() => {
                  v.src = file.src
                  v.hidden = false
                  v.alt = file.alt || v.alt || f.alt
                })
                draw()
              }),
            'primary',
          ),
        ) +
        field(t('Text alternativ'), v, 'alt', 'text', f.alt) +
        '<div class="compact">' +
        field(t('Orizontal %'), v, 'x', 'number', 50) +
        field(t('Vertical %'), v, 'y', 'number', 50) +
        '</div>' +
        btn(v.hidden ? t('Afișează imaginea') : t('Elimină imaginea'), () => {
          if (v.hidden || confirm(t('Ascunzi această fotografie?'))) {
            change(() => (v.hidden = !v.hidden))
            draw()
          }
        })
    }
    if (blk)
      props += row(
        btn(t('Secțiune'), () => pick(model.titles[blk.key].key)) +
          btn(blk.hidden ? t('Reactivează') : t('Ascunde'), () => {
            change(() => (blk.hidden = !blk.hidden))
            draw()
          }),
      )
    if (f.item)
      props += btn(t('Opțiuni card'), () =>
        cardDialog(
          Object.entries(model.fields).filter(([id, a]) => a.item === f.item),
          t('Opțiuni card'),
        ),
      )
    let styles =
      font(v) +
      field(t('Aliniere'), v, 'align', ['', 'left', 'center', 'right']) +
      '<div class="compact">' +
      field(t('Mărime · px'), v, 'size', 'number') +
      field(t('Culoare'), v, 'color', 'color', '#21466b') +
      field(t('Fundal'), v, 'bg', 'color', '#ffffff') +
      field(t('Spațiere · px'), v, 'space', 'number') +
      field(t('Lățime %'), v, 'width', 'number') +
      field(t('Înălțime · px'), v, 'height', 'number') +
      '</div>' +
      imageOption(t('Fundal foto'), v, 'background')
    content = panel(
      t('Element selectat'),
      row(btn(t('← Structură'), () => pick(null))) +
        props +
        '<details><summary>' +
        t('Aspect și dimensiuni') +
        '</summary>' +
        styles +
        '</details>' +
        btn(t('Resetează elementul'), () => {
          if (confirm(t('Elimini modificările acestui element?'))) {
            change(() => delete p.edits[k])
            draw()
          }
        }),
    )
  }
  box.innerHTML =
    content +
    panel(
      t('Secțiuni'),
      blocks(false) +
        row(
          btn(t('+ Text și imagine'), () => addBlock('text')) +
            btn(t('+ Serviciu'), () => addBlock('serviciu')) +
            btn(t('+ Proiect'), () => addBlock('proiect')),
        ),
    ) +
    collections('galerie') +
    '<details><summary>' +
    t('Toate elementele și mesajele') +
    '</summary><input type="search" placeholder="' +
    t('Caută în pagină') +
    '" id="search">' +
    Object.entries(model.fields)
      .map(([k, a]) =>
        btn(
          (a.text.join(' ') || a.alt || a.label || a.title || a.tag).slice(0, 68),
          () => pick(k),
          'wide search-item',
        ),
      )
      .join('') +
    '</details>'
  $('#search').oninput = (e) =>
    document
      .querySelectorAll('.search-item')
      .forEach(
        (b) =>
          (b.style.display = b.textContent.toLowerCase().includes(e.target.value.toLowerCase())
            ? ''
            : 'none'),
      )
  drag()
}
function addBlock(type) {
  const key = uid()
  change(() => page().blocks.push({ type, key }))
  go(1, index, key + '-0')
}
function blocks(projects) {
  const list = page().blocks
  return list
    .map((b, i) => {
      if (projects && b.type !== 'proiect') return ''
      const meta = model.titles[b.key]
      if (!meta) return ''
      return entry(
        list,
        i,
        (b.hidden ? '○ ' : '') + meta.title,
        () => (tab === 1 ? pick(meta.key) : go(1, index, meta.key)),
        btn(b.hidden ? t('Arată') : t('Ascunde'), () => {
          change(() => (b.hidden = !b.hidden))
          draw()
        }),
      )
    })
    .join('')
}
function move(list, i, j) {
  if (i === j || j < 0 || j >= list.length) return
  change(() => list.splice(j, 0, list.splice(i, 1)[0]))
  draw()
}
let dragging
function entry(list, i, title, open, extra = '', src = '') {
  const key = uid()
  actions.set(key, { list, i })
  return (
    '<div class="entry" draggable="true" data-order="' +
    key +
    '"><span class="grab">⠿</span>' +
    (src ? '<img src="' + esc(src) + '" alt="">' : '') +
    '<b>' +
    esc(title) +
    '</b><div class="tools">' +
    btn(t('Editează'), open) +
    extra +
    btn('↑', () => move(list, i, i - 1), '', !i) +
    btn('↓', () => move(list, i, i + 1), '', i === list.length - 1) +
    btn(t('Șterge'), () => remove(list, i), 'danger') +
    '</div></div>'
  )
}
function drag() {
  document.querySelectorAll('[data-order]').forEach((n) => {
    const target = actions.get(n.dataset.order)
    n.ondragstart = (e) => {
      dragging = target
      e.dataTransfer.setData('text/plain', n.dataset.order)
    }
    n.ondragover = (e) => {
      if (dragging?.list === target.list) {
        e.preventDefault()
        n.classList.add('over')
      }
    }
    n.ondragleave = () => n.classList.remove('over')
    n.ondrop = (e) => {
      e.preventDefault()
      n.classList.remove('over')
      if (dragging?.list === target.list) move(target.list, dragging.i, target.i)
    }
    n.ondragend = () => (dragging = null)
    const handle = n.querySelector('.grab')
    let over
    handle.onpointerdown = (e) => {
      if (e.pointerType === 'mouse') return
      handle.setPointerCapture(e.pointerId)
      n.classList.add('over')
    }
    handle.onpointermove = (e) => {
      if (!handle.hasPointerCapture(e.pointerId)) return
      over?.classList.remove('over')
      over = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-order]')
      if (actions.get(over?.dataset.order)?.list === target.list) over.classList.add('over')
    }
    handle.onpointerup = (e) => {
      if (!handle.hasPointerCapture(e.pointerId)) return
      const dest = actions.get(over?.dataset.order)
      n.classList.remove('over')
      over?.classList.remove('over')
      if (dest?.list === target.list) move(target.list, target.i, dest.i)
    }
    handle.onpointercancel = () => {
      n.classList.remove('over')
      over?.classList.remove('over')
    }
  })
}
function collections(type) {
  const p = page()
  return Object.entries(p.lists)
    .map(([k, list]) => {
      const template = data.templates.find((t) => t.base === p.base).lists[k]?.[0]
      if (template?.type !== type) return ''
      if (list.length && !Object.values(model.fields).some((f) => f.item === list[0].key)) return ''
      const part = list
        .map((item, i) => {
          const fields = Object.entries(model.fields).filter(([id, f]) => f.item === item.key)
          const photo = fields.find(([id, f]) => f.src !== undefined)?.[1]
          const title =
            fields.find(([id, f]) => /^h[1-4]$/.test(f.tag))?.[1]?.title ||
            fields.find(([id, f]) => f.text.length)?.[1]?.title ||
            t('Card')
          const open = () => cardDialog(fields, title)
          return entry(
            list,
            i,
            title,
            open,
            btn(t('Duplică'), () => duplicate(item, list)),
            photo?.src,
          )
        })
        .join('')
      return panel(
        type === 'produs'
          ? t('Catalog')
          : type === 'galerie'
            ? t('Galerie foto')
            : list[0] && Object.values(model.fields).find((f) => f.item === list[0].key)?.block
              ? model.titles[Object.values(model.fields).find((f) => f.item === list[0].key).block].title
              : t('Servicii'),
        part + btn(t('+ Adaugă'), () => duplicate(template, list, true), 'primary'),
      )
    })
    .join('')
}
function duplicate(item, list, fresh = false) {
  const key = uid(),
    p = page()
  change(() => {
    list.push({ ...item, key })
    if (!fresh)
      for (const [id, f] of Object.entries(model.fields))
        if (f.item === item.key && p.edits[id]) p.edits[key + '-' + id.split('-').at(-1)] = copy(p.edits[id])
  })
  draw().then(() =>
    cardDialog(
      Object.entries(model.fields).filter(([id, f]) => f.item === key),
      t('Card nou'),
    ),
  )
}
function cardDialog(fields, title) {
  let html = ''
  for (const [k, f] of fields) {
    const v = edit(k)
    if (f.category)
      html += field(
        t('Categorie'),
        v,
        'category',
        ['finestre', 'porte', 'protezione', 'materiali'],
        f.category,
      )
    if (f.src !== undefined)
      html +=
        imageOption(t('Imagine'), v, 'src', f.src) + field(t('Text alternativ'), v, 'alt', 'text', f.alt)
    if (f.text.length) {
      html += f.text
        .map((s, i) =>
          field(
            f.tag === 'p' ? t('Descriere') : f.tag === 'h3' ? t('Titlu') : t('Text'),
            v,
            'text',
            s.length > 60 ? 'textarea' : 'text',
            f.text,
            i,
          ),
        )
        .join('')
    }
    if (f.link !== undefined) html += field(t('Destinație'), v, 'href', 'text', f.link)
  }
  popup(
    title,
    html +
      btn(
        t('Gata'),
        () => {
          dialog.close()
          draw()
        },
        'primary',
      ),
  )
  dialog.onclose = () => {
    dialog.onclose = null
    draw()
  }
}
function imageOption(title, obj, key, fallback) {
  const src = obj[key] || fallback
  return (
    '<div><b>' +
    esc(title) +
    '</b>' +
    (src ? '<img class="thumb" alt="" src="' + esc(src) + '">' : '') +
    row(
      btn(t('Alege ') + title.toLocaleLowerCase(language), () =>
        picker((file) => {
          change(() => {
            obj[key] = file.src
            if (key === 'src' && file.alt) obj.alt = file.alt
          })
          draw()
        }),
      ) +
        (obj[key]
          ? btn(t('Resetează'), () => {
              if (confirm(t('Revii la varianta inițială?'))) {
                change(() => delete obj[key])
                draw()
              }
            })
          : ''),
    ) +
    '</div>'
  )
}
function picker(done) {
  const accept = (f) => {
    dialog.close()
    done(f)
  }
  popup(
    t('Alege o fotografie'),
    row(btn(t('+ Încarcă și decupează'), () => upload(accept), 'primary')) +
      '<div class="library">' +
      files()
        .map(
          (f) =>
            '<button' +
            bind(() => accept(f)) +
            '><img class="thumb" loading="lazy" alt="" src="' +
            esc(f.src) +
            '">' +
            esc(f.name.slice(0, 25)) +
            '</button>',
        )
        .join('') +
      '</div>',
  )
}
function mediaInfo(f) {
  let obj = state.library.find((x) => x.src === f.src)
  if (!obj) {
    change(() => state.library.push(f))
    obj = f
  }
  popup(
    t('Detalii fotografie'),
    '<img class="thumb" src="' +
      esc(f.src) +
      '" alt="">' +
      field(t('Denumire'), obj, 'name') +
      field(t('Text alternativ implicit'), obj, 'alt') +
      row(
        btn(t('Salvează'), () => {
          dialog.close()
          draw()
        }) +
          btn(t('Decupează o copie'), async () => {
            const src = f.src.startsWith('http') ? '/admin/source/' + data.mediaSrcs.indexOf(f.src) : f.src
            const response = await fetch(src)
            if (!response.ok)
              throw Error(t('Sursa nu poate fi descărcată. Încarcă originalul de pe dispozitiv.'))
            return crop(await response.blob(), obj.name, null, obj.alt)
          }),
      ),
  )
}
function upload(done) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.onchange = () => {
    const file = input.files[0]
    if (file) crop(file, file.name, done)
  }
  input.click()
}
async function crop(file, name, done, alt = '') {
  const img = await createImageBitmap(file).catch(() => null)
  if (!img) throw Error(t('Format incompatibil. Alege o fotografie JPEG, PNG sau WebP.'))
  popup(
    t('Încadrare'),
    '<canvas></canvas><div class="compact"><label>' +
      t('Format') +
      '<select id="ratio"><option value="0">' +
      t('Original') +
      '</option><option value="1.5">3 × 2</option><option value="1">' +
      t('Pătrat') +
      '</option><option value="1.778">16 × 9</option><option value=".75">' +
      t('Portret') +
      '</option></select></label><label>' +
      t('Lățime · px') +
      '<input id="pixels" type="number" min="64" max="2400" value="' +
      Math.min(img.width, 2000) +
      '"></label></div>' +
      ['Zoom', t('Orizontal'), t('Vertical')]
        .map(
          (l, i) =>
            '<label>' +
            l +
            '<input type="range" min="0" max="100" value="' +
            (i ? 50 : 0) +
            '" id="r' +
            i +
            '"></label>',
        )
        .join('') +
      '<label>' +
      t('Text alternativ în italiană') +
      '<input id="alt" value="' +
      esc(alt) +
      '"></label><button class="primary" id="apply">' +
      t('Salvează fotografia') +
      '</button>',
  )
  const canvas = $('canvas')
  function paint() {
    const ratio = +$('#ratio').value || img.width / img.height
    const w = Math.min(img.width, img.height * ratio) / (1 + Number($('#r0').value) / 30),
      h = w / ratio
    canvas.width = Math.max(1, Math.min(w, 2400 * ratio, 2400, Math.max(64, +$('#pixels').value)))
    canvas.height = Math.max(1, Math.round(canvas.width / ratio))
    canvas
      .getContext('2d')
      .drawImage(
        img,
        ((img.width - w) * $('#r1').value) / 100,
        ((img.height - h) * $('#r2').value) / 100,
        w,
        h,
        0,
        0,
        canvas.width,
        canvas.height,
      )
  }
  dialog.querySelectorAll('input,select').forEach((el) => (el.oninput = paint))
  paint()
  $('#apply').onclick = async (e) => {
    e.target.disabled = true
    try {
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.94))
      if (!blob) throw Error(t('Nu am putut procesa fotografia.'))
      const f = { ...(await api('upload', blob)), name, alt: $('#alt').value }
      change(() => state.library.unshift(f))
      img.close()
      if (done) done(f)
      else {
        dialog.close()
        draw()
      }
    } finally {
      e.target.disabled = false
    }
  }
}
window.addEventListener('focus', async () => {
  if (!data || pending !== saved || dialog.open) return
  const { rev } = await api('revision')
  if (data.rev === rev || pending !== saved || dialog.open) return
  const next = await api('state')
  if (pending !== saved || dialog.open) return
  data = next
  state = next.draft
  undo = []
  redo = []
  index = Math.min(index, state.pages.length - 1)
  await draw()
  notify(t('Schiță actualizată de pe alt dispozitiv.'))
})
setLanguage(language)
root.textContent = t('Se încarcă…')
init().catch(() => login())
