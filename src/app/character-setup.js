import {languageControl,message,messageAttribute,messageButton,setMessage} from '../i18n/dom.js'
import {libraryItems} from '../../services/content-catalog.mjs'
import {characterBase,characterPackages,characterInstallSize,missingCharacter,requiredKeys,sourceManifest} from '../../services/character-catalog.mjs'
import decoder from '../../services/character-grooms/decoder-pins.json' with {type:'json'}
import {managed,modelRoute} from '../../services/package-catalog.mjs'
import {currentCompanion,ensureCompanion,localFetch} from '../platform/companion.js'
import {attr,button,div,h,icon,info,span} from './ui.js'
import {editorFileSize} from './editor-file-size.js'
import {libraryStatus} from '../platform/content.js'
import {packageSize,transferPackage,terms} from './package-install.js'
import {t} from '../i18n/index.js'
import './editor.css'
import './packages.css'

const link=(label,href)=>attr(h('a','',label),{href,target:'_blank',rel:'noopener noreferrer'})
const character=Object.values(characterPackages)
const extras=Object.entries(managed).map(([id,item])=>({...item,id,route:modelRoute(id)}))

// The catalog orders the body before anything that needs its mesh. Never ask
// people to construct a valid combination of dependencies themselves.
let active
export function characterSetup(options={}){
  return active??=openSetup(options).finally(()=>{active=null})
}
async function openSetup({referenceOnly=false,startup=false}){
  if(!await ensureCompanion('packages'))return
  const dialog=messageAttribute(h('dialog','window package-window character-setup'),'aria-label','packages.editorFiles')
  const lifetime=new AbortController()
  const progress=messageAttribute(attr(h('progress'),{max:1,value:0}),'aria-label','packages.progress')
  const title=h('h3','',message('packages.checking'))
  const status=attr(info(''),{role:'status'})
  const list=h('ul','character-options')
  const install=messageButton('common.download',run,'Download','primary')
  const cancel=messageButton('common.close',close,'','secondary')
  const recheck=messageButton('common.check',()=>check(),'RefreshCw','secondary')
  const notice=div('character-terms')
  let task,ready=false,coreReady=false,installed=false,queue=[],verified=[]
  progress.hidden=install.hidden=recheck.hidden=true
  dialog.append(div('modal-top',h('h2','',icon('Download'),message('packages.editorFiles')),languageControl()),
    div('modal-main',title,list,notice,progress,status),div('modal-bottom',recheck,cancel,install))
  const done=new Promise(resolve=>{
    dialog.onclose=()=>{lifetime.abort();task?.abort();dialog.remove();resolve({ready,coreReady,installed,verified})}
  })
  dialog.oncancel=e=>{e.preventDefault();close()}
  dialog.onkeydown=e=>e.stopPropagation()
  document.body.append(dialog)
  dialog.showModal()
  await check()
  return done

  function close(){
    if(!task)return dialog.close()
    task.abort()
    cancel.disabled=true
    setMessage(status,'packages.cancelling')
  }
  function render({present,installed:models},missing){
    const groups=referenceOnly?[]:character.filter(item=>item.outputs.some(key=>!present.includes(key)))
    verified=models
    const addons=extras.filter(item=>!(referenceOnly&&item.key)&&!models.includes(item.id))
    addons.push(...missing)
    queue=[...groups,...addons]
    coreReady=referenceOnly||!missingCharacter(present).length
    ready=coreReady&&!queue.length
    if(startup&&coreReady&&!ready)setMessage(cancel.lastElementChild,'packages.openEditor')
    const service=currentCompanion()?.services?.packages
    const tools=!service||service.tools===true
    const {total,needsDecoder}=editorFileSize(groups,addons,tools)
    setMessage(title,ready?'packages.allVerified':total?'packages.size':'packages.prepare',{size:packageSize(total)})
    // A DNA or texture archive can feed multiple converters. Count it once.
    let counted=0
    list.replaceChildren(...queue.map((item,index)=>{
      const cumulative=item.sources?characterInstallSize(groups.slice(0,index+1)):counted+item.bytes
      const bytes=cumulative-counted
      counted=cumulative
      return h('li','character-row',span('',item.title),span('hint',bytes?packageSize(bytes):message('packages.localBuild')))
    }))
    recheck.hidden=true
    notice.replaceChildren()
    if(queue.length){
      if(startup&&coreReady)notice.append(h('p','hint',message('packages.readyOptional')))
      if(needsDecoder)notice.append(h('p','hint',tools?
        'Companion installs the Oodle '+decoder.version+' decoder from Epic Games if needed. Missing Python tools download separately.':
        'Update Companion for automatic setup of Python and the Oodle decoder from Epic Games.'))
      const publishers=new Map(queue.map(item=>[item.publisher,item]))
      const sources=[...publishers.values()].map(item=>terms({...item,license:item.publisher}))
      notice.append(h('p','hint','By choosing Download, you agree to the terms from ',
        sources.flatMap((source,i)=>i?[' · ',source]:[source]),'.'))
      if(groups.length)notice.append(h('p','hint',link(message('packages.sources'),sourceManifest)))
    }
    install.hidden=!queue.length
    install.disabled=false
  }
  async function check(){
    if(task)return
    coreReady=ready=false
    setMessage(cancel.lastElementChild,'common.close')
    recheck.disabled=install.disabled=true
    try{
      const result=await localFetch('packages',characterBase,{cache:'no-store',signal:lifetime.signal},{interactive:false})
      if(!result.ok||!result.headers.get('content-type')?.includes('application/json'))throw Error('Update the local service to prepare editor files.')
      const data=await result.json()
      if(!Array.isArray(data.installed)||!Array.isArray(data.present))throw Error('Update Companion to prepare editor files.')
      const missing=[]
      let warning=''
      if(!referenceOnly)for(const item of libraryItems){
        if(!item.starter)continue
        try{
          const state=await libraryStatus(item,lifetime.signal)
          if(state==='missing')missing.push(item)
          if(state==='upgrade')warning='Update Companion for optional Humanoit downloads.'
          if(state==='offline')warning='Reconnect Companion to check optional downloads.'
        }catch{warning='Could not check optional content. Try again in Packages.'}
      }
      if(lifetime.signal.aborted)return
      render(data,missing)
      status.textContent=warning
      return true
    }catch(error){
      if(lifetime.signal.aborted)return
      setMessage(title,'packages.checkFailed')
      status.textContent=error.message
      recheck.hidden=false
    }finally{recheck.disabled=false}
  }
  async function run(){
    if(task||install.disabled||!queue.length)return
    task=new AbortController()
    recheck.disabled=install.disabled=true
    setMessage(cancel.lastElementChild,'common.cancel')
    progress.hidden=false
    progress.value=0
    let downloadError=''
    try{
      for(const [index,item] of queue.entries()){
        task.signal.throwIfAborted()
        const prefix=(index+1)+' / '+queue.length+' · '+item.title
        const row=list.children[index]
        row.classList.add('active')
        row.scrollIntoView({block:'nearest'})
        status.textContent=prefix
        let stage=''
        try{
          await transferPackage(item,item.route,task.signal,(bytes=0,label)=>{
            if(label)stage=label
            progress.value=(index+(item.bytes?Math.min(.95,bytes/item.bytes):0))/queue.length
            status.textContent=prefix+' · '+(bytes>0&&bytes<item.bytes?Math.floor(100*bytes/item.bytes)+'%':stage||t('packages.verifying'))
          })
        }catch(error){
          // Only independent extras may fail without stopping the queue.
          // Recheck the store at the end before offering to open the editor.
          if(task.signal.aborted||item.outputs?.some(key=>requiredKeys.includes(key)))throw error
          downloadError||=item.title+' · '+error.message
          row.classList.remove('active')
          setMessage(row.lastElementChild,'packages.failed')
          continue
        }
        installed=true
        row.classList.remove('active')
        setMessage(row.lastElementChild,'packages.verified')
        progress.value=(index+1)/queue.length
      }
      setMessage(status,'packages.verifyingAll')
    }catch(error){
      downloadError=task.signal.aborted?t('packages.cancelled'):error.message
    }finally{
      task=null
      progress.hidden=true
      cancel.disabled=false
      setMessage(cancel.lastElementChild,'common.close')
      if(await check()){
        if(ready||downloadError)status.textContent=ready?'':downloadError
        else setMessage(status,'packages.incomplete')
        if(ready)dialog.close()
      }
    }
  }
}
