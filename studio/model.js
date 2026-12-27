import { load } from './dom.js'
import { readFileSync, readdirSync } from 'node:fs'
const html = Object.fromEntries(
  ['index', 'chi-siamo', 'contatti'].map((k) => [k, readFileSync(k + '.html', 'utf8')]),
)
export const assets = readdirSync('images').map((x) => 'images/' + x)
const original = {
  telefon: '+39 375 649 8732',
  whatsapp: '393756498732',
  email: 'stilinfissi01@gmail.com',
  adresa: 'Via Angelo Tavanti, 26R',
  oras: '50134 Firenze, Italia',
  harta: load(html.index)('a[href*="google.com/maps"]').attr('href'),
  program: '',
  facebook: '',
  instagram: '',
  social: '',
  juridic: '',
}
const slots = {
  index: 'main>section,main>.marquee',
  'chi-siamo': 'main>.container>section,main>#numeri,body>section,main>section',
  contatti: 'main>.cards>section',
}
const textNodes = (e) =>
  e
    .contents()
    .toArray()
    .filter((t) => t.nodeType === 3 && t.data.trim())
function setup(base) {
  const $ = load(html[base])
  $('body *').each((i, n) => $(n).attr('data-key', 'e' + i))
  $(slots[base]).each((i, n) => $(n).attr('data-block', 's' + i))
  const lists = {}
  $('.service[data-category],.gallery-item,.benefit,.step').each((i, n) => {
    const e = $(n),
      group = e.parent().attr('data-key'),
      key = e.attr('data-key')
    const type = e.hasClass('service') ? 'produs' : e.hasClass('gallery-item') ? 'galerie' : 'serviciu'
    e.attr('data-item', key)
    ;(lists[group] ??= []).push({ key, source: key, type })
  })
  return { $, lists }
}
function page(base, name) {
  const { $, lists } = setup(base)
  return {
    base,
    name,
    slug: base === 'index' ? '' : base + '.html',
    title: $('title').text(),
    description: $('meta[name=description]').attr('content') || '',
    share: '',
    blocks: $(slots[base])
      .toArray()
      .map((n) => ({ key: $(n).attr('data-block') })),
    lists,
    edits: {},
  }
}
export const initial = {
  pages: [page('index', 'Home'), page('chi-siamo', 'Chi siamo'), page('contatti', 'Contatti')],
  company: original,
  theme: {},
  library: [],
  removed: [],
}
export const mediaSrcs = [
  ...new Set([
    ...assets,
    ...Object.values(html).flatMap((h) => {
      const $ = load(h)
      return $('img[src]')
        .toArray()
        .map((n) => $(n).attr('src'))
        .filter(Boolean)
    }),
  ]),
]
const ok = (bool, msg = 'Date invalide') => {
  if (!bool) throw Object.assign(Error(msg), { status: 400 })
}
const str = (x) => typeof x === 'string' && x.length < 10000
const path = (x) =>
  str(x) &&
  /^(https?:\/\/|mailto:|tel:|#|\/(?!\/)|[a-z0-9_-]+(?:\.html)?(?:[?#]|$))/i.test(x) &&
  !/[\s\\<>"]/.test(x)
const media = (x) => !x || mediaSrcs.includes(x) || /^\/media\/[a-f0-9]{32}$/.test(x)
const validKey = (x) =>
  typeof x === 'string' && /^[a-z][a-z0-9-]{0,40}$/.test(x) && !Object.hasOwn(Object.prototype, x)
export function validate(state) {
  const { pages, company, theme, library, removed } = state
  ok(
    Array.isArray(pages) &&
      pages.length &&
      pages.length <= 80 &&
      pages[0].base === 'index' &&
      !pages[0].hidden,
  )
  ok(
    Array.isArray(library) &&
      library.every((x) => media(x.src) && str(x.name) && str(x.alt)) &&
      Array.isArray(removed),
  )
  ok(Object.keys(original).every((k) => str(company[k])))
  for (const k of ['harta', 'facebook', 'instagram', 'social'])
    ok(
      !company[k] || (/^https?:\/\//.test(company[k]) && path(company[k])),
      'Folosește un link complet https://',
    )
  ok(
    /^[+\d ()-]{5,30}$/.test(company.telefon) &&
      /^\+?[\d ]{5,24}$/.test(company.whatsapp) &&
      /^[^\s@?]+@[^\s@?]+$/.test(company.email),
    'Verifică datele de contact',
  )
  ok(media(theme.logo) && media(theme.icon))
  const names = new Set()
  for (const [i, p] of pages.entries()) {
    ok(Object.hasOwn(html, p.base) && [p.title, p.description, p.name, p.slug].every(str) && media(p.share))
    ok(
      ((!i && !p.slug) || /^[a-z0-9][a-z0-9-]{0,74}(\.html)?$/.test(p.slug)) &&
        !['admin', 'api', 'media', 'images', 'index.html', 'studio', 'preview'].includes(p.slug) &&
        !names.has(p.slug),
      'Adresa trebuie să fie unică, fără spații, cu litere mici',
    )
    names.add(p.slug)
    ok(
      Array.isArray(p.blocks) &&
        p.blocks.every(
          (b) => validKey(b.key) && (!b.type || ['text', 'proiect', 'serviciu', 'galerie'].includes(b.type)),
        ),
    )
    for (const [k, list] of Object.entries(p.lists))
      ok(validKey(k) && Array.isArray(list) && list.every((x) => validKey(x.key) && validKey(x.source)))
    for (const [k, v] of Object.entries(p.edits)) {
      ok(
        validKey(k) &&
          (!v.text || (Array.isArray(v.text) && v.text.every(str))) &&
          (!v.href || path(v.href)) &&
          media(v.src) &&
          media(v.background),
        'Verifică linkul, imaginea sau textul',
      )
      for (const a of ['alt', 'label', 'category']) ok(v[a] == null || str(v[a]))
    }
  }
}
const fonts = [
  'Arial',
  'Georgia',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Times New Roman',
  'Courier New',
  'system-ui',
]
const color = (v) => (typeof v === 'string' && /^#[a-fA-F0-9]{6}$/.test(v) ? v : '')
const num = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0))
function decorate(e, v) {
  const css = []
  if (fonts.includes(v.font)) css.push('font-family:' + v.font)
  if (v.size) css.push('font-size:min(' + num(v.size, 12, 100) + 'px,12vw)', 'overflow-wrap:anywhere')
  if (color(v.color)) css.push('color:' + v.color)
  if (color(v.bg)) css.push('background-color:' + v.bg)
  if (['left', 'center', 'right'].includes(v.align)) css.push('text-align:' + v.align)
  if (v.space !== ' ' && String(v.space ?? '')) css.push('padding-block:' + num(v.space, 0, 180) + 'px')
  if (v.width) css.push('width:' + num(v.width, 10, 100) + '%', 'max-width:100%')
  if (v.height) css.push('height:min(' + num(v.height, 40, 1200) + 'px,95vh)')
  if (v.x != null || v.y != null)
    css.push('object-position:' + num(v.x ?? 50, 0, 100) + '% ' + num(v.y ?? 50, 0, 100) + '%')
  if (v.background && media(v.background))
    css.push(
      'background-image:url("' + v.background + '")',
      'background-size:cover',
      'background-position:center',
    )
  if (v.hidden) css.push('display:none')
  if (css.length) e.attr('style', (e.attr('style') || '') + ';' + css.join('!important;') + '!important')
}
function custom($, b) {
  const el = $(
    '<section class="block studio-block"><div class="container"><h2></h2><p></p><img><a class="btn"></a></div></section>',
  ).attr({ 'data-block': b.key, 'data-key': b.key })
  el.find('h2,p,img,a').each((i, n) => $(n).attr('data-key', b.key + '-' + i))
  el.find('h2').text(b.type === 'proiect' ? 'Progetto' : b.type === 'serviciu' ? 'Servizio' : 'Titolo')
  el.find('p').text('Descrizione')
  el.find('a').attr('href', 'contatti.html').text('Contattaci')
  return el
}
export function render(state, p, mode = 'public') {
  const { $ } = setup(p.base),
    c = state.company,
    t = state.theme,
    admin = mode === 'edit',
    fields = {},
    titles = {}
  const groups = new Map()
  for (const n of $(slots[p.base]).toArray()) {
    const parent = n.parentNode
    if (!groups.has(parent)) groups.set(parent, [])
    groups.get(parent).push(n)
  }
  const blocks = new Map()
  for (const nodes of groups.values()) {
    for (const n of nodes) blocks.set($(n).attr('data-block'), $(n))
  }
  // Preserve the original containers while moving sections between their slots.
  const anchors = [...blocks.values()].map((e) => {
    const a = $('<i></i>')
    e.before(a)
    e.remove()
    return a
  })
  let last
  p.blocks.forEach((b, i) => {
    const e = blocks.get(b.key) || custom($, b)
    if (anchors[i]) anchors[i].before(e)
    else if (last) last.after(e)
    else $('main').append(e)
    last = e
    if (b.hidden && !admin) e.attr('data-inactive', '1')
  })
  anchors.forEach((a) => a.remove())
  $('[data-inactive]').remove()
  for (const [group, list] of Object.entries(p.lists)) {
    const parent = $('[data-key="' + group + '"]'),
      old = parent.children('[data-item]')
    const sources = new Map(old.toArray().map((n) => [$(n).attr('data-item'), $(n)]))
    old.remove()
    for (const item of list) {
      const src = sources.get(item.source)
      if (!src) continue
      const clone = src.clone()
      if (item.key !== item.source) {
        clone.attr('data-item', item.key)
        if (clone.attr('id')) clone.attr('id', 'produs-' + item.key)
        clone
          .find('[data-key]')
          .addBack()
          .each((i, n) => $(n).attr('data-key', item.key + '-' + $(n).attr('data-key')))
      }
      parent.append(clone)
    }
  }
  const home = state.pages[0]
  const active = state.pages.filter((x) => !x.hidden)
  const route = (dest) => (mode === 'preview' ? '/preview/' + dest.slug : '/' + dest.slug)
  function mapLink(h) {
    if (h.startsWith('tel:')) return 'tel:+' + c.telefon.replace(/\D/g, '')
    if (h.startsWith('https://wa.me/'))
      return h.replace(/wa.me\/\d+/, 'wa.me/' + c.whatsapp.replace(/\D/g, ''))
    if (h.startsWith('mailto:')) return h.replace(original.email, c.email)
    if (h.startsWith('https://www.google.com/maps/')) return c.harta
    const [name, anchor] = h.split('#')
    if (
      h.startsWith('#') &&
      !p.original &&
      !p.blocks.some((b) => b.key === 's0' && !b.type) &&
      h !== '#inizio'
    )
      return route(home) + h
    const dest =
      name &&
      active.find(
        (d) => (name === d.base + '.html' && d.original) || (mode === 'preview' && name === '/' + d.slug),
      )
    if (
      !dest ||
      (mode !== 'preview' && (dest.slug === name || (dest === home && name === 'index.html' && !home.slug)))
    )
      return h
    return route(dest) + (anchor ? '#' + anchor : '')
  }
  function contact(s) {
    if (c.oras !== original.oras)
      s = s.replace('50134 Firenze, Italia', c.oras).replace('50134 Firenze', c.oras.replace(/, Italia$/, ''))
    return s
      .replace(original.telefon, () => c.telefon)
      .replace(original.email, () => c.email)
      .replace(original.adresa, () => c.adresa)
  }
  $('body [data-key]').each((i, n) => {
    const e = $(n),
      k = e.attr('data-key'),
      v = p.edits[k] || {},
      tag = n.localName
    if (['script', 'style', 'svg', 'path', 'br'].includes(tag) || e.closest('svg').length) return
    const nodes = textNodes(e),
      text = nodes.map((x) => x.data)
    nodes.forEach((x, j) => (x.data = contact(v.text?.[j] ?? x.data)))
    if (e.hasClass('count-up') && v.text) {
      const match = nodes[0]?.data.match(/^(\d+)(.*)$/)
      if (match) e.attr({ 'data-count': match[1], 'data-suffix': match[2] })
      else e.removeClass('count-up')
    }
    const link = tag === 'a',
      image = tag === 'img',
      block = e.attr('data-block')
    if (link) {
      const dest =
        v.href != null ? (mode === 'preview' ? mapLink(v.href) : v.href) : mapLink(e.attr('href') || '')
      e.attr('href', dest)
    }
    if (v.label != null) e.attr('aria-label', v.label)
    if (image) {
      const source = e.closest('header').length && t.logo ? t.logo : v.src
      if (source) {
        e.attr('src', source).removeAttr('srcset sizes onerror')
      }
      if (v.alt != null) e.attr('alt', v.alt)
      if (((!e.attr('src') && e.closest('.studio-block').length) || v.hidden) && !admin) e.remove()
    }
    if (v.category && e.is('.service')) e.attr('data-category', v.category)
    decorate(e, v)
    if (
      admin &&
      (nodes.length ||
        image ||
        link ||
        block ||
        e.attr('data-item') ||
        e.attr('aria-label') ||
        e.is('button,footer,header'))
    ) {
      fields[k] = {
        tag,
        text: nodes.map((x) => x.data),
        link: link ? e.attr('href') : undefined,
        src: image ? e.attr('src') || '' : undefined,
        alt: image ? e.attr('alt') || '' : undefined,
        label: e.attr('aria-label'),
        block: e.closest('[data-block]').attr('data-block'),
        item: e.closest('[data-item]').attr('data-item'),
        category: e.attr('data-category'),
        title: e.text().trim().slice(0, 60),
      }
    }
  })
  $('.service').each((i, n) => {
    const card = $(n),
      h = card.find('h3').text(),
      a = card.find('a[href^="https://wa.me/"]'),
      key = a.attr('data-key')
    if (a.length && !p.edits[key]?.href)
      a.attr(
        'href',
        'https://wa.me/' +
          c.whatsapp.replace(/\D/g, '') +
          '?text=' +
          encodeURIComponent('Buongiorno, vorrei un preventivo per ' + h + '.'),
      )
    const button = card.find('.photo-open')
    if (!p.edits[button.attr('data-key')]?.label && p.edits[card.find('h3').attr('data-key')]?.text)
      button.attr('aria-label', 'Visualizza foto: ' + h)
    if (!card.find('img[src]').length || p.edits[card.find('img').attr('data-key')]?.hidden) button.remove()
  })
  $('.marquee-track a').each((i, n) => {
    const a = $(n),
      h = a.attr('href')
    if (/^#produs-[\w-]+$/.test(h) && !$(h).length) {
      a.next('b').remove()
      a.remove()
    }
  })
  $('[data-block]').each((i, n) => {
    const e = $(n)
    titles[e.attr('data-block')] = {
      title: (e.find('h1,h2').first().text() || e.text()).trim().slice(0, 58),
      key: e.attr('data-key'),
    }
  })
  for (const d of active.filter((d) => d.nav))
    $('.nav').append($('<a></a>').text(d.name).attr('href', route(d)))
  const foot = $('<div class="studio-info"></div>')
  for (const k of ['program', 'juridic']) if (c[k]) foot.append($('<span></span>').text(c[k]))
  for (const k of ['facebook', 'instagram', 'social'])
    if (c[k])
      foot.append(
        $('<a></a>')
          .attr('href', c[k])
          .text(k === 'social' ? 'Social' : k === 'facebook' ? 'Facebook' : 'Instagram'),
      )
  if (foot.children().length) $('footer').append(foot)
  $('title').text(p.title)
  if (!$('meta[name=description]').length) $('head').append('<meta name="description">')
  $('meta[name=description]').attr('content', p.description)
  if (p.share) $('head').append($('<meta property="og:image">').attr('content', p.share))
  if (t.icon) $('head').append($('<link rel="icon">').attr('href', t.icon))
  let css =
    '.studio-info{display:flex;flex-wrap:wrap;gap:16px;padding:24px}.studio-block{padding:60px 6%;overflow-wrap:anywhere}.studio-block img{max-width:100%;height:auto;margin:20px auto}.studio-block p{margin:18px 0}'
  if (color(t.brand)) css += 'body :is(h1,h2,h3,.nav a){color:' + t.brand + '!important}'
  if (color(t.bg)) css += 'body{background:' + t.bg + '!important}'
  if (fonts.includes(t.font))
    css += 'body,body :is(h1,h2,h3,p,a,button){font-family:' + t.font + '!important}'
  if (color(t.button))
    css +=
      'body :is(.btn,.product-quote,.action,.catalog-filter.active){background:' +
      t.button +
      '!important;color:white!important}'
  if (t.radius)
    css +=
      'body :is(.btn,.action,.product-quote,.catalog-filter,.photo-open){border-radius:' +
      num(t.radius, 0, 80) +
      'px!important}'
  if (t.duration) css += 'body *{transition-duration:' + num(t.duration, 0, 2000) + 'ms!important}'
  if (t.still || admin)
    css +=
      '*{animation:none!important;transition:none!important;scroll-behavior:auto!important}.intro-screen{display:none!important}.reveal{opacity:1!important;transform:none!important}'
  if (admin) {
    $('script').remove()
    $('head').prepend(
      '<meta http-equiv="Content-Security-Policy" content="script-src &apos;none&apos;\x3b object-src &apos;none&apos;">',
    )
    $('*').each((i, n) => {
      for (const a of n.getAttributeNames()) if (a.startsWith('on')) $(n).removeAttr(a)
    })
    css +=
      '[data-key]{cursor:pointer}.hero-copy{pointer-events:none}.hero-copy [data-key]{pointer-events:auto!important}.service-body h3,.hero-photo img,.gallery-item span,.gallery-item img,.hero h1,.hero p{pointer-events:auto!important}.gallery-item:after,.service:after,.hero-photo:after,.hero:after{pointer-events:none!important}.service-body h3{z-index:5!important}.studio-focus,[data-key]:hover:not(:has([data-key]:hover)){outline:2px solid #148cce!important;outline-offset:-2px}.studio-block img:not([src]){display:block;width:90%;height:100px;background:#dfeafa}header{transform:none!important}'
  } else {
    $('body *').removeAttr('data-key data-block data-item')
    $('script').each((i, n) => {
      const el = $(n)
      el.text(
        el
          .text()
          .replaceAll('g.addEventListener(', 'g?.addEventListener(')
          .replace("card.id!=='produs-07'", "!img.src.endsWith('/profilo-pvc.webp')"),
      )
    })
  }
  $('head').append('<style>' + css + '</style>')
  return { html: $.html(), fields, titles }
}
initial.pages.forEach((p) => (p.original = true))
