import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {start,play,understand} from '../game.mjs'

function run(scene,...inputs) {
  return inputs.reduce((s,input)=>play(s,understand(input)),start(scene,'challenge'))
}
test('auto checks destination and fare',()=>{
  assert.equal(run('auto','Central station poganum').patience,80)
  assert.equal(run('auto','Central poganum','220 sari').step,1)
  assert.equal(run('auto','Central poganum','180 sari','Seri polaam').status,'won')
  assert.equal(run('auto','180','seri').step,0)
  assert.equal(run('auto','சென்ட்ரல் போகணும்','கொஞ்சம் குறைங்க','சரி').status,'won')
})
test('two language switches end challenge, clarification costs zero',()=>{
  assert.equal(run('auto','Take me to Central').patience,30)
  assert.equal(run('auto','Take me to Central','Can you reduce it').status,'switched')
  assert.equal(run('auto','repeat','again').patience,70)
  assert.equal(run('auto','x','x','x').patience,55)
})
test('tea rejects two sweet teas and accepts correction',()=>{
  const order='Rendu tea venum'
  const detail='Onnu sakkarai illama'
  assert.equal(run('tea',order,detail,'both sweet','seri').step,1)
  assert.equal(run('tea',order,detail,'aama').status,'won')
})
test('rental terms must match',()=>{
  const terms=['Vaadagai advance evlo','Maintenance evlo']
  assert.equal(run('rent',...terms,'60000 12000 1000 sari').step,2)
  assert.equal(run('rent',...terms,'12000 60000 1000 sari').status,'won')
})

test('HTTP ownership, retry, undo, practice conversion and deletion',async t=>{
  process.env.OORU_DATA=mkdtempSync(join(tmpdir(),'ooru-'))
  delete process.env.SARVAM_API_KEY
  const {server}=await import('../server.mjs')
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve))
    rmSync(process.env.OORU_DATA,{recursive:true,force:true})
  })
  const base='http://127.0.0.1:'+server.address().port
  const init=await fetch(base+'/scenes')
  assert.equal((await init.json()).list.length,3)
  const cookie=init.headers.get('set-cookie').split(';')[0]
  const post=(path,data,owner=cookie)=>fetch(base+'/'+path,{method:'POST',headers:{cookie:owner,'Content-Type':'application/json'},body:JSON.stringify(data)})
  const {session}=await (await post('sessions',{scene:'auto',mode:'challenge'})).json()
  assert.equal(session.example,undefined)
  const payload={id:session.id,version:1,turnId:'test',text:'Central poganum'}
  assert.equal((await post('turns',payload,'')).status,403)
  assert.equal((await post('turns',payload)).status,400)
  const practice=await (await post('hint',payload)).json()
  assert.equal(practice.session.mode,'practice')
  payload.version=2
  const first=await (await post('turns',payload)).json()
  assert.equal(first.session.step,1)
  assert.equal(first.session.patience,70)
  assert.equal((await (await post('turns',payload)).json()).session.version,3)
  assert.equal((await post('turns',{...payload,turnId:'second'})).status,409)
  const undo=await (await post('undo',{...payload,version:3})).json()
  assert.equal(undo.session.step,0)
  assert.equal((await fetch(base+'/progress',{method:'DELETE',headers:{cookie}})).status,200)
  assert.equal((await post('turns',payload)).status,403)
})
