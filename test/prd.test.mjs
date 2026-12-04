import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtemp, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {makeServer} from '../server.mjs'

test('PRD rules: limits, closed session, tree pages, slideshow control', async t => {
  const directory = await mkdtemp(join(tmpdir(),'date-prd-'))
  const {server} = await makeServer({directory,adminKey:'fixture'})
  t.after(async () => { server.close(); await rm(directory,{recursive:true,force:true}) })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const base = () => 'http://127.0.0.1:' + server.address().port
  const call = async (path, body, expected = 200) => {
    const admin = path.startsWith('/api/admin')
    const response = await fetch(base() + path, {headers:{...(admin ? {Authorization:'Bearer fixture'} : {}), ...(body ? {'Content-Type':'application/json'} : {})}, ...(body ? {method:'POST',body:JSON.stringify(body)} : {})})
    assert.equal(response.status, expected, path + ' ' + JSON.stringify(body))
    return response.json()
  }
  const submit = (activity, prompt, message, expected = 200, id = randomUUID()) => call('/api/response',{activity,prompt,id,message,name:''},expected)

  // CS-02: 600 chars for sharing, GT-01: 180 for gratitude
  await call('/api/admin/activity',{activity:'sharing',prompt:'Cerita?'})
  await submit('sharing','Cerita?','a'.repeat(600))
  await submit('sharing','Cerita?','a'.repeat(601),400)
  await submit('sharing','Cerita?','   ',400)
  // CS-01: closed session rejects new submissions, but a retry of a saved one is acknowledged
  const saved = randomUUID()
  await submit('sharing','Cerita?','tersimpan',200,saved)
  await call('/api/admin/session',{open:false})
  assert.equal((await call('/api/state')).open,false)
  await submit('sharing','Cerita?','baru',423)
  await submit('sharing','Cerita?','tersimpan',200,saved)
  await call('/api/admin/session',{open:true})
  // CS-03/04: only the spotlighted story reaches the TV; hiding returns to the prompt
  const story = (await call('/api/admin/state')).responses.find(item => item.id === saved)
  await call('/api/admin/spotlight',{story:saved})
  assert.equal((await call('/api/state')).story.message,'tersimpan')
  await call('/api/admin/spotlight',{page:2})
  assert.equal((await call('/api/state')).story.page,2)
  await call('/api/admin/moderation',{id:saved,status:'hidden'})
  assert.equal((await call('/api/state')).story,null)
  assert.ok(story)

  // GT-01..03
  await call('/api/admin/activity',{activity:'gratitude',prompt:'Syukur?'})
  await submit('gratitude','Syukur?','b'.repeat(181),400)
  const ids = []
  for (let i = 0; i < 30; i++) {
    const id = randomUUID(); ids.push(id)
    await submit('gratitude','Syukur?','syukur ' + i,200,id)
    await call('/api/admin/moderation',{id,status:'approved'})
    await call('/api/admin/moderation',{id,status:'approved'}) // repeat must not duplicate
  }
  let view = await call('/api/state')
  assert.equal(view.tree.total,30)
  assert.equal(view.tree.pages,2)
  assert.equal(view.tree.page,1)
  assert.equal(view.messages.length,6)
  await call('/api/admin/spotlight',{treePage:0})
  view = await call('/api/state')
  assert.equal(view.messages.length,24)
  assert.equal(view.tree.total,30)
  await call('/api/admin/moderation',{id:ids[0],status:'hidden'})
  assert.equal((await call('/api/state')).tree.total,29)
  await call('/api/admin/spotlight',{card:ids[3]})
  assert.equal((await call('/api/state')).tree.card.id,ids[3])
  await call('/api/admin/moderation',{id:ids[1],status:'skipped'})
  assert.equal((await call('/api/state')).tree.total,28)

  // OM-02/03: slideshow control, default 5 s, repeat/stop, empty album
  await call('/api/admin/activity',{activity:'memories'})
  let show = (await call('/api/state')).slideshow
  assert.equal(show.duration,5)
  assert.equal(show.playing,true)
  await call('/api/admin/slideshow',{action:'pause'})
  const before = (await call('/api/state')).slideshow.index
  await call('/api/admin/slideshow',{action:'next'})
  assert.equal((await call('/api/state')).slideshow.index,(before + 1) % 4)
  await call('/api/admin/slideshow',{action:'prev'})
  assert.equal((await call('/api/state')).slideshow.index,before)
  await call('/api/admin/slideshow',{duration:1},400)
  await call('/api/admin/slideshow',{duration:8,repeat:false})
  await call('/api/admin/slideshow',{action:'next'})
  await call('/api/admin/slideshow',{action:'next'})
  await call('/api/admin/slideshow',{action:'next'})
  await call('/api/admin/slideshow',{action:'next'})
  assert.equal((await call('/api/state')).slideshow.index,3) // stops on last photo
  // OM-04: failed photo is skipped and flagged for admin
  await call('/api/media-failed',{id:'m4'})
  assert.equal((await call('/api/admin/state')).album.find(item => item.id === 'm4').failed,true)
  assert.equal((await call('/api/state')).slideshow.index,2)
  await call('/api/admin/album',{action:'move',id:'m1',dir:1})
  assert.equal((await call('/api/admin/state')).album[1].id,'m1')
  for (const id of ['m1','m2','m3','m4']) await call('/api/admin/album',{action:'remove',id})
  await call('/api/admin/slideshow',{action:'play'},409)
  // OM-05
  await call('/api/admin/music',{playing:true})
  assert.equal((await call('/api/state')).music.enabled,true)
})
