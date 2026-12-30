import {web} from '../../platform/host.js'
import {currentCompanion,ensureCompanion} from '../../platform/companion.js'
import {message,messageAttribute,messageButton,setMessage} from '../../i18n/dom.js'
import {t} from '../../i18n/index.js'
import {attr,div,h,info,span,toggle} from '../ui.js'

export function mcpPage(session){
  const status=attr(span('mcp-status'),{role:'status'})
  const connection=h('h3')
  const guidance=info('')
  const notice=attr(info(''),{'aria-live':'polite'})
  const permission=toggle(message('mcp.allowControl'),session.control,allowed=>{
    if(!session.enabled)return
    if(allowed&&!window.confirm(t(session.paired?'mcp.confirmPaired':'mcp.confirmPending'))){
      control.checked=false
      return
    }
    session.setControl(allowed)
  })
  const control=permission.querySelector('input')
  const lifetime=new AbortController()
  const action=messageButton('mcp.enable',async()=>{
    if(session.enabled)return session.disable()
    if(!web)return session.enable(control.checked)
    const {signal}=lifetime
    action.disabled=control.disabled=true
    setMessage(status,'mcp.checking')
    try{
      const ready=await ensureCompanion('mcp',{signal})
      if(signal.aborted)return
      const launcher=currentCompanion().services.mcp
      if(!ready||!launcher?.available){
        if(launcher?.reason)status.textContent=launcher.reason
        else setMessage(status,'mcp.offline')
        return
      }
      session.enable(control.checked,launcher)
    }catch{
      setMessage(status,'mcp.unreachable')
    }finally{
      action.disabled=control.disabled=false
    }
  },'Link2','secondary')
  const copy=messageButton('mcp.copy',async()=>{
    const line=session.pairingLine()
    if(!line)return
    try{
      await navigator.clipboard.writeText(line)
      setMessage(notice,'mcp.copied')
    }catch{
      manual.value=line
      manual.hidden=false
      manual.select()
      setMessage(notice,'mcp.copyManual')
    }
  },'Copy','primary')
  const manual=messageAttribute(attr(h('textarea'),{readonly:true}),'aria-label','mcp.oneTime')
  const retry=info(message('mcp.retry'))
  const pair=div('mcp-pair',h('h3','',message('mcp.pair')),
    info(message('mcp.pairHelp')),
    copy,manual,notice,retry)
  const content=div('mcp-page',
    div('setting-row',div('',connection,status),action),
    div('setting-check',permission,guidance),
    pair,
    info(message(web?'mcp.webHelp':'mcp.localHelp')),
    info(message('mcp.immediate')))
  function refresh(){
    setMessage(connection,session.enabled?'mcp.port':'mcp.connection',{port:session.port})
    if(session.statusKey)setMessage(status,session.statusKey)
    else status.textContent=session.status
    control.checked=session.control
    setMessage(guidance,session.paired?(session.control?'mcp.inspectHelp':'mcp.controlHelp'):'mcp.permissionHelp')
    setMessage(action.lastElementChild,session.enabled?'mcp.disable':'mcp.enable')
    pair.hidden=!session.enabled||session.paired
    retry.hidden=!session.retrying
    if(pair.hidden){
      manual.hidden=true
      manual.value=notice.textContent=''
    }
  }
  refresh()
  session.changes.addEventListener('change',refresh)
  return {id:'mcp',title:'AI assistant (MCP)',scopeKey:'mcp.scope',fields:[],content,
    aliases:'llm agent automation bridge model context protocol',
    dispose:()=>{lifetime.abort();session.changes.removeEventListener('change',refresh)}}
}
