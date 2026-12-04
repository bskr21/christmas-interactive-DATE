import {api, headRevision, consumeAuthRedirect, sendMagicLink, signedInEmail, hasSession, signOut, uploadPhoto, uploadMusic} from '/backend.js'

const app = document.querySelector('#app')
const role = location.pathname.slice(1)
const activities = {
  memories: {title: 'Our Memories', icon: '▧', blurb: 'Slideshow foto komunitas di layar TV'},
  sharing: {title: 'Christmas Sharing', icon: '✧', blurb: 'Bagikan cerita Natalmu dari HP', limit: 600, noun: 'Cerita', fallback: 'Momen apa tahun ini yang paling ingin kamu ceritakan ke teman-teman DATE?'},
  gratitude: {title: 'Gratitude Tree', icon: '♢', blurb: 'Ucapan syukur menjadi ornamen pohon', limit: 180, noun: 'Ucapan syukur', fallback: 'Apa satu hal yang kamu syukuri tahun ini?'}
}
const PAGE_CHARS = 260
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
const joinUrl = new URL('/join', location.origin).href
const audio = new Audio()
audio.loop = true
let current, adminState, connected, sending = false, clockOffset = 0
let slideTimer, shownSlide, localFailed = new Set(), seenOrnaments = new Set(), participantUi
const pending = new Map()
if (role === 'display') document.body.classList.add('projection')
const scene = name => document.body.dataset.scene = name
// M1 (Our Memories on TV): bare chrome, the brand becomes a house icon back to the home page.
const brand = document.querySelector('.brand')
const brandHtml = brand.innerHTML
function chrome(memoriesTv) {
  const on = Boolean(memoriesTv)
  document.body.classList.toggle('memories-tv', on)
  document.querySelector('.top nav').hidden = on
  if (on) {
    brand.setAttribute('aria-label', 'Kembali ke beranda')
    brand.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-6h4v6"/></svg>'
  } else {
    brand.removeAttribute('aria-label')
    brand.innerHTML = brandHtml
  }
}

// ---------- helpers ----------
function element(tag, value, className) {
  const el = document.createElement(tag)
  if (value) el.textContent = value
  if (className) el.className = className
  return el
}
function button(label, handler, secondary = false) {
  const el = element('button', label, secondary ? 'secondary' : '')
  el.type = 'button'
  el.addEventListener('click', handler)
  return el
}
function link(text, href) {
  const el = element('a', text, 'button secondary')
  el.href = href
  return el
}
function stack(...children) {
  const panel = element('section', '', 'panel')
  panel.append(...children)
  return panel
}
function hero(title, subtitle, welcome = false) {
  const header = element('section', '', 'hero')
  header.append(document.querySelector('#ornament').content.cloneNode(true))
  if (welcome) header.append(element('small', 'Christmas at Our Home'))
  header.append(element('h1', title))
  if (welcome) header.append(element('span', 'DATE GRAHA RAYA 3', 'sub'))
  if (subtitle) header.append(element('p', subtitle))
  return header
}
function homeLink() {
  const el = element('a', '', 'home-link')
  el.href = '/'
  el.setAttribute('aria-label', 'Kembali ke beranda')
  el.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 11.5 12 4l9 7.5M5.5 10v9.5h4.5v-5.5h4v5.5h4.5V10"/></svg>'
  return el
}
// Artwork scenes (Christmas Sharing + Gratitude Tree): shared background, glass boxes, no top bar
const artScene = activity => {
  document.body.classList.toggle('sharing-scene', activity === 'sharing' || activity === 'gratitude')
  document.body.classList.toggle('gratitude-scene', activity === 'gratitude')
}
function status() {
  const el = element('p', '', 'status')
  el.setAttribute('role', 'status')
  return el
}
function labelled(text, control) {
  const label = element('label', text)
  label.append(control)
  return label
}
const connection = status()
app.after(connection)
connection.classList.add('connection')
const anonim = name => name || 'Anonim'
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16))
const store = {
  read(name, fallback) { try { return JSON.parse(sessionStorage.getItem(name)) ?? fallback } catch { return fallback } },
  write(name, value) { try { sessionStorage.setItem(name, JSON.stringify(value)) } catch { /* private mode: draft stays in memory only */ } }
}
function paginate(text, size = PAGE_CHARS) {
  const pages = []
  let page = ''
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (word.length > size) {
      if (page) { pages.push(page); page = '' }
      pages.push(word.slice(0, size))
      word = word.slice(size)
    }
    if (page && (page + ' ' + word).length > size) { pages.push(page); page = word }
    else page = page ? page + ' ' + word : word
  }
  if (page) pages.push(page)
  return pages.length ? pages : ['']
}

function joinBox() {
  const join = element('div', '', 'join-box')
  const image = element('img')
  image.src = '/api/qr?url=' + encodeURIComponent(joinUrl)
  image.alt = 'Pindai untuk membuka halaman peserta'
  image.width = 112
  image.height = 112
  const address = element('a', joinUrl, 'join-address')
  address.href = joinUrl
  join.append(image, address)
  return join
}

// ---------- salju ----------
function startSnow(canvas) {
  const ctx = canvas.getContext('2d')
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 64
  const sctx = sprite.getContext('2d')
  const grad = sctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(.35, 'rgba(255,255,255,.85)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  sctx.fillStyle = grad
  sctx.fillRect(0, 0, 64, 64)
  let w = 0, h = 0, dpr = 1
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2)
    w = innerWidth
    h = innerHeight
    canvas.width = w * dpr
    canvas.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  resize()
  addEventListener('resize', resize)
  const count = Math.round(Math.min(150, Math.max(60, w * h / 6500)))
  const flakes = Array.from({length: count}, () => {
    const depth = Math.random() ** 1.6
    return {x: Math.random() * w, y: Math.random() * h, size: 3 + depth * 13, speed: 12 + depth * 34, drift: 6 + Math.random() * 14, phase: Math.random() * 6.28, freq: .25 + Math.random() * .4, alpha: .5 + depth * .5}
  })
  const draw = time => {
    ctx.clearRect(0, 0, w, h)
    for (const f of flakes) {
      const x = f.x + Math.sin(time * f.freq + f.phase) * f.drift
      ctx.globalAlpha = f.alpha
      ctx.drawImage(sprite, x - f.size / 2, f.y - f.size / 2, f.size, f.size)
    }
    ctx.globalAlpha = 1
  }
  if (reduceMotion.matches) return draw(0)
  let last = performance.now()
  const frame = now => {
    if (!canvas.isConnected) return removeEventListener('resize', resize)
    const dt = Math.min((now - last) / 1000, .05)
    last = now
    for (const f of flakes) {
      f.y += f.speed * dt
      if (f.y > h + f.size) { f.y = -f.size; f.x = Math.random() * w }
    }
    draw(now / 1000)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

// ---------- gundukan salju ----------
const driftShapes = [
  "M0 60C0 44 8 38 26 35C42 33 52 22 78 20C98 18 112 26 128 18C146 8 172 6 196 14C214 20 230 12 252 10C278 8 292 20 312 22C336 24 350 16 366 28C382 36 400 40 400 60Z",
  "M0 60C6 46 24 42 44 36C70 30 90 14 128 12C170 10 188 20 220 18C256 16 276 30 310 34C346 38 388 44 400 60Z",
  "M0 60C0 50 14 40 34 38C60 36 70 26 96 22C124 18 140 30 170 24C196 18 214 6 246 8C282 10 300 28 330 30C362 32 396 42 400 60Z"
]
const driftImage = shape => {
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 60' preserveAspectRatio='none'><defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#fff'/><stop offset='.55' stop-color='#f1f6fc'/><stop offset='1' stop-color='#cfdcec'/></linearGradient></defs><path fill='url(#g)' d='" + shape + "'/></svg>"
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27') + '")'
}
// pos: posisi kiri (%), w: lebar (%), h: tinggi maksimum (rem), at: detik mulai muncul, over: detik sampai penuh
const driftPlan = [
  [{pos: 27, w: 46, h: 2.7, at: 0, over: 110, shape: 0}, {pos: -3, w: 24, h: 1.3, at: 15, over: 80, shape: 2}, {pos: 80, w: 17, h: .9, at: 50, over: 70, shape: 1}],
  [{pos: 62, w: 42, h: 2.5, at: 0, over: 120, shape: 1}, {pos: 33, w: 22, h: 1.1, at: 8, over: 60, shape: 0}, {pos: -2, w: 14, h: .8, at: 65, over: 60, shape: 2}],
  [{pos: 10, w: 34, h: 1.9, at: 0, over: 100, shape: 2}, {pos: 72, w: 31, h: 2.3, at: 22, over: 100, shape: 0}, {pos: 46, w: 16, h: .8, at: 75, over: 60, shape: 1}],
  [{pos: 8, w: 52, h: 2.9, at: 0, over: 120, shape: 0}, {pos: 78, w: 25, h: 1.6, at: 10, over: 90, shape: 2}, {pos: 60, w: 14, h: .8, at: 55, over: 60, shape: 1}]
]
function buildDrifts(targets) {
  if (matchMedia('(max-width:640px)').matches) return
  const piles = []
  targets.forEach((target, index) => {
    const layer = element('div', '', 'drift-layer')
    for (const plan of driftPlan[index % driftPlan.length]) {
      const pile = element('span', '', 'pile')
      pile.style.cssText = 'left:' + plan.pos + '%;width:' + plan.w + '%;height:' + (plan.h * 1.3).toFixed(2) + 'rem;background-image:' + driftImage(driftShapes[plan.shape])
      layer.append(pile)
      piles.push({pile, plan})
    }
    target.append(layer)
  })
  const start = Date.now()
  const update = () => {
    if (!piles[0].pile.isConnected) return clearInterval(timer)
    const seconds = reduceMotion.matches ? 9999 : (Date.now() - start) / 1000
    for (const {pile, plan} of piles) {
      const t = Math.min(Math.max((seconds - plan.at) / plan.over, 0), 1)
      pile.style.setProperty('--g', seconds < plan.at ? 0 : (.3 + .7 * (1 - (1 - t) ** 2)).toFixed(3))
    }
  }
  const timer = setInterval(update, 1000)
  setTimeout(update, 400)
}

// ---------- home ----------
function home() {
  scene('cabin')
  document.body.classList.add('is-home')
  const cards = element('div', '', 'cards')
  for (const info of Object.values(activities)) {
    const card = element('a', '', 'card')
    card.href = '/join'
    const symbol = element('span', info.icon, 'card-icon')
    symbol.setAttribute('aria-hidden', 'true')
    const arrow = element('i', '→', 'card-arrow')
    arrow.setAttribute('aria-hidden', 'true')
    card.append(symbol, element('strong', info.title), arrow)
    cards.append(card)
  }
  const snow = element('canvas', '', 'snowfall')
  snow.setAttribute('aria-hidden', 'true')
  app.replaceChildren(hero('Merry Christmas!', '', true), cards, snow)
  startSnow(snow)
  buildDrifts([...cards.children, app.querySelector('.hero h1')].filter(Boolean))
}

// ---------- TV ----------
function display() {
  clearInterval(slideTimer)
  shownSlide = undefined
  const info = activities[current.activity]
  const memoriesTv = current.activity === 'memories'
  chrome(memoriesTv)
  scene(memoriesTv ? 'memories' : !info ? 'cabin' : 'hearth')
  const sharing = current.activity === 'sharing' || current.activity === 'gratitude'
  artScene(current.activity)
  const controls = element('div', '', 'actions')
  if (!sharing) controls.append(button('Layar penuh', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { connection.textContent = 'Layar penuh tidak tersedia di browser ini.' }
  }, true))
  const parts = memoriesTv ? [] : [hero(info ? info.title : 'Merry Christmas!', info ? '' : 'Sesi akan dimulai setelah host siap.', !info)]
  if (current.activity === 'memories') parts.push(slideshowView())
  else if (info) {
    const prompt = element('p', current.prompt, 'paper')
    const closed = element('p', '', 'status closed-note')
    closed.setAttribute('role', 'status')
    parts.push(prompt, closed)
    parts.push(current.activity === 'gratitude' ? treeView() : storyView())
  }
  if (!memoriesTv) parts.push(joinBox(), controls)
  if (sharing) parts.unshift(homeLink())
  app.replaceChildren(...parts)
  tvUpdate()
  if (current.activity === 'memories') slideTimer = setInterval(slideTick, 250)
}

function tvUpdate() {
  const closed = app.querySelector('.closed-note')
  if (closed) closed.textContent = current.open ? '' : 'Pengiriman ditutup oleh host. Hasil tetap tampil di layar.'
  if (current.activity === 'sharing') storyUpdate()
  if (current.activity === 'gratitude') treeUpdate()
  if (current.activity === 'memories') slideTick()
  audioUpdate()
}

// Our Memories: TV follows host controls; position is derived from server state so every screen agrees.
function slideshowView() {
  const wrap = element('section', '', 'album')
  wrap.setAttribute('aria-label', 'Slideshow Our Memories')
  const frame = element('div', '', 'slide-frame')
  frame.append(element('div', '', 'slide'), element('div', '', 'slide'))
  const empty = element('p', 'Belum ada foto. Foto dari album akan tampil di sini.', 'album-empty')
  const meta = element('div', '', 'album-meta')
  meta.append(element('p', '', 'album-caption'), element('span', '', 'album-count'))
  const sound = button('Aktifkan suara', () => audioUpdate(true), true)
  sound.className = 'secondary sound'
  sound.hidden = true
  const note = status()
  note.classList.add('audio-note')
  wrap.append(frame, empty, meta, sound, note)
  return wrap
}
function playableSlides() {
  return current.slideshow.items.filter(item => !item.failed && !localFailed.has(item.id))
}
function slidePosition() {
  const show = current.slideshow
  const items = playableSlides()
  if (!items.length) return -1
  const elapsed = show.playing ? Math.floor((Date.now() + clockOffset - show.since) / (show.duration * 1000)) : 0
  const raw = show.counter + Math.max(elapsed, 0)
  return show.repeat ? raw % items.length : Math.min(raw, items.length - 1)
}
function slideTick() {
  if (current?.activity !== 'memories' || !current.slideshow) return
  const wrap = app.querySelector('.album')
  if (!wrap) return
  const items = playableSlides()
  const index = slidePosition()
  wrap.querySelector('.album-empty').hidden = items.length > 0
  wrap.querySelector('.slide-frame').hidden = !items.length
  wrap.querySelector('.album-meta').hidden = !items.length
  if (index < 0) { shownSlide = undefined; return }
  const item = items[index]
  wrap.querySelector('.album-count').textContent = (index + 1) + ' / ' + items.length + (current.slideshow.playing ? '' : ' · jeda')
  if (shownSlide === item.id) return
  shownSlide = item.id
  const layers = [...wrap.querySelectorAll('.slide')]
  const incoming = layers.find(layer => !layer.classList.contains('on')) || layers[0]
  const outgoing = layers.find(layer => layer !== incoming)
  const blur = element('img', '', 'slide-blur')
  blur.alt = ''
  blur.src = item.src
  const photo = element('img', '', 'slide-photo')
  photo.alt = item.name
  photo.src = item.src
  photo.addEventListener('error', () => {
    // OM-04: skip photos that fail to load and tell the admin
    localFailed.add(item.id)
    shownSlide = undefined
    api('/api/media-failed', {id: item.id}).catch(() => {})
    slideTick()
  })
  const fit = element('span', '', 'slide-fit')
  fit.append(blur, photo)
  incoming.replaceChildren(fit)
  incoming.classList.add('on')
  outgoing.classList.remove('on')
  wrap.querySelector('.album-caption').textContent = item.name
}

// Background music (OM-05): browsers may block autoplay until the operator taps once.
function audioUpdate(userGesture = false) {
  const note = app.querySelector('.audio-note')
  const sound = app.querySelector('.sound')
  const want = current?.music?.enabled
  if (!want) {
    audio.pause()
    if (sound) sound.hidden = true
    if (note) note.textContent = ''
    return
  }
  if (audio.getAttribute('src') !== current.music.src) audio.src = current.music.src
  if (!audio.paused && !userGesture) return
  audio.play().then(() => {
    if (sound) sound.hidden = true
    if (note) note.textContent = ''
  }).catch(error => {
    if (error?.name === 'NotAllowedError') {
      if (sound) sound.hidden = false
      if (note) note.textContent = 'Ketuk “Aktifkan suara” agar musik latar bisa diputar.'
    } else if (note) note.textContent = 'Musik gagal diputar. Slideshow tetap berjalan.'
  })
}
audio.addEventListener('error', () => {
  const note = app.querySelector('.audio-note')
  if (note) note.textContent = 'Musik gagal dimuat. Slideshow tetap berjalan.'
})

// Christmas Sharing on TV: one host-selected story, paged when long.
let storyBrowse = {host: '', index: null}
function storyView() {
  const row = element('div', '', 'story-row')
  const arrow = (label, symbol, step) => {
    const el = button(symbol, () => storyStep(step), true)
    el.classList.add('story-arrow')
    el.setAttribute('aria-label', label)
    return el
  }
  const panel = element('article', '', 'panel screen-message story')
  panel.setAttribute('aria-live', 'polite')
  row.append(arrow('Cerita sebelumnya', '‹', -1), panel, arrow('Cerita berikutnya', '›', 1))
  return row
}
// One slide per page of each approved story, in order. The host's pick is the slide the TV follows until someone browses.
function storySlides() {
  return (current.stories || []).flatMap(story => {
    const pages = paginate(story.message)
    return pages.map((text, page) => ({story, text, page, pages: pages.length}))
  })
}
function storyStep(step) {
  const slides = storySlides()
  if (!slides.length) return
  const at = storyBrowse.index ?? Math.max(0, slides.findIndex(slide => slide.story.id === current.story?.id && slide.page === current.story?.page))
  storyBrowse.index = (at + step + slides.length) % slides.length
  storyUpdate()
}
addEventListener('keydown', event => {
  if (role === 'display' && current?.activity === 'sharing' && !event.altKey && !event.ctrlKey && !event.metaKey) {
    if (event.key === 'ArrowLeft') storyStep(-1)
    else if (event.key === 'ArrowRight') storyStep(1)
  }
})
function storyUpdate() {
  const panel = app.querySelector('.story')
  if (!panel) return
  const slides = storySlides()
  const hostStamp = current.story ? [current.story.id, current.story.page].join() : ''
  if (storyBrowse.host !== hostStamp) storyBrowse = {host: hostStamp, index: null} // host moved on: follow the host again
  if (storyBrowse.index !== null && storyBrowse.index >= slides.length) storyBrowse.index = null
  for (const arrow of app.querySelectorAll('.story-arrow')) arrow.disabled = slides.length < 2
  const hostIndex = current.story ? slides.findIndex(slide => slide.story.id === current.story.id && slide.page === current.story.page) : -1
  const index = storyBrowse.index ?? hostIndex
  const slide = slides[index]
  const stamp = slide ? [slide.story.id, slide.page, index, index === hostIndex].join() : 'empty'
  if (panel.dataset.stamp === stamp) return
  panel.dataset.stamp = stamp
  if (!slide) {
    panel.dataset.label = 'Cerita pilihan host'
    panel.replaceChildren(element('p', 'Cerita pilihan host akan muncul di sini.'))
    return
  }
  panel.dataset.label = index === hostIndex ? 'Cerita pilihan host' : 'Cerita peserta'
  const who = element('strong', anonim(slide.story.name), 'status')
  panel.replaceChildren(element('p', slide.text), who)
  const storyNo = slides.slice(0, index + 1).filter(item => item.page === 0).length
  const total = slides.filter(item => item.page === 0).length
  panel.append(element('small', 'Cerita ' + storyNo + ' dari ' + total + (slide.pages > 1 ? ' · Halaman ' + (slide.page + 1) + ' dari ' + slide.pages : ''), 'muted'))
}

// Gratitude Tree
const ornamentSlots = [[1, 20], [2, 28], [3, 36], [4, 44], [5, 52], [5, 60], [4, 68]].flatMap(([count, y]) => {
  const half = (y - 10) / 64 * 30
  return Array.from({length: count}, (_, i) => [50 + (count === 1 ? 0 : (i / (count - 1) * 2 - 1) * half), y])
}).map((slot, i, all) => all[(i * 7) % all.length]) // stride 7 is coprime with 24: early ornaments spread over the tree
function treeView() {
  const wrap = element('div', '', 'tree-layout')
  const art = element('div', '', 'tree-art')
  art.setAttribute('role', 'img')
  const side = element('div', '', 'tree-side')
  const card = element('article', '', 'panel screen-message tree-card')
  card.setAttribute('aria-live', 'polite')
  side.append(card, element('p', '', 'tree-count'), element('ul', '', 'sr-only tree-list'))
  wrap.append(art, side)
  return wrap
}
function treeUpdate() {
  const art = app.querySelector('.tree-art')
  if (!art || !current.tree) return
  const {total, page, pages, card} = current.tree
  const items = current.messages
  const ids = items.map(item => item.id).join()
  if (art.dataset.ids !== ids || art.dataset.page !== String(page)) {
    art.dataset.ids = ids
    art.dataset.page = String(page)
    art.replaceChildren(...items.map((item, i) => {
      const ornament = element('span', '♥', 'ornament')
      ornament.dataset.id = item.id
      ornament.setAttribute('aria-hidden', 'true')
      ornament.style.setProperty('--x', ornamentSlots[i][0] + '%')
      ornament.style.setProperty('--y', ornamentSlots[i][1] + '%')
      ornament.style.setProperty('--d', (i % 5) * .4 + 's')
      if (seenOrnaments.size && !seenOrnaments.has(item.id)) ornament.classList.add('pop')
      return ornament
    }))
    app.querySelector('.tree-list').replaceChildren(...items.map(item => element('li', anonim(item.name) + ': ' + item.message)))
  }
  for (const item of items) seenOrnaments.add(item.id)
  art.setAttribute('aria-label', 'Pohon syukur halaman ' + (page + 1) + ' dari ' + pages + ', ' + items.length + ' ornamen')
  for (const ornament of art.children) ornament.classList.toggle('active', ornament.dataset.id === card?.id)
  app.querySelector('.tree-count').textContent = total + ' ucapan tayang' + (pages > 1 ? ' · Pohon ' + (page + 1) + ' dari ' + pages : '')
  const panel = app.querySelector('.tree-card')
  const stamp = card ? card.id : 'empty'
  if (panel.dataset.stamp === stamp) return
  panel.dataset.stamp = stamp
  if (card) panel.replaceChildren(element('p', card.message), element('strong', anonim(card.name), 'status'))
  else panel.replaceChildren(element('p', 'Ucapan syukur yang disetujui host akan menggantung di pohon.'))
}

// ---------- participant ----------
// Phone: arrows above the box move between questions seen in this session; earlier answers stay visible.
function questionNav(history, index) {
  const nav = element('nav', '', 'q-nav')
  nav.setAttribute('aria-label', 'Pilih pertanyaan')
  const go = (label, symbol, target) => {
    const el = button(symbol, () => participant(target), true)
    el.setAttribute('aria-label', label)
    el.disabled = target < 0 || target >= history.length
    return el
  }
  const where = element('span', 'Pertanyaan ' + (index + 1) + ' dari ' + history.length, 'q-pos')
  where.setAttribute('aria-live', 'polite')
  nav.append(go('Pertanyaan sebelumnya', '‹', index - 1), where, go('Pertanyaan berikutnya', '›', index + 1))
  return nav
}
function earlierQuestion(info, prompt, history, index) {
  const key = 'draft:' + JSON.stringify(['sharing', prompt])
  const sent = store.read('sent:' + key, [])
  const draft = store.read(key, {name: '', message: ''})
  const box = stack(element('h2', prompt), element('p', 'Host sudah berganti ke pertanyaan lain. Jawaban untuk pertanyaan ini tidak bisa dikirim lagi.', 'muted'))
  if (!sent.length && !draft.message) box.append(element('p', 'Kamu belum menjawab pertanyaan ini.', 'muted'))
  for (const item of sent) {
    const entry = element('div', '', 'my-answer')
    entry.append(element('small', 'Terkirim · ' + anonim(item.name), 'muted'), element('p', item.message))
    box.append(entry)
  }
  if (draft.message) {
    const entry = element('div', '', 'my-answer draft')
    entry.append(element('small', 'Draf, belum terkirim · ' + anonim(draft.name), 'muted'), element('p', draft.message))
    box.append(entry)
  }
  app.replaceChildren(hero(info.title), questionNav(history, index), box)
}
let composeAgain = ''
// Phone: after a successful send (question still active) show the confirmation with what was sent.
function sentView(info, snapshot, sent, history, viewIndex) {
  participantUi = {applyOpen: () => participant(viewIndex)}
  const box = stack()
  box.classList.add('sent-box')
  const mark = element('div', '✓', 'sent-mark')
  mark.setAttribute('aria-hidden', 'true')
  const title = element('h2', info.noun + ' diterima host')
  title.setAttribute('role', 'status')
  box.append(mark, title, element('p', snapshot.prompt, 'muted sent-q'))
  for (const item of sent) {
    const entry = element('div', '', 'my-answer')
    entry.append(element('small', 'Jawabanmu · ' + anonim(item.name), 'muted'), element('p', item.message))
    box.append(entry)
  }
  box.append(element('p', info.noun + ' bisa tayang di TV setelah dipilih host.' + (snapshot.open ? '' : ' Pengiriman sedang ditutup oleh host.'), 'muted'))
  const again = button(snapshot.open ? 'Tulis ' + info.noun.toLowerCase() + ' lagi' : 'Lihat formulir', () => { composeAgain = snapshot.prompt; participant(viewIndex) })
  box.append(again)
  const parts = [hero(info.title), box]
  if (history.length) parts.splice(1, 0, questionNav(history, viewIndex))
  app.replaceChildren(...parts)
}
function participant(viewIndex) {
  participantUi = undefined
  artScene(current.activity)
  scene('hearth')
  const info = activities[current.activity]
  if (!info || current.activity === 'memories') {
    const message = current.activity === 'memories'
      ? stack(element('h2', 'Lihat ke layar TV'), element('p', 'Slideshow sedang berjalan di layar TV. Tidak ada yang perlu dikirim sekarang. Halaman ini akan berganti otomatis saat sesi berikutnya dibuka.'))
      : stack(element('h2', 'Menunggu sesi dimulai'), element('p', 'Halaman ini akan mengikuti sesi yang dibuka host. Tidak perlu memuat ulang.'))
    app.replaceChildren(hero(info ? info.title : 'Selamat datang!', info ? 'Kenangan kita bersama.' : ''), message)
    return
  }
  const snapshot = current
  let history = []
  if (snapshot.activity === 'sharing') {
    history = store.read('prompts:sharing', [])
    if (!history.includes(snapshot.prompt)) history = [...history, snapshot.prompt].slice(-20)
    store.write('prompts:sharing', history)
    const latest = history.indexOf(snapshot.prompt)
    if (viewIndex !== undefined && viewIndex !== latest && history[viewIndex] !== undefined) return earlierQuestion(info, history[viewIndex], history, viewIndex)
    viewIndex = latest
  }
  const draftKey = 'draft:' + JSON.stringify([snapshot.activity, snapshot.prompt])
  const draft = store.read(draftKey, {name: '', message: ''})
  const sentBefore = store.read('sent:' + draftKey, [])
  if (composeAgain !== snapshot.prompt) composeAgain = ''
  if (sentBefore.length && !draft.message && !composeAgain) return sentView(info, snapshot, sentBefore, history, viewIndex)
  const form = element('form')
  form.noValidate = true
  const name = element('input')
  name.maxLength = 40
  name.autocomplete = 'nickname'
  name.value = draft.name
  const message = element('textarea')
  message.maxLength = info.limit
  message.value = draft.message
  message.required = true
  const counter = element('small', '', 'counter')
  const hint = element('p', 'Nama boleh dikosongkan, maka tampil sebagai “Anonim”. ' + info.noun + ' dapat ditayangkan di TV setelah dipilih host.', 'muted')
  const closedNote = status()
  closedNote.classList.add('closed-note')
  const send = element('button', 'Kirim')
  send.type = 'submit'
  const feedback = status()
  form.append(labelled('Nama (opsional)', name), labelled(info.noun + 'mu', message), counter, hint, closedNote, send, feedback)
  const updateCounter = () => {
    const left = info.limit - message.value.length
    counter.textContent = message.value.length + ' / ' + info.limit + ' karakter'
    counter.classList.toggle('warn', left < 20)
  }
  const applyOpen = open => {
    send.disabled = sending || !open
    closedNote.textContent = open ? '' : 'Pengiriman sedang ditutup oleh host. Drafmu tetap tersimpan di HP ini dan bisa dikirim jika dibuka lagi.'
  }
  participantUi = {applyOpen}
  updateCounter()
  applyOpen(snapshot.open)
  form.addEventListener('input', () => {
    store.write(draftKey, {name: name.value, message: message.value})
    updateCounter()
  })
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (!message.value.trim()) { feedback.textContent = info.noun + ' tidak boleh kosong.'; message.focus(); return }
    const payload = {activity: snapshot.activity, prompt: snapshot.prompt, name: name.value, message: message.value}
    const serialized = JSON.stringify(payload)
    const ids = store.read('pending', {})
    ids[serialized] ??= uuid() // same attempt keeps the same id, so a retry never duplicates the submission
    store.write('pending', ids)
    send.disabled = true
    sending = true
    feedback.textContent = 'Mengirim…'
    try {
      await api('/api/response', {...payload, id: ids[serialized]})
      const saved = store.read(draftKey, {})
      if (saved.name === payload.name && saved.message === payload.message) {
        sessionStorage.removeItem(draftKey)
        message.value = ''
        updateCounter()
      }
      const sentKey = 'sent:' + draftKey
      store.write(sentKey, [...store.read(sentKey, []), {name: payload.name, message: payload.message}])
      const done = store.read('pending', {})
      delete done[serialized]
      store.write('pending', done)
      feedback.textContent = info.noun + ' diterima host'
      send.textContent = 'Kirim'
      if (!message.value) { composeAgain = ''; participant(viewIndex); return }
    } catch (error) {
      feedback.textContent = 'Belum terkirim: ' + error.message + ' Isianmu masih ada, ketuk “Coba lagi”.'
      send.textContent = 'Coba lagi'
    } finally {
      sending = false
      applyOpen(current.open)
    }
  })
  const parts = [hero(info.title), stack(element('h2', snapshot.prompt), form)]
  if (snapshot.activity === 'sharing') parts.splice(1, 0, questionNav(history, viewIndex))
  app.replaceChildren(...parts)
}

// ---------- admin ----------
function admin() {
  scene('hearth')
  if (!adminState) {
    const notice = consumeAuthRedirect()
    const feedback = status()
    feedback.textContent = notice
    const enter = async () => {
      try {
        adminState = await api('/api/admin/state')
        admin()
      } catch (error) {
        if (error.status === 403) { feedback.textContent = error.message; signOut() }
        else feedback.textContent = error.message
      }
    }
    if (hasSession()) {
      feedback.textContent = 'Memeriksa akun ' + signedInEmail() + '…'
      app.replaceChildren(hero('Christmas Control Room'), stack(feedback))
      enter().then(() => { if (!adminState) loginForm(feedback) })
      return
    }
    return loginForm(feedback)
  }
  const sessionPanel = element('section', '', 'panel wide')
  const livePanel = element('section', '', 'panel wide live')
  const albumPanel = element('section', '', 'panel wide album-admin')
  const photoPanel = uploadPanel()
  const queuePanel = element('section', '', 'panel wide queue')
  app.replaceChildren(hero('Christmas Control Room', 'Atur sesi, album, musik, dan kiriman peserta.'), sessionPanel, livePanel, albumPanel, photoPanel, musicPanel(), queuePanel)
  buildSession(sessionPanel)
  renderLive()
}

function loginForm(feedback) {
  const form = element('form')
  const email = element('input')
  email.type = 'email'
  email.required = true
  email.autocomplete = 'email'
  form.append(labelled('Email admin', email), element('button', 'Kirim tautan masuk'), feedback)
  form.addEventListener('submit', async event => {
    event.preventDefault()
    feedback.textContent = 'Mengirim…'
    try {
      await sendMagicLink(email.value)
      feedback.textContent = 'Tautan masuk dikirim ke ' + email.value.trim() + '. Buka email di perangkat ini lalu ketuk tautannya.'
    } catch (error) { feedback.textContent = error.message }
  })
  app.replaceChildren(hero('Christmas Control Room'), stack(form, element('p', 'Masuk dengan email admin yang sudah terdaftar. Tidak perlu kata sandi.', 'muted')))
}

async function act(route, body, feedback) {
  try {
    adminState = await api(route, body)
    renderLive()
    if (feedback) feedback.textContent = ''
  } catch (error) { if (feedback) feedback.textContent = error.message }
}

function buildSession(panel) {
  const form = element('form')
  const select = element('select')
  for (const [id, title] of [['home', 'Halaman utama'], ...Object.entries(activities).map(([id, a]) => [id, a.title])]) {
    const option = element('option', title)
    option.value = id
    select.append(option)
  }
  select.value = adminState.activity
  const prompt = element('input')
  prompt.maxLength = 200
  const promptLabel = labelled('Pertanyaan peserta', prompt)
  const reset = () => {
    const needsPrompt = select.value === 'sharing' || select.value === 'gratitude'
    promptLabel.hidden = !needsPrompt
    prompt.required = needsPrompt
    prompt.value = adminState.prompts[select.value] || activities[select.value]?.fallback || ''
  }
  reset()
  select.addEventListener('change', reset)
  const feedback = status()
  form.append(labelled('Fitur aktif', select), promptLabel, element('button', 'Terapkan ke HP dan TV'), feedback)
  form.addEventListener('submit', async event => {
    event.preventDefault()
    try {
      adminState = await api('/api/admin/activity', {activity: select.value, prompt: prompt.value})
      feedback.textContent = 'Fitur aktif sudah diperbarui di HP dan TV.'
      renderLive()
    } catch (error) { feedback.textContent = error.message }
  })
  const toggle = element('div', '', 'session-toggle')
  toggle.dataset.slot = 'session'
  panel.replaceChildren(element('h2', '1. Sesi'), form, toggle)
}

function renderLive() {
  if (!adminState || role !== 'admin') return
  const toggle = app.querySelector('[data-slot=session]')
  if (!toggle) return
  const feedback = status()
  toggle.replaceChildren(
    element('p', adminState.open ? 'Pengiriman peserta: dibuka' : 'Pengiriman peserta: ditutup', 'status'),
    button(adminState.open ? 'Tutup pengiriman' : 'Buka pengiriman', () => act('/api/admin/session', {open: !adminState.open}, feedback), true), feedback)
  renderTransport(app.querySelector('.live'))
  renderAlbum(app.querySelector('.album-admin'))
  renderQueue(app.querySelector('.queue'))
}

function renderTransport(panel) {
  const show = adminState.slideshow
  const feedback = status()
  const playable = adminState.album.filter(item => !item.failed).length
  const active = adminState.activity === 'memories'
  const startLabel = show.playing && active ? 'Jeda' : (active ? 'Lanjutkan' : 'Mulai slideshow')
  const start = button(startLabel, async () => {
    if (!active) {
      await act('/api/admin/activity', {activity: 'memories'}, feedback)
      return
    }
    await act('/api/admin/slideshow', {action: show.playing ? 'pause' : 'play'}, feedback)
  })
  start.disabled = playable === 0
  const prev = button('Mundur', () => act('/api/admin/slideshow', {action: 'prev'}, feedback), true)
  const next = button('Maju', () => act('/api/admin/slideshow', {action: 'next'}, feedback), true)
  prev.disabled = next.disabled = playable === 0 || !active
  const duration = element('input')
  duration.type = 'number'
  duration.min = 2
  duration.max = 60
  duration.inputMode = 'numeric'
  duration.value = show.duration
  duration.addEventListener('change', () => act('/api/admin/slideshow', {duration: Number(duration.value)}, feedback).then(() => { duration.value = adminState.slideshow.duration }))
  const repeat = element('input')
  repeat.type = 'checkbox'
  repeat.checked = show.repeat
  repeat.addEventListener('change', () => act('/api/admin/slideshow', {repeat: repeat.checked}, feedback))
  const repeatLabel = element('label', '', 'check')
  repeatLabel.append(repeat, 'Ulangi dari awal setelah foto terakhir (nonaktif: berhenti di foto terakhir)')
  const actions = element('div', '', 'actions left')
  actions.append(prev, start, next)
  const info = element('p', playable === 0
    ? 'Album kosong. Tambahkan foto agar slideshow bisa dimulai.'
    : (active ? (show.playing ? 'Sedang berjalan' : 'Dijeda') + ' · foto ' + (adminState.index + 1) + ' dari ' + playable : 'Slideshow tampil di TV setelah dimulai.'), 'status')
  panel.replaceChildren(element('h2', '2. Kontrol slideshow'), info, actions, labelled('Durasi tiap foto (detik, 2–60)', duration), repeatLabel, feedback)
}

function renderAlbum(panel) {
  const feedback = status()
  const list = element('ol', '', 'album-list')
  for (const [i, item] of adminState.album.entries()) {
    const row = element('li', '', 'album-row')
    const thumb = element('img')
    thumb.src = item.src
    thumb.alt = ''
    thumb.width = 64
    thumb.height = 48
    const label = element('span', item.name + (item.failed ? ' · gagal dimuat' : item.status === 'uploading' ? ' · mengunggah' : ''))
    label.classList.toggle('failed', item.failed)
    const up = button('Naik', () => act('/api/admin/album', {action: 'move', id: item.id, dir: -1}, feedback), true)
    const down = button('Turun', () => act('/api/admin/album', {action: 'move', id: item.id, dir: 1}, feedback), true)
    up.disabled = i === 0
    down.disabled = i === adminState.album.length - 1
    up.setAttribute('aria-label', 'Naikkan ' + item.name)
    down.setAttribute('aria-label', 'Turunkan ' + item.name)
    const remove = button('Hapus', () => { if (confirm('Hapus “' + item.name + '” dari album?')) act('/api/admin/album', {action: 'remove', id: item.id}, feedback) }, true)
    remove.setAttribute('aria-label', 'Hapus ' + item.name)
    row.append(thumb, label, up, down, remove)
    if (item.failed) {
      const retry = button('Coba lagi', () => act('/api/admin/album', {action: 'retry', id: item.id}, feedback), true)
      retry.setAttribute('aria-label', 'Coba muat lagi ' + item.name)
      row.append(retry)
    }
    list.append(row)
  }
  const empty = element('p', 'Album kosong. Tombol mulai slideshow nonaktif sampai ada foto.', 'status')
  panel.replaceChildren(element('h2', '3. Album'), element('p', 'Urutan di sini adalah urutan di TV.', 'muted'),
    adminState.album.length ? list : empty, feedback)
}

// OM-01: upload to the private event-photos bucket (HEIC converted in the browser where the browser can decode it).
function uploadPanel() {
  const panel = element('section', '', 'panel wide')
  const input = element('input')
  input.type = 'file'
  input.multiple = true
  input.accept = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
  const list = element('ul', '', 'album-list')
  const note = status()
  const files = []
  const run = async entry => {
    entry.state = 'mengunggah'
    entry.reason = ''
    render()
    try { await uploadPhoto(entry.file); entry.state = 'berhasil' } catch (error) { entry.state = 'gagal'; entry.reason = error.message }
    render()
    if (entry.state === 'berhasil') {
      try { adminState = await api('/api/admin/state'); renderLive() } catch { /* the poll catches up */ }
    }
  }
  function render() {
    list.replaceChildren(...files.map(entry => {
      const row = element('li', '', 'album-row')
      row.append(element('span', entry.file.name + ' — ' + entry.state + (entry.reason ? ': ' + entry.reason : '')))
      if (entry.state === 'gagal') row.append(button('Coba lagi', () => run(entry), true))
      row.append(button('Tutup', () => { files.splice(files.indexOf(entry), 1); render() }, true))
      return row
    }))
    note.textContent = files.length ? files.filter(e => e.state === 'berhasil').length + ' dari ' + files.length + ' foto terunggah.' : ''
  }
  input.addEventListener('change', async () => {
    const batch = [...input.files].map(file => ({file, state: 'menunggu'}))
    input.value = ''
    files.push(...batch)
    for (const entry of batch) await run(entry) // one at a time keeps phones and slow networks steady
  })
  panel.append(element('h2', '4. Unggah foto'), element('p', 'JPEG, PNG, WebP, atau HEIC (HEIC hanya bisa dikonversi di browser yang bisa membukanya, misalnya Safari); maksimal 15 MB per foto. Foto yang gagal bisa dicoba lagi tanpa memilih ulang.', 'muted'),
    labelled('Pilih beberapa foto', input), list, note)
  return panel
}

function musicPanel() {
  const panel = element('section', '', 'panel wide')
  const feedback = status()
  const input = element('input')
  input.type = 'file'
  input.accept = 'audio/mpeg,audio/mp4,audio/ogg,audio/wav'
  const name = element('p', 'Lagu: ' + adminState.music.name, 'status')
  input.addEventListener('change', async () => {
    const file = input.files[0]
    input.value = ''
    if (!file) return
    feedback.textContent = 'Mengunggah…'
    try {
      await uploadMusic(file)
      adminState = await api('/api/admin/state')
      name.textContent = 'Lagu: ' + adminState.music.name
      feedback.textContent = 'Lagu tersimpan.'
    } catch (error) { feedback.textContent = error.message }
  })
  const actions = element('div', '', 'actions left')
  const play = button('Putar di TV', () => act('/api/admin/music', {playing: true}, feedback))
  play.disabled = !adminState.music.has
  actions.append(play, button('Jeda musik', () => act('/api/admin/music', {playing: false}, feedback), true))
  panel.append(element('h2', '5. Musik latar (opsional)'), element('p', 'Musik hanya berbunyi saat Our Memories aktif. Jika browser TV memblokir suara, TV menampilkan tombol “Aktifkan suara”. Slideshow tetap berjalan jika audio gagal.', 'muted'), name, labelled('Ganti lagu (MP3, M4A, OGG, WAV; maks. 20 MB)', input), actions, feedback)
  return panel
}

function renderQueue(panel) {
  const activity = adminState.activity
  const info = activities[activity]
  const feedback = status()
  if (activity !== 'sharing' && activity !== 'gratitude') {
    panel.replaceChildren(element('h2', '6. Antrean kiriman'), element('p', 'Pilih Christmas Sharing atau Gratitude Tree untuk menerima dan memoderasi kiriman.', 'muted'))
    return
  }
  const items = adminState.responses.filter(item => item.activity === activity).toReversed()
  const spot = adminState.spotlight
  const approved = items.filter(item => item.status === 'approved' && item.consent && item.prompt === adminState.prompts[activity])
  const head = [element('h2', '6. Antrean ' + info.title)]
  if (activity === 'sharing') {
    const story = items.find(item => item.id === spot.story)
    if (story) {
      const pages = paginate(story.message).length
      const nav = element('div', '', 'actions left')
      const prev = button('Halaman sebelumnya', () => act('/api/admin/spotlight', {page: spot.page - 1}, feedback), true)
      const next = button('Halaman berikutnya', () => act('/api/admin/spotlight', {page: spot.page + 1}, feedback), true)
      prev.disabled = spot.page <= 0
      next.disabled = spot.page >= pages - 1
      nav.append(prev, next, button('Kembali ke pertanyaan', () => act('/api/admin/spotlight', {story: null}, feedback), true))
      head.push(element('p', 'Di TV: cerita dari ' + anonim(story.name) + ' · halaman ' + (Math.min(spot.page, pages - 1) + 1) + ' dari ' + pages, 'status'), nav)
    } else head.push(element('p', 'TV menampilkan pertanyaan. Pilih satu cerita untuk ditampilkan.', 'muted'))
  } else {
    const pages = Math.max(1, Math.ceil(approved.length / 24))
    const page = Math.min(spot.treePage ?? pages - 1, pages - 1)
    const nav = element('div', '', 'actions left')
    const prev = button('Pohon sebelumnya', () => act('/api/admin/spotlight', {treePage: page - 1}, feedback), true)
    const next = button('Pohon berikutnya', () => act('/api/admin/spotlight', {treePage: page + 1}, feedback), true)
    prev.disabled = page <= 0
    next.disabled = page >= pages - 1
    nav.append(prev, next, button('Ikuti pohon terbaru', () => act('/api/admin/spotlight', {treePage: null}, feedback), true))
    head.push(element('p', approved.length + ' ucapan tayang · Pohon ' + (page + 1) + ' dari ' + pages + ' (24 ornamen per pohon)', 'status'), nav)
  }
  const list = element('div', '', 'entries')
  if (!items.length) list.append(element('p', 'Belum ada kiriman.'))
  const labels = {pending: 'Menunggu', approved: 'Tayang', skipped: 'Dilewati', hidden: 'Disembunyikan'}
  for (const item of items) {
    const entry = element('article', '', 'entry')
    entry.append(element('strong', anonim(item.name) + ' · ' + labels[item.status || 'pending']), element('p', item.message))
    const actions = element('div', '', 'actions left')
    const onTv = activity === 'sharing' ? spot.story === item.id : item.status === 'approved'
    const label = activity === 'sharing' ? (onTv ? 'Sedang tayang' : 'Tampilkan di TV') : (item.status === 'approved' ? 'Tampilkan ulang kartu' : 'Setujui & gantung')
    const show = button(label, () => act(activity === 'sharing' ? '/api/admin/spotlight' : item.status === 'approved' ? '/api/admin/spotlight' : '/api/admin/moderation',
      activity === 'sharing' ? {story: item.id} : item.status === 'approved' ? {card: item.id} : {id: item.id, status: 'approved'}, feedback))
    show.disabled = activity === 'sharing' && onTv
    actions.append(show)
    if (item.status !== 'skipped' && item.status !== 'hidden') actions.append(button('Lewati', () => act('/api/admin/moderation', {id: item.id, status: 'skipped'}, feedback), true))
    if (item.status !== 'hidden') actions.append(button('Sembunyikan', () => act('/api/admin/moderation', {id: item.id, status: 'hidden'}, feedback), true))
    for (const b of actions.children) b.setAttribute('aria-label', b.textContent + ' — ' + anonim(item.name) + ': ' + item.message.slice(0, 40))
    entry.append(actions)
    list.append(entry)
  }
  panel.replaceChildren(...head, list, feedback)
}

// ---------- polling ----------
async function refresh() {
  try {
    if (role === 'admin') {
      if (adminState) {
        const next = await headRevision() === adminState.revision ? adminState : await api('/api/admin/state')
        if (next.revision !== adminState.revision) {
          adminState = next
          if (!app.contains(document.activeElement) || !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) renderLive()
          else adminState = next
        }
      }
    } else {
      const next = await api('/api/state')
      clockOffset = next.now - Date.now()
      const changed = !current || current.activity !== next.activity || current.prompt !== next.prompt
      const wasOpen = current?.open
      if (!sending || !changed) {
        current = next
        if (changed) role === 'display' ? display() : participant()
        else if (role === 'display') tvUpdate()
        else if (wasOpen !== next.open) participantUi?.applyOpen(next.open)
      }
    }
    if (role === 'display') connection.textContent = connected === false ? 'Terhubung kembali.' : 'Terhubung'
    else if (connected === false) connection.textContent = 'Terhubung kembali.'
    connected = true
  } catch (error) {
    if (role === 'admin' && error.status === 401) { adminState = undefined; signOut(); admin() }
    if (connected !== false) connection.textContent = role === 'display'
      ? 'Koneksi terputus. Layar menampilkan tampilan terakhir dan mencoba menyambung kembali…'
      : 'Koneksi terputus. Mencoba menyambung kembali…'
    connected = false
  } finally {
    app.setAttribute('aria-busy', 'false')
    setTimeout(refresh, 1000)
  }
}

if (role === 'admin') admin()
else if (!role) home()
else app.append(hero('Menghubungkan…'))
app.setAttribute('aria-busy', String(role === 'display' || role === 'join'))
if (role) refresh()
