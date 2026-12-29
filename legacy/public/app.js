const main = document.querySelector('main')
const dialog = document.querySelector('dialog')
const notice = document.querySelector('#notice')
const icons = {
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
  bolt:'M14 2 4 14h7l-1 8 10-13h-7z',
  mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3',
  volume:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  chart:'M4 20v-7m7 7V4m7 16V9',
  time:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2'
}
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'
const button = (action,label,style='')=> '<button type="button" class="'+style+'" data-do="'+action+'">'+label+'</button>'
const escapeText = text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const title = mode=>mode==='practice'?'Practice':'Challenge'
const time = sec=>Math.floor(sec/60)+':'+String(Math.floor(sec%60)).padStart(2,'0')
const art = scene=>'<div class="art '+scene+'">'
const status = s=>s.status==='won'?'Mission complete':'Switched to English'
let mode='practice', list=[], state, scene, player, recorder, timer, retry, lastText='', busy=false
let tap=false, ended=false, recording=false, released=false
const lookup = id=>list.find(m=>m.scene===id)

async function request(path,body,method=body?'POST':'GET') {
  const res = await fetch('/'+path,{method,headers:{'Content-Type':'application/json'},
    body:body && JSON.stringify(body),signal:AbortSignal.timeout(10000)})
  const result = await res.json()
  if(!res.ok) throw Error(result.error)
  return result
}

function message(error) {
  notice.textContent = error.name==='TimeoutError'?'Timeout. Retry for free.':error.message
  clearTimeout(message.timer)
  message.timer=setTimeout(()=>notice.textContent='',5500)
}

function home(){
  const {session,history}=state
  main.innerHTML = `<div class="row intro"><div>
    <div class="kicker">${icon('pin')} Chennai · Tamil</div>
    <h1>Choose a mission</h1>
    <p>Practise spoken Tamil in everyday Chennai conversations.</p></div>
    <div class="mode">${['practice','challenge'].map(m=>button(m,icon(m==='practice'?'book':'bolt')+title(m),mode===m?'selected':'')).join('')}</div></div>
    <div class="grid">${list.map(({scene:id,name,goal,role},index)=>{
      const prior=history.findLast(row=>row.scene===id)
      const resume=session?.scene===id && session.status==='playing'
      return `<article>${art(id)}<span class="tag">${icon('time')} ${['2–3','1–2','3–4'][index]} min</span></div>
        <div class="details"><div class="kicker">${role}</div><h2>${name}</h2><p>${goal}</p>
        ${prior?'<small>Last · '+title(prior.mode)+' · '+status(prior)+'</small>':''}
        ${button((resume?'resume:':'setup:')+id,(resume?'Resume '+title(session.mode).toLowerCase():'Start mission')+icon('arrow'),'primary')}
        ${resume?button('setup:'+id,'Start over'):''}</div></article>`
    }).join('')}</div>
    <footer>${mode==='practice'?'Unlimited retries, slower playback and examples.':'Start with 70 patience. Keep the conversation going in Tamil.'}<br>
    Local reviewer preview · ${state.voice?'Sarvam key configured':'Text practice available · Voice needs a Sarvam key'}</footer>`
}

function modal(content){
  dialog.innerHTML='<div class="stack">'+content+'</div>'
  dialog.showModal()
}

function setup(id){
  scene=lookup(id)
  modal(`<div class="kicker">${title(mode)} · ${scene.role}</div><h2>${scene.name}</h2>
    <p>${scene.goal}</p>
    ${mode==='challenge'?'<p>70 patience. Tamil progress +10, colloquial bonus +5, full English or Hindi −40, two misses −15. At zero, your partner switches to English. Hints switch to practice.</p>':''}
    <p>Microphone check stays on this device. Spoken turns go to Sarvam for transcription and interpretation. Typed replies stay local. Clips are discarded after processing.</p>
    <div id="check">${button('check',icon('mic')+'Test microphone','soft')}</div>
    ${!state.voice?'<small>Voice needs SARVAM_API_KEY. Typed replies work locally.</small>':''}
    ${state.session?.status==='playing'?'<p>This replaces your unfinished attempt.</p>':''}
    ${button('begin',state.voice?'Start '+title(mode).toLowerCase():'Start typed practice','primary')}
    ${state.voice?button('typed','Use typed practice'):''}
    ${button('close','Cancel')}`)
}

function conversation(){
  const s=state.session
  scene=lookup(s.scene)
  const done=s.status!=='playing'
  const challenge=s.mode==='challenge'
  const [ta,roman,en]=s.line
  main.innerHTML=`<section class="play stack">
    <div class="row">${button('home','← Missions')}<b>${title(s.mode)} · ${time(s.seconds)} speaking</b></div>
    <div class="box stack">
    ${art(s.scene)}<span class="tag">${scene.role}</span></div>
    <div class="row"><h2>${done?status(s):scene.name}</h2>
    ${challenge?'<b>Patience '+s.patience+'/100</b>':''}</div>
    ${challenge?'<meter max="100" value="'+s.patience+'" aria-label="Patience"></meter>':''}
    <p>${scene.goal}</p>
    ${done?scene.steps.map((step,i)=>(i<s.step?'✓ ':'○ ')+step).join('<br>'):'<b>'+ (s.step+1)+' / 3 · '+scene.steps[s.step]+'</b>'}
    <div aria-live="polite">
    ${lastText?'<p>You · '+escapeText(lastText)+'</p>':''}
    ${s.reason?'<small>'+(challenge?(s.delta>0?'+':'')+s.delta+' patience · ':'')+s.reason+'</small>':''}
    <h2 lang="ta">${s.status==='switched'?'Let’s continue in English.':ta}</h2>
    <p id="roman" ${localStorage.roman==='off'?'hidden':''}>${roman}</p>
    <p id="meaning" hidden>${en}</p></div>
    <div class="actions">
    ${button('roman','Aa · Romanization')}
    ${state.speech?button('replay',icon('volume')+'Replay')+(challenge?'':button('slow','Slow')):''}
    ${challenge?'':button('meaning','Meaning')}
    ${done?'':button('hint','Example')}
    ${s.canUndo?button('undo','Undo turn'):''}</div>
    <div id="example"></div>
    ${done?`<div class="hint">Try again · ${['Konjam kurainga — Please lower it','Onnu sakkarai illama — One without sugar','Maintenance evlo? — How much is maintenance?'][list.indexOf(scene)]}</div>
      ${button('again','Retry mission','primary')}${button('share','Save result image','soft')}${button('home','Choose another mission')}`:`
      ${state.voice?`<button class="primary" id="talk">${icon('mic')}${tap?'Tap to speak':'Hold to speak'}</button>
      <div class="actions">${button('toggle',tap?'Use hold to talk':'Use tap to talk')}${challenge?button('hint','Switch to practice'):''}</div>`:''}
      ${challenge?'':`<form><input aria-label="Your Tamil reply" placeholder="Type Tamil or Tanglish…" maxlength="400" required><button>Send</button></form>`}
      ${retry?button('retry','Retry last request','soft'):''}`}
    </div></section>`
  const form=main.querySelector('form')
  if(form) form.onsubmit=e=>{
    e.preventDefault()
    if(form.elements[0].value.trim()) turn({text:form.elements[0].value})
  }
  const talk=document.querySelector('#talk')
  if(talk){
    talk.onpointerdown=e=>{
      if(tap || e.button!==0) return
      talk.setPointerCapture(e.pointerId)
      speak()
    }
    talk.onpointerup=talk.onpointercancel=()=>{if(!tap) stop()}
    talk.oncontextmenu=e=>e.preventDefault()
    talk.onclick=e=>{if(tap || e.detail===0) recording?stop():speak()}
  }
}

function progress(){
  main.innerHTML=`<section class="play stack"><div class="kicker">On this device</div><h1>My progress</h1>
  <div class="box stack"><h2>${state.history.filter(h=>h.status==='won').length} completed</h2>
  <p>${state.history.length} finished attempts</p>
  ${state.history.slice().reverse().map(row=>'<div><b>'+lookup(row.scene).name+' · '+title(row.mode)+'</b><p>'+status(row)+' · '+time(row.seconds)+'</p></div>').join('')}
  ${button('home','Explore missions','primary')}${button('clear','Erase progress','danger')}</div></section>`
}

function sessionData(){
  return {id:state.session.id,version:state.session.version}
}

async function playAudio(slow=false){
  player?.pause()
  try{
    const {audio}=await request('audio',sessionData())
    player=new Audio('data:audio/wav;base64,'+audio)
    player.playbackRate=slow?.75:1
    await player.play()
  }catch{message(Error('Playback unavailable. Use captions or replay.'))}
}

async function act(path,data={}){
  if(busy) return
  busy=true
  main.inert=true
  notice.textContent='Processing…'
  clearTimeout(message.timer)
  player?.pause()
  try{
    state=await request(path,data)
    retry=null
    lastText=state.transcript||''
    notice.textContent=''
    conversation()
    if(state.speech && !state.session.typed && state.session.status!=='switched') await playAudio()
  }catch(error){
    message(error)
    if(retry && !document.querySelector('[data-do="retry"]')) main.querySelector('.box')?.appendChild(retryButton())
  }finally{
    main.inert=false
    busy=false
  }
}

function retryButton(){
  const el=document.createElement('button')
  el.dataset.do='retry'
  el.textContent='Retry last request'
  return el
}

function turn(data){
  if(busy || recording) return
  retry={...sessionData(),turnId:crypto.randomUUID(),...data}
  act('turns',retry)
}

async function capture(onFinish){
  const stream=await navigator.mediaDevices.getUserMedia({audio:true})
  try {
    const chunks=[]
    recorder=new MediaRecorder(stream)
    recorder.ondataavailable=e=>chunks.push(e.data)
    recorder.onstop=()=>{
      clearTimeout(timer)
      stream.getTracks().forEach(track=>track.stop())
      onFinish(new Blob(chunks,{type:recorder.mimeType.split(';')[0]}))
    }
    recorder.start()
    timer=setTimeout(stop,20000)
  }catch(err){
    stream.getTracks().forEach(track=>track.stop())
    throw err
  }
}

function stop(){
  released=true
  if(recorder?.state==='recording') recorder.stop()
}

async function speak(){
  if(recording || busy) return
  player?.pause()
  recording=true
  released=false
  const talk=document.querySelector('#talk')
  const label=talk.innerHTML
  talk.classList.add('recording')
  talk.textContent=tap?'Tap to stop':'Release to send'
  try{
    const startedId=state.session.id
    let startTime
    await capture(async blob=>{
      recording=false
      talk.innerHTML=label
      talk.classList.remove('recording')
      const seconds=(performance.now()-startTime)/1000
      if(!talk.isConnected || startedId!==state.session.id || seconds<.25) return message(Error('Hold longer or use tap to talk.'))
      const reader=new FileReader()
      reader.onload=()=>turn({clip:{type:blob.type,bytes:reader.result.split(',')[1]},seconds})
      reader.readAsDataURL(blob)
    })
    startTime=performance.now()
    if(released) stop()
  }catch{
    recording=false
    talk.innerHTML=label
    talk.classList.remove('recording')
    message(Error('Allow microphone access and retry, or use typed practice.'))
  }
}

function share(){
  const s=state.session
  const canvas=document.createElement('canvas')
  canvas.width=900
  canvas.height=450
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#06685a'
  ctx.fillRect(0,0,900,450)
  ctx.fillStyle='#ffcf59'
  ctx.font='bold 48px Georgia'
  ctx.fillText('Ooru · '+scene.name,60,110)
  ctx.fillStyle='white'
  ctx.font='bold 64px Georgia'
  ctx.fillText(status(s),60,235)
  ctx.font='36px Segoe UI'
  ctx.fillText(title(s.mode)+' · '+time(s.seconds),60,350)
  const link=document.createElement('a')
  link.download='Ooru.png'
  link.href=canvas.toDataURL()
  link.click()
}

document.addEventListener('click',async event=>{
  const action=event.target.closest('[data-do]')?.dataset.do
  if(!action || busy || recording) return
  const [name,id]=action.split(':')
  player?.pause()
  if(name==='home'||name==='progress'||name==='practice'||name==='challenge'){
    if(['practice','challenge'].includes(name)) mode=name
    document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.do===(name==='progress'?'progress':'home')))
    return name==='progress'?progress():home()
  }
  if(name==='setup') return setup(id)
  if(name==='close') return dialog.close()
  if(name==='check'){
    const check=document.querySelector('#check')
    check.textContent='Recording 3 seconds…'
    try{
      await capture(blob=>{
        if(!dialog.open || !check.isConnected) return
        const sample=new Audio(URL.createObjectURL(blob))
        sample.controls=true
        check.replaceChildren(sample)
        dialog.addEventListener('close',()=>{sample.pause(); URL.revokeObjectURL(sample.src)},{once:true})
      })
      if(!dialog.open) stop()
      else timer=setTimeout(stop,3000)
    }catch{check.innerHTML='Microphone blocked. Allow access or type in practice.'+button('check','Retry microphone')}
  }
  if(name==='resume') return conversation()
  if(['typed','begin','again'].includes(name)){
    const chosen=name==='again'?state.session.mode:name==='typed'||!state.voice?'practice':mode
    dialog.close()
    return act('sessions',{scene:scene.scene,mode:chosen,typed:name==='again'?state.session.typed:name==='typed'||!state.voice})
  }
  if(name==='toggle'){tap=!tap;conversation()}
  if(name==='roman'){
    const p=document.querySelector('#roman')
    p.hidden=!p.hidden
    localStorage.roman=p.hidden?'off':'on'
  }
  if(name==='meaning'){
    const p=document.querySelector('#meaning')
    p.hidden=!p.hidden
  }
  if(name==='replay'||name==='slow') playAudio(name==='slow')
  if(name==='retry') return act('turns',retry)
  if(name==='undo') return act('undo',sessionData())
  if(name==='hint'){
    if(state.session.mode==='challenge'){
      if(!confirm('Reveal example and switch this attempt to practice?')) return
      await act('hint',sessionData())
      if(state.session.mode!=='practice') return
    }
    const el=document.querySelector('#example')
    el.className='hint'
    el.textContent=state.session.example
  }
  if(name==='share') share()
  if(name==='clear' && confirm('Erase all attempts and current mission on this device?')){
    try{
      await request('progress',null,'DELETE')
      localStorage.removeItem('roman')
      location.reload()
    }catch(err){message(err)}
  }
})
dialog.onclose=()=>{if(!recording) stop()}
try {
  state=await request('scenes')
  list=state.list
  document.querySelector('nav button').click()
}catch(error){main.textContent='Reload to reconnect to Ooru.';message(error)}
