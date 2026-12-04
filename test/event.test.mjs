import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {makeServer} from '../server.mjs'

test('HP, host and TV converge on persisted, moderated event state', async t => {
  const directory = await mkdtemp(join(tmpdir(),'date-event-'))
  t.after(() => rm(directory,{recursive:true,force:true}))
  let server
  async function start() {
    ;({server} = await makeServer({directory,adminKey:'fixture'}))
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
  }
  async function stop() {
    if (server?.listening) await new Promise((resolve,reject) => server.close(error => error ? reject(error) : resolve()))
  }
  t.after(stop)
  await start()
  async function request(path, {admin = false, body} = {}) {
    const headers = admin ? {Authorization:'Bearer fixture'} : {}
    if (body) headers['Content-Type'] = 'application/json'
    return fetch('http://127.0.0.1:' + server.address().port + path, {headers, ...(body ? {method:'POST', body:JSON.stringify(body)} : {})})
  }
  async function post(path, body, expected = 200) {
    const response = await request(path,{admin:path.startsWith('/api/admin'),body})
    assert.equal(response.status,expected)
    return response.json()
  }
  const state = async () => (await request('/api/state')).json()
  const inbox = async () => (await request('/api/admin/state',{admin:true})).json()
  for (const path of ['/', '/join', '/display', '/admin', '/app.js', '/style.css', '/cabin-left.webp', '/hearth.webp', '/tree.webp', '/memories-demo.webp']) {
    assert.equal((await request(path)).status,200)
  }
  const qr = await request('/api/qr?url=http%3A%2F%2F192.168.1.10%3A3000%2Fjoin')
  assert.match(await qr.text(),/<svg/)
  assert.equal((await request('/api/admin/state')).status,401)
  assert.equal((await request('/api/admin/activity',{body:{activity:'home'}})).status,401)
  assert.equal((await state()).activity,'home')
  const prompt = 'Cerita Natal favoritmu?'
  await post('/api/admin/activity',{activity:'sharing',prompt})
  assert.equal((await state()).prompt,prompt)
  const story = {activity:'sharing',prompt,id:randomUUID(),message:'<b>Uji cerita</b>'}
  await Promise.all([post('/api/response',story),post('/api/response',story)])
  assert.equal((await inbox()).responses.length,1)
  assert.deepEqual((await state()).messages,[])
  await post('/api/admin/moderation',{id:story.id,approved:true})
  assert.deepEqual((await state()).messages,[])
  await post('/api/admin/spotlight',{story:story.id})
  assert.equal((await state()).messages[0].message,story.message)
  assert.equal((await state()).story.page,0)
  await post('/api/admin/moderation',{id:story.id,approved:false})
  assert.deepEqual((await state()).messages,[])
  await post('/api/admin/activity',{activity:'gratitude',prompt:'Ucapan syukur?'})
  await post('/api/response',{...story,id:randomUUID()},409)
  const gratitude = {activity:'gratitude',prompt:'Ucapan syukur?',id:randomUUID(),message:'Bisa berkumpul'}
  await post('/api/response',gratitude)
  await post('/api/admin/moderation',{id:gratitude.id,approved:true})
  assert.equal((await state()).messages.length,1)
  const prayer = {activity:'prayer',prompt:'Pokok doa?',id:randomUUID(),message:'Doa pribadi'}
  await post('/api/admin/activity',{activity:'prayer',prompt:prayer.prompt})
  await post('/api/response',prayer)
  await post('/api/admin/moderation',{id:prayer.id,approved:true},409)
  const sharedPrayer = {...prayer,id:randomUUID(),message:'Doa untuk komunitas',consent:true}
  await post('/api/response',sharedPrayer)
  await post('/api/admin/moderation',{id:sharedPrayer.id,approved:true})
  assert.deepEqual((await state()).messages.map(message => message.id),[sharedPrayer.id])
  await stop()
  await start()
  assert.equal((await inbox()).responses.length,4)
  assert.deepEqual((await state()).messages.map(message => message.id),[sharedPrayer.id])
  await post('/api/admin/activity',{activity:'memories'})
  const memories = await state()
  assert.equal(memories.activity,'memories')
  assert.equal(memories.prompt,'')
  await post('/api/admin/activity',{activity:'quiz',prompt:'x'},400)
})
