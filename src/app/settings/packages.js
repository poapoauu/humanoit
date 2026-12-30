import {contentLibrary} from './content.js'
import {libraryRoute} from '../../../services/content-catalog.mjs'
import {groups,models} from '../../../services/package-catalog.mjs'
import {packageStatus,nativePack} from '../../platform/packages.js'
import {web} from '../../platform/host.js'
import {currentCompanion} from '../../platform/companion.js'
import {hairSetup} from '../../hair-studio/setup.js'
import {attr,div,h,info,span} from '../ui.js'
import {message,messageButton,setMessage} from '../../i18n/dom.js'

export function packagesPage(){
  const lifetime=new AbortController(),{signal}=lifetime
  const status=attr(info(''),{role:'status'})
  const hair=hairSetup(signal)
  const list=h('ul','package-inventory')
  const referenceOnly=web&&!nativePack()
  const library=contentLibrary(signal,referenceOnly)
  const prepare=messageButton(referenceOnly?'packages.setupReferences':'packages.setupEditor',async()=>{
    prepare.disabled=true
    try{
      const {characterSetup}=await import('../character-setup.js')
      const result=await characterSetup({referenceOnly})
      await load()
      if(result?.installed&&result.ready)setMessage(status,'packages.reopen')
    }catch(error){status.textContent=error.message}
    finally{prepare.disabled=false}
  },'Download','secondary')
  const content=div('package-list',
    div('setting-row',info(message(referenceOnly?'packages.folderSource':'packages.downloadMissing')),prepare),
    status,library.element,h('h3','package-section',message('packages.external')),list,h('h3','package-section',message('packages.portraitHair')),hair.card,
    web&&!currentCompanion()?.connected?info(message('packages.connectToCheck')):null,
    h('h3','package-section',message('packages.nativeJobs')),
    h('p','hint',message('packages.nativeRequirements'),' ',message(web?'packages.nativeTest':'packages.nativeGuide')),
    h('a','',message('packages.credits')))
  attr(content.lastChild,{href:'./licenses/index.html',target:'_blank',rel:'noopener'})
  const row=(title,ready,absent='packages.missing')=>h('li','',span('',title),
    span(ready?'package-ready':'hint',message(ready?'packages.installed':ready===false?absent:'companion.unchecked')))
  async function load(){
    if(signal.aborted)return
    try{
      status.textContent=''
      const data=await packageStatus(signal)
      if(signal.aborted)return
      await library.load(data)
      list.replaceChildren(...Object.entries(groups).filter(([,item])=>item.route!==libraryRoute).map(([id,item])=>{
        const record=data?.groups[id]
        // Decorative thumbnails aren't needed for a functioning installation.
        const missing=record?.missing.filter(key=>!key.startsWith('Runtime/thumbs/')&&!(id==='grooms'&&key.endsWith('.jpg')))
        if(id==='textiles'&&missing?.length)
          return h('li','',h('details','',h('summary','',message('packages.optionalItem',{title:item.title})),
            h('p','hint',item.use,' ',message('packages.textileHint'))))
        return row(item.title,missing&&missing.length===0,['skin','athletic','momentum','stockings'].includes(id)?'packages.optional':'packages.missing')
      }),...Object.entries(models).map(([id,item])=>row(item.title,data?.installed?.includes(id))))
      if(!web||currentCompanion()?.connected){
        if(web&&!currentCompanion().enabled('hair'))await currentCompanion().checkNative(signal,['hair'])
        await hair.load()
      }
    }catch(e){if(!signal.aborted)status.textContent=e.message}
  }
  if(web)window.addEventListener('humanoit-companion-disconnected',()=>{if(content.isConnected&&!content.closest('[hidden]'))load()},{signal})
  return {id:'packages',title:'Packages',scopeKey:'settings.computer',fields:[],content,load,dispose:()=>lifetime.abort(),
    aliases:'install local assets models MetaHuman hair SAFE-Hair face pose MediaPipe stockings skin momentum clothing textiles jewelry accessories rings anklets'}
}
