import {web} from '../platform/host.js'
import {companionEnabled,ensureCompanion,localFetch} from '../platform/companion.js'
import {message,messageAttribute,messageButton,setMessage} from '../i18n/dom.js'
import {attr,div,h,info,span,toggle} from './ui.js'

async function request(changes){
  const response=await localFetch('keys','/api/humanoit/keys',{
    signal:AbortSignal.timeout(15000),
    method:changes?'POST':'GET',redirect:'error',cache:'no-store',mode:'same-origin',
    headers:{'X-Humanoit':'settings','Content-Type':'application/json'},
    body:changes?JSON.stringify(changes):undefined
  },{interactive:false})
  if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error()
  const status=await response.json()
  if(typeof status.gemini!=='boolean'||typeof status.tripo!=='boolean')throw Error()
  return status
}

// Each integration owns its masked key and permissions. The two pages share
// one lazy status read and one atomic patch to the local account.
export function integrationPages(changed){
  let loading=false,saved
  const lifetime=new AbortController()
  function provider(id,title,keyName,options,help){
    const input=attr(h('input'),{type:'password',id:'humanoit-'+id,autocomplete:'off',spellcheck:false,maxlength:1024})
    const label=attr(h('label','',message('keys.label',{provider:keyName})),{for:input.id})
    const status=span('key-status')
    const notice=attr(info(''),{role:'status'})
    const retry=messageButton('common.retry',()=>load(true),web?'Link2':'RefreshCw','secondary')
    let remove=false
    const removeButton=messageButton('keys.remove',()=>{remove=!remove;update();changed()},'','link')
    const enabled=toggle(message('keys.enable',{provider:title}),true,()=>{update();changed()},'provider-switch')
    const flags={[id+'Enabled']:enabled.querySelector('input')}
    const permissions=options.map(([key,name,description])=>{
      const control=toggle(message(name),true,changed)
      flags[key]=control.querySelector('input')
      return div('setting-check',control,info(message(description)))
    })
    const content=div('settings-keys',div('provider-state',enabled,info(message(help))),
      div('key-field',div('split',label,status),div('split',input,removeButton)),
      div('provider-permissions',permissions),notice,retry)
    input.oninput=()=>{update();changed()}
    function update(){
      const active=flags[id+'Enabled'].checked
      for(const [key,box] of Object.entries(flags))box.disabled=!saved||(!active&&key!==id+'Enabled')
      input.disabled=!saved||remove
      removeButton.hidden=!saved?.[id]
      setMessage(removeButton.lastElementChild,remove?'keys.undo':'keys.remove')
      const key=remove?'keys.removeOnSave':input.value.trim()?'keys.updateOnSave':saved?.[id]?'keys.saved':saved?'keys.unset':null
      if(key)setMessage(status,key)
      else status.textContent=''
      messageAttribute(input,'placeholder',saved?.[id]?'keys.replace':'keys.paste')
    }
    function show(key,canRetry=false){
      if(key)setMessage(notice,key)
      else notice.textContent=''
      retry.hidden=!canRetry
      setMessage(retry.lastElementChild,companionEnabled('keys')?'common.retry':companionEnabled('connection')?'keys.load':'keys.connect')
      if(saved)for(const [key,box] of Object.entries(flags))box.checked=saved[key]!==false
      update()
    }
    function patch(){
      const changes={}
      if(!saved)return changes
      if(remove)changes[id]=null
      else if(input.value.trim())changes[id]=input.value.trim()
      for(const [key,box] of Object.entries(flags))if(box.checked!==(saved[key]!==false))changes[key]=box.checked
      return changes
    }
    show('')
    return {id,title,content,load,fields:[],account:true,aliases:'api keys credentials tokens '+keyName,
      dirty:()=>Object.keys(patch()).length>0,patch,show,input,
      invalid:()=>!remove&&!/^[!-~]{0,1024}$/.test(input.value.trim())}
  }
  const pages=[
    provider('gemini','Nano Banana','Gemini',[
      ['geminiHair','keys.hair','keys.hairHelp'],
      ['geminiLips','keys.lips','keys.lipsHelp']
    ],'keys.geminiHelp'),
    provider('tripo','Tripo','Tripo',[
      ['tripoSingle','keys.single','keys.singleHelp'],
      ['tripoMulti','keys.multi','keys.multiHelp']
    ],'keys.tripoHelp')
  ]
  // Search can select an integration page. Only the connect button may
  // open a pairing dialog, and no request timeout runs during installation.
  async function load(interactive=false){
    if(saved||loading)return
    const show=(...args)=>pages.forEach(p=>p.show(...args))
    if(!web&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
      show('keys.localOnly')
      return
    }
    loading=true
    try{
      if(!companionEnabled('keys')&&(!interactive||!await ensureCompanion('keys',{signal:lifetime.signal}))){
        show(companionEnabled('connection')?'keys.loadFromCompanion':'keys.connectToManage',true)
        return
      }
      show('keys.checking')
      saved=await request()
      show('')
    }catch{show(web?'keys.webFailed':'keys.localFailed',true)}
    finally{loading=false}
  }
  function clear(){
    lifetime.abort()
    for(const p of pages)p.input.value=''
  }
  async function save(){
    const changes=Object.assign({},...pages.map(p=>p.patch()))
    try{
      if(!await ensureCompanion('keys',{signal:lifetime.signal}))throw Error()
      await request(changes)
    }catch{throw Object.assign(Error('Could not save integrations.'),{code:'integration-save'})}
    clear()
    window.dispatchEvent(new Event('humanoit-keys-changed'))
  }
  return {pages,save,clear}
}
