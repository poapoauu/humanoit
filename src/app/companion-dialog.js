import {languageControl,message,messageAttribute,messageButton,messageTool,setMessage} from '../i18n/dom.js'
import {attr,button,div,h,icon,info,span,toggle} from './ui.js'
import {installInstructions} from '../platform/web/install-instructions.js'
import {editorFileSize} from './editor-file-size.js'
import {accessNotice} from './companion-access.js'
import './companion-dialog.css'

function setup(key,platform){
  if(key==='voice')return 'Check the models, face mapping and .venv in Humanoit/PrivateAssets/Speech inside your home folder.'
  if(key!=='garment'&&key!=='cloth')return ''
  if(platform==='windows')return 'In the installed Companion folder, run node companion/windows/setup.mjs from an x64 Visual Studio Developer PowerShell. Setup requires Git, uv and the C++ build tools.'
  return 'In the installed Companion folder, run sh scripts/cloth-bake/setup.sh. Setup requires Git, uv and C++ build tools.'+
    (platform==='macos'&&key==='garment'?' Pattern baking on Mac requires Apple silicon.':'')
}

export function commandPanel(install,{onCopy,update=false}={}){
  if(!install)return info(message('companion.unavailable'))
  const {command,terminal,size}=install
  const instructions=installInstructions(install,location.origin)
  const ai=messageButton('companion.copyAi',()=>copy(true),'Copy','secondary')
  const shell=button(message('companion.copyCommand',{terminal}),()=>copy(false),'Copy','secondary')
  const guide=attr(info(''),{role:'status','aria-atomic':'true'})
  const field=messageAttribute(attr(h('textarea','companion-command'),{readonly:'',spellcheck:'false'}),'aria-label','companion.installCommand')
  field.value=command
  field.onclick=()=>field.select()
  const summary=h('summary','',message('companion.showCommand'))
  const preview=h('details','companion-preview',summary,field)
  const files=Math.ceil(editorFileSize().total/1e6)
  const meta=div('companion-size',
    span('',message('companion.installSize',{size:(size/1e6).toFixed(1),files})),
    span('',message('companion.downloadTools')))
  const panel=div('companion-install',div('companion-build',!update&&ai,shell),guide,
    div('companion-details',update?span('',message('companion.updateSize',{size:(size/1e6).toFixed(1)})):meta,preview))
  let attempt=0
  async function copy(forAI){
    const current=++attempt
    const value=forAI?instructions:command
    const tip=message(forAI?'companion.pasteAi':'companion.pasteTerminal',{terminal})
    let copied=false
    try{
      await navigator.clipboard.writeText(value)
      copied=true
    }catch{} // Keep the requested text available for manual copying.
    if(current!==attempt||!panel.isConnected||panel.hidden)return
    field.value=value
    messageAttribute(field,'aria-label',forAI?'companion.aiInstructions':'companion.installCommand')
    setMessage(summary,forAI?'companion.showAi':'companion.showCommand')
    for(const btn of [ai,shell]){
      const selected=copied&&btn===(forAI?ai:shell)
      btn.firstElementChild.replaceWith(icon(selected?'Check':'Copy'))
      btn.classList.toggle('copied',selected)
    }
    if(copied){
      guide.replaceChildren(h('strong','',message('companion.copied')),' ',tip)
    }else{
      guide.replaceChildren(message('companion.copyBlocked'),' ',tip)
      preview.open=true
      field.focus()
      field.select()
      field.scrollTop=0
      field.scrollIntoView({block:'nearest'})
    }
    onCopy?.()
  }
  return panel
}

let serial=0
export function showCompanion({feature,platform,install,connect,watch,signal,remember,returning=false,setRemember,startup=false,access}){
  if(signal?.aborted)return Promise.resolve(false)
  return new Promise(resolve=>{
    let stop,done=false,busy=false,copied=false,showInstall=false,status={},failure='',instructions=''
    const title='Humanoit Companion'
    const id='companion-intro-'+(++serial)
    const dialog=attr(h('dialog','window companion-window'),{'aria-label':title,'aria-describedby':id})
    const header=div('modal-top',h('h2','',icon('Monitor'),title),languageControl(),!startup&&messageTool('X','common.closeDialog',cancel))
    const notice=accessNotice(access,signal)
    notice.id=id+'-access'
    const heading=h('h3',startup?'companion-required':'')
    const description=info('')
    const intro=attr(div('companion-intro',heading,description),{id})
    const restartKey=install?'companion.restartAvailable':'companion.restartTerminal'
    const builds=commandPanel(install,{onCopy(){
      copied=true
      failure=''
      render()
    }})
    const state=h('h3')
    const detail=info('')
    const help=info('')
    const current=attr(div('companion-status',state,detail,help),{role:'status','aria-atomic':'true'})
    const reinstall=messageButton('companion.showOptions',()=>{
      showInstall=!showInstall
      render()
    },'','link companion-reinstall')
    const preference=setRemember&&toggle(message('companion.remember'),remember,async value=>{
      preference.querySelector('input').checked=await setRemember(value)
      render()
    })
    const duration=info('')
    const reconnect=preference&&div('companion-reconnect',preference,duration)
    const action=messageButton('companion.connect',authorize,'Link2','primary')
    const footer=div('modal-bottom',reconnect,!startup&&messageButton('common.cancel',cancel,'','secondary'),action)
    const main=div('modal-main',notice,intro,builds,current,reinstall)
    dialog.append(header,main,footer)

    function finish(success){
      if(done)return
      done=true
      signal?.removeEventListener('abort',cancel)
      stop?.()
      dialog.close()
      dialog.remove()
      resolve(success)
    }
    function cancel(){finish(false)}
    function render(){
      const needsAccess=access.needed
      dialog.setAttribute('aria-describedby',needsAccess?notice.id:id)
      footer.hidden=needsAccess&&startup
      action.hidden=needsAccess
      intro.hidden=needsAccess
      const missing=status.connected&&!status.available
      const running=status.running||status.connected
      if(running&&!status.connected)returning=false
      const recovery=returning&&!running
      const titleText=startup?
        (recovery?'companion.restart':'companion.required'):
        (recovery?'companion.restartTitle':feature.title||'')
      if(startup||recovery)setMessage(heading,titleText)
      else if(heading.textContent!==titleText)heading.textContent=titleText
      heading.hidden=!titleText
      if(recovery){
        if(description.dataset.restart!==restartKey||description.dataset.returning!==String(returning)){
          description.replaceChildren(message(restartKey),' ',message(returning==='saved'?'companion.autoReconnect':'companion.connectPrompt'))
          description.dataset.restart=restartKey
          description.dataset.returning=String(returning)
        }
      }else{
        delete description.dataset.restart
        if(description.textContent!==feature.description)description.textContent=feature.description
      }
      if(reconnect){
        reconnect.hidden=needsAccess||recovery
        const input=preference.querySelector('input')
        input.disabled=busy
        const hint=!input.checked?'companion.session':status.supportsRemember===false?'companion.upgradeRemember':'companion.untilDisconnect'
        setMessage(duration,hint)
      }
      builds.classList.toggle('recovering',recovery)
      // Cloth setup restarts Companion. Keep the instructions visible during the restart.
      if(missing)instructions=setup(feature.key,platform)
      const focusConnect=builds.contains(document.activeElement)
      const canExpand=needsAccess||running&&!status.connected
      if(!canExpand)showInstall=false
      builds.hidden=!!((running||needsAccess)&&!showInstall||instructions)
      reinstall.hidden=!install||!canExpand||busy||!!instructions
      reinstall.setAttribute('aria-expanded',String(showInstall))
      const toggleLabel=showInstall?'companion.hideOptions':'companion.showOptions'
      setMessage(reinstall.lastElementChild,toggleLabel)
      if(builds.hidden&&focusConnect)action.focus()
      action.className=running?'primary':'secondary'
      action.setAttribute('aria-disabled',String(busy))
      const buttonText=busy?'companion.connecting':missing||recovery?'common.check':'companion.connect'
      setMessage(action.lastElementChild,buttonText)
      current.classList.toggle('issue',!!(failure||missing))
      current.classList.toggle('ready',!!running&&!busy)
      let label=copied?'companion.waiting':''
      let text='',textKey
      if(running){
        label='companion.running'
        textKey='companion.allow'
      }
      if(showInstall)textKey='companion.updateHelp'
      if(instructions&&!running){
        label='companion.reconnectSetup'
        textKey='companion.restartHelp'
      }
      if(missing){
        label='companion.setupRequired'
        text=status.reason
        textKey=text?null:'companion.setupHelp'
      }
      if(failure){
        label='companion.failed'
        text=failure
        textKey=null
      }
      if(busy){
        label='companion.connectingTo'
        textKey='companion.approve'
      }
      // Polls that repeat the same state should stay quiet for screen readers.
      current.hidden=needsAccess||!label
      if(label)setMessage(state,label)
      else state.textContent=''
      if(textKey)setMessage(detail,textKey)
      else if(detail.textContent!==text)detail.textContent=text
      const guide=busy||running&&!missing?'':instructions
      if(help.textContent!==guide)help.textContent=guide
    }
    function observe(next){
      if(done||!dialog.open||access.needed)return
      if(next.connected&&next.available)return finish(true)
      if(busy)return
      if(next.connected||next.running&&!status.running)failure=''
      status=next
      render()
    }
    async function authorize(){
      if(done||busy||access.needed)return
      busy=true
      failure=''
      render()
      try{
        // Keep the popup in the click's user activation.
        const next=await connect()
        if(done)return
        status=next
        if(next.connected&&next.available)return finish(true)
        if(!next.connected)failure=next.reason||'Start Companion and try again.'
      }catch(error){
        failure=error?.message||'Start Companion and try again.'
      }finally{
        busy=false
        if(!done)render()
      }
    }
    // Without Companion there is no character to display at startup.
    // Later feature and recovery prompts can return to an open workspace.
    dialog.oncancel=e=>{e.preventDefault();if(!startup)cancel()}
    dialog.onclose=cancel
    dialog.onkeydown=e=>e.stopPropagation()
    dialog.onclick=e=>{
      if(startup||e.target!==dialog)return
      const box=dialog.getBoundingClientRect()
      if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)cancel()
    }
    signal?.addEventListener('abort',cancel,{once:true})
    access.watch(()=>{
      status={}
      failure=''
      showInstall=false
      render()
      main.scrollTop=0
      if(access.needed)notice.querySelector('button').focus({preventScroll:true})
      else action.focus({preventScroll:true})
    },signal)
    render()
    document.body.append(dialog)
    dialog.showModal()
    const first=access.needed?notice.querySelector('button'):builds.querySelector('button')||action
    first.focus({preventScroll:true})
    stop=watch(observe)
    if(done)stop?.()
  })
}
