import {includedAccessories} from '../../clothing/definitions.js'
import {maxAccessoryBytes,parseAccessories} from '../../content/accessories.js'
import {browserAccessories} from '../../content/accessory-library.js'
import {message,messageButton,setMessage} from '../../i18n/dom.js'
import {t} from '../../i18n/index.js'
import {attr,div,download,info,readFile,span} from '../ui.js'

export function accessorySettings(signal){
  const library=browserAccessories()
  const list=div(''),status=attr(info(''),{role:'status'})
  const note=info(message('accessories.note'))
  function change(action,key,values){
    try{
      action()
      setMessage(status,key,values)
      refresh()
      window.dispatchEvent(new Event('humanoit-accessories-changed'))
    }catch(error){status.textContent=error.message}
  }
  const install=messageButton('accessories.import',async()=>{
    const file=await readFile('.json')
    if(!file||signal.aborted)return
    try{
      if(file.size>maxAccessoryBytes)return setMessage(status,'accessories.sizeLimit')
      const pack=parseAccessories(await file.text())
      if(signal.aborted)return
      const old=library.list().find(row=>row.id===pack.id)?.pack
      if(old&&old.version<pack.version&&!confirm(t('accessories.confirmUpdate',{oldTitle:old.title,oldVersion:old.version,title:pack.title,version:pack.version})))return
      change(()=>library.install(pack),'accessories.installed',{title:pack.title,version:pack.version})
    }catch(error){status.textContent=error.message}
  },'Upload','secondary small')
  function row({id,pack,error},bundled=false){
    const enabled=!bundled||library.included()
    const label=bundled?(enabled?'packages.included':'accessories.hidden'):'accessories.local'
    const toggle=messageButton(bundled?(enabled?'accessories.hide':'accessories.show'):'accessories.remove',()=>{
      if(!bundled&&!confirm(t('accessories.confirmRemove',{name:pack?.title||id})))return
      change(()=>{
        if(bundled)library.showIncluded(!enabled)
        else library.remove(id)
      },bundled?'accessories.updated':'accessories.removed')
    },'','secondary small')
    const save=pack&&messageButton('export.title',()=>download(JSON.stringify(pack),pack.id+'.accessories.json','application/json'),'FileDown','secondary small')
    return div('content-package',
      div('library-heading',span('',pack?pack.title+' · v'+pack.version:id||message('accessories.localLibrary')),span(enabled?'package-ready':'hint',message(label))),
      info(pack?pack.designs.map(d=>d.name).join(', '):error),
      div('library-action',span('hint',id||''),div('split',save,id&&toggle)))
  }
  function refresh(){
    list.replaceChildren(row({id:includedAccessories.id,pack:includedAccessories},true),...library.list().map(entry=>row(entry)))
  }
  refresh()
  return div('accessory-packages',div('library-heading',span('',message('accessories.packages')),install),note,status,list)
}
