const app = document.querySelector('#app')
const path = location.pathname
const activities = {
  memories: ['Our Memories','▧'],
  sharing: ['Christmas Sharing','✧','Apa momen Natal yang paling berkesan tahun ini?'],
  gratitude: ['Gratitude Tree','♢','Apa yang paling kamu syukuri tahun ini?'],
  quiz: ['How Well Do You Know Our DATE?','✦'],
  prayer: ['Hope & Prayer for 2027','♡','Apa harapan atau pokok doamu untuk 2027?']
}
let current, key = '', adminState, connected, sending = false
const drafts = new Map()
const pending = new Map()
const joinUrl = new URL('/join', location.origin).href
const role = path.slice(1)
if (role === 'display') document.body.classList.add('projection')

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
  if (welcome) header.append(element('small','Christmas at Our Home'))
  header.append(element('h1',title))
  if (welcome) header.append(element('span','DATE GRAHA RAYA 3','sub'))
  if (subtitle) header.append(element('p',subtitle))
  return header
}
function status() {
  const el = element('p', '', 'status')
  el.setAttribute('role','status')
  return el
}
const connection = status()
app.after(connection)
connection.classList.add('connection')

async function api(route, body) {
  const headers = key && route.startsWith('/api/admin/') ? {Authorization:'Bearer ' + key} : {}
  if (body) headers['Content-Type'] = 'application/json'
  const response = await fetch(route, {
    ...(body ? {method:'POST', body:JSON.stringify(body)} : {}), headers,
    signal: AbortSignal.timeout(4500)
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}

function home() {
  const cards = element('div','','cards')
  for (const [name,[label,icon,prompt]] of Object.entries(activities)) {
    const card = element(prompt ? 'a' : 'div','','card')
    if (prompt) card.href = '/join'
    const symbol = element('span',icon)
    symbol.setAttribute('aria-hidden','true')
    card.append(symbol,element('strong',label),element('small', prompt ? 'Ikuti sesi' : 'Dalam pengembangan'))
    cards.append(card)
  }
  const actions = element('div','','actions')
  actions.append(link('Gabung sebagai peserta','/join'),link('Buka layar TV','/display'))
  app.replaceChildren(hero('Merry Christmas!', 'Rayakan Natal bersama, satu cerita dan satu ucapan syukur pada satu waktu.', true),cards)
  actions.classList.add('home-actions')
  app.append(actions)
}

function display() {
  const activity = activities[current.activity]
  const heading = activity ? hero(activity[0]) : hero('Merry Christmas!', 'Sesi akan dimulai setelah host siap.', true)
  const join = element('div','','join-box')
  const image = element('img')
  image.src = '/api/qr?url=' + encodeURIComponent(joinUrl)
  image.alt = 'Pindai untuk membuka halaman peserta'
  image.width = 112
  image.height = 112
  const address = element('a', joinUrl,'join-address')
  address.href = joinUrl
  join.append(image, address)
  const controls = element('div','','actions')
  controls.append(button('Layar penuh', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { connection.textContent = 'Layar penuh tidak tersedia di browser ini.' }
  },true))
  app.replaceChildren(heading)
  if (activity) {
    app.append(element('p',current.prompt,'paper'))
    app.append(element('article','','panel screen-message'))
    spotlight()
  }
  app.append(join, controls)
}
function spotlight() {
  const panel = app.querySelector('.screen-message')
  if (!panel) return
  const messages = current.messages
  const item = messages.length ? messages[Math.floor(Date.now() / 8000) % messages.length] : null
  if (panel.dataset.id === (item?.id || 'empty')) return
  panel.dataset.id = item?.id || 'empty'
  if (item) panel.replaceChildren(element('p',item.message),element('strong',item.name || 'Anonim','status'))
  else panel.replaceChildren(element('p','Kiriman yang disetujui host akan muncul di sini.'))
}

function participant() {
  const activity = activities[current.activity]
  if (!activity) {
    app.replaceChildren(hero('Selamat datang!', 'Halaman ini akan mengikuti sesi yang dibuka oleh host.'))
    return
  }
  const snapshot = current
  const draftKey = JSON.stringify([snapshot.activity, snapshot.prompt])
  const draft = drafts.get(draftKey) || {name:'', message:'', consent:false}
  const form = element('form')
  const nameLabel = element('label','Nama (opsional)')
  const name = element('input')
  name.maxLength = 40
  name.value = draft.name
  nameLabel.append(name)
  const messageLabel = element('label','Pesanmu')
  const message = element('textarea')
  message.maxLength = 400
  message.required = true
  message.value = draft.message
  messageLabel.append(message)
  const checkLabel = element('label','','check')
  const consent = element('input')
  consent.type = 'checkbox'
  consent.checked = draft.consent
  checkLabel.append(consent, 'Saya setuju pesan ini ditampilkan setelah disetujui host.')
  form.append(nameLabel, messageLabel)
  if (snapshot.activity === 'prayer') form.append(element('p','Secara bawaan, hanya host yang bisa membaca kirimanmu.'),checkLabel)
  const feedback = status()
  const send = element('button','Kirim')
  form.append(send,feedback)
  form.addEventListener('input', () => drafts.set(draftKey,{name:name.value,message:message.value,consent:consent.checked}))
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const payload = {activity:snapshot.activity,prompt:snapshot.prompt,name:name.value,message:message.value,consent:consent.checked}
    const serialized = JSON.stringify(payload)
    if (!pending.has(serialized)) {
      const bytes = crypto.getRandomValues(new Uint8Array(16))
      bytes[6] = (bytes[6] & 15) | 64
      bytes[8] = (bytes[8] & 63) | 128
      const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
      pending.set(serialized, [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-'))
    }
    const id = pending.get(serialized)
    send.disabled = true
    sending = true
    feedback.textContent = 'Mengirim…'
    try {
      await api('/api/response',{...payload,id})
      if (JSON.stringify(drafts.get(draftKey)) === JSON.stringify({name:payload.name,message:payload.message,consent:payload.consent})) {
        drafts.delete(draftKey)
        message.value = ''
        consent.checked = false
      }
      pending.delete(serialized)
      feedback.textContent = 'Kirimanmu sudah diterima.'
    } catch (error) { feedback.textContent = 'Kiriman belum terkonfirmasi. ' + error.message }
    finally {
      send.disabled = false
      sending = false
    }
  })
  app.replaceChildren(hero(activity[0]),stack(element('h2',snapshot.prompt),form))
}

function admin() {
  const form = element('form')
  const feedback = status()
  if (!adminState) {
    const label = element('label','Kode admin')
    const secret = element('input')
    secret.type = 'password'
    secret.required = true
    secret.autocomplete = 'current-password'
    label.append(secret)
    form.append(label,element('button','Masuk'),feedback)
    form.addEventListener('submit',async event => {
      event.preventDefault()
      key = secret.value
      try {
        adminState = await api('/api/admin/state')
        admin()
      } catch (error) {
        key = ''
        feedback.textContent = error.message
      }
    })
    app.replaceChildren(hero('Christmas Control Room'),stack(form))
    return
  }

  const activityLabel = element('label','Sesi')
  const select = element('select')
  const opts = [['home','Halaman utama'], ...Object.entries(activities).filter(([,a]) => a[2]).map(([id,a]) => [id,a[0]])]
  for (const [id,title] of opts) {
    const option = element('option',title)
    option.value = id
    select.append(option)
  }
  select.value = adminState.activity
  activityLabel.append(select)
  const promptLabel = element('label','Pertanyaan peserta')
  const prompt = element('input')
  prompt.maxLength = 200
  promptLabel.append(prompt)
  const resetPrompt = () => {
    promptLabel.hidden = select.value === 'home'
    prompt.required = !promptLabel.hidden
    prompt.value = adminState.prompts[select.value] || ''
  }
  resetPrompt()
  select.addEventListener('change',resetPrompt)
  const start = element('button','Terapkan ke HP dan TV')
  form.append(activityLabel,promptLabel,start,feedback)
  form.addEventListener('submit', async event => {
    event.preventDefault()
    start.disabled = true
    try {
      adminState = await api('/api/admin/activity',{activity:select.value,prompt:prompt.value})
      feedback.textContent = 'Sesi aktif sudah diperbarui.'
      moderation()
    } catch (error) { feedback.textContent = error.message }
    finally { start.disabled = false }
  })
  const inbox = stack(element('h2','Moderasi kiriman'),element('div','','entries'))
  inbox.classList.add('wide')
  app.replaceChildren(hero('Christmas Control Room'),stack(form),inbox)
  moderation()
}

function moderation() {
  const list = app.querySelector('.entries')
  if (!list || list.dataset.revision === String(adminState.revision)) return
  list.dataset.revision = adminState.revision
  const items = adminState.responses.toReversed()
  list.replaceChildren()
  if (!items.length) list.append(element('p','Belum ada kiriman.'))
  for (const item of items) {
    const entry = element('article','','entry')
    entry.append(element('strong',(item.name || 'Anonim') + ' · ' + activities[item.activity][0]),element('p',item.prompt,'muted'),element('p',item.message))
    if (!item.consent) entry.append(element('small','Pribadi · hanya untuk host','status'))
    else {
      const feedback = status()
      const action = button(item.approved ? 'Sembunyikan dari TV' : 'Tampilkan di TV',async () => {
        action.disabled = true
        try {
          adminState = await api('/api/admin/moderation',{id:item.id,approved:!item.approved})
          moderation()
          list.querySelector('[data-item="' + item.id + '"]')?.focus()
        } catch (error) { feedback.textContent = error.message }
        finally { action.disabled = false }
      },item.approved)
      action.dataset.item = item.id
      entry.append(action,feedback)
    }
    list.append(entry)
  }
}

async function refresh() {
  try {
    if (role === 'admin') {
      if (!adminState) return
      const next = await api('/api/admin/state')
      if (next.revision >= adminState.revision) {
        adminState = next
        moderation()
      }
    } else {
      const next = await api('/api/state')
      const changed = !current || current.activity !== next.activity || current.prompt !== next.prompt
      if (!sending || !changed) {
        current = next
        if (changed) {
          if (role === 'display') display()
          else participant()
        } else if (role === 'display') spotlight()
      }
    }
    if (connected === false) connection.textContent = 'Terhubung kembali.'
    connected = true
  } catch {
    if (connected !== false) connection.textContent = 'Koneksi terputus. Mencoba menyambung kembali…'
    connected = false
  } finally {
    app.setAttribute('aria-busy','false')
    setTimeout(refresh,1000)
  }
}

if (role === 'admin') admin()
else if (!role) home()
else app.append(hero('Menghubungkan…'))
app.setAttribute('aria-busy',String(role === 'display' || role === 'join'))
if (role) refresh()
