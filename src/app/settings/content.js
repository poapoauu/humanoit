import {libraryItems} from '../../../services/content-catalog.mjs'
import {accessorySettings} from './accessories.js'
import {loadAccessories} from '../../content/accessory-library.js'
import {starter} from '../../content/starter.js'
import {currentCompanion} from '../../platform/companion.js'
import {libraryStatus,librarySupport,markLibrarySeen} from '../../platform/content.js'
import {packageSize,terms,transferPackage} from '../package-install.js'
import {attr,div,h,info,span} from '../ui.js'
import {message,messageButton,setMessage} from '../../i18n/dom.js'

function updateGuide(signal){
  const body=div(''),guide=h('details','content-package',h('summary','',message('packages.updateGuide')),
    info(message('packages.updateSteps')),body)
  guide.hidden=true
  guide.ontoggle=async()=>{
    if(!guide.open||body.childNodes.length)return
    body.append(info(message('packages.checkInstaller')))
    try{
      const [{commandPanel},{install}]=await Promise.all([
        import('../companion-dialog.js'),currentCompanion().installer()
      ])
      if(!signal.aborted)body.replaceChildren(commandPanel(install,{update:true}))
    }catch{body.replaceChildren(info(message('packages.installerFailed')))}
  }
  return guide
}

function downloadRow(item,signal,folder){
  const status=attr(span('hint',message('companion.unchecked')),{role:'status'})
  const action=messageButton('common.download',install,'Download','secondary')
  action.hidden=true
  const element=div('content-package',
    div('library-heading',span('',item.title+' · v'+item.version),status),
    info(item.use),div('library-action',span('hint',packageSize(item.bytes),' · ',terms(item)),action))
  let generation=0
  async function install(){
    action.disabled=true
    const attempt=++generation
    try{
      setMessage(status,'packages.downloading')
      await transferPackage(item,item.route,signal,(bytes=0)=>{
        if(attempt!==generation)return
        if(bytes===item.bytes)setMessage(status,'packages.verifying')
        else status.textContent=Math.floor(bytes*100/item.bytes)+'%'
      })
      await check()
    }catch(error){
      if(attempt===generation&&!signal.aborted)status.textContent=error.message
    }finally{action.disabled=false}
  }
  async function check(data){
    const attempt=++generation
    action.hidden=true
    status.className='hint'
    try{
      if(folder){
        const found=data?.groups?.[item.id]?.missing.length===0
        if(found&&item.kind==='accessories')await loadAccessories(item,signal)
        setMessage(status,found?'packages.inFolder':'packages.missingInFolder')
        return
      }
      const state=await libraryStatus(item,signal)
      if(state==='installed'&&item.kind==='accessories')await loadAccessories(item,signal)
      if(signal.aborted||generation!==attempt)return
      const key={installed:'packages.verified',missing:'packages.optional',upgrade:'packages.updateCompanion',offline:'packages.connectCompanion'}[state]
      if(key)setMessage(status,key)
      if(state==='installed')status.className='package-ready'
      action.hidden=state!=='missing'
    }catch(error){
      if(attempt===generation&&!signal.aborted)status.textContent=error.message
    }
  }
  return {element,check}
}

export function contentLibrary(signal,folder){
  const contents=h('details','content-package',
    h('summary','',starter.title+' · v'+starter.revision,span('package-ready',message('packages.included'))),
    info('Body · '+starter.bodies.map(b=>b.name).join(', ')),
    info('Face · '+starter.faces.map(f=>f.label).join(', ')),
    info('Hands · '+starter.hands.map(f=>f.name).join(', ')),
    info('Feet · '+starter.feet.map(f=>f.name).join(', ')),
    info('Clothing · '+starter.garments.map(g=>g.name).join(', ')))
  const rows=libraryItems.map(item=>downloadRow(item,signal,folder))
  const guide=updateGuide(signal)
  const element=div('content-library',h('h3','package-section',message('packages.contentLibrary')),
    contents,rows.map(row=>row.element),guide,accessorySettings(signal))
  async function load(data){
    guide.hidden=folder||librarySupport()!=='upgrade'
    if(!folder&&element.isConnected&&!element.closest('[hidden]'))markLibrarySeen()
    await Promise.all(rows.map(row=>row.check(data)))
  }
  return {element,load}
}
