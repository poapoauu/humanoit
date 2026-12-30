import {message,messageButton,setMessage} from '../../i18n/dom.js'
import {attr,div,h,info,span,toggle} from '../ui.js'
import {currentCompanion,ensureCompanion} from '../../platform/companion.js'
import {hairSetup} from '../../hair-studio/setup.js'
import {projectStore} from '../project-catalog.js'

function projectFolder(signal){
  const name=info(''),error=attr(info(''),{role:'alert'})
  const actions=div('companion-folders')
  const run=fn=>async()=>{
    actions.inert=true
    error.textContent=''
    try{await fn()}catch(e){error.textContent=e.message}
    finally{actions.inert=false}
  }
  const choose=messageButton('project.chooseFolder',run(projectStore.choose),'FolderOpen','secondary')
  const grant=messageButton('project.allowAccess',run(projectStore.authorize),'Link2','secondary')
  const forget=messageButton('project.forgetFolder',run(projectStore.forget),'Unlink','link','project.forgetFolderHint')
  actions.append(grant,choose,forget)
  function refresh(){
    const folder=projectStore.projectsName
    if(!folder)setMessage(name,'project.folderPickHint')
    else if(!projectStore.connected)setMessage(name,'project.folderNeedsAccess',{folder})
    else if(projectStore.sessionOnly)setMessage(name,'project.folderThisSession',{folder})
    else name.textContent=folder
    setMessage(choose.lastElementChild,folder?'project.changeFolder':'project.chooseFolder')
    grant.hidden=!folder||projectStore.connected
    forget.hidden=!folder
  }
  window.addEventListener('humanoit-projects-changed',refresh,{signal})
  refresh()
  return div('mcp-pair',h('h3','',message('project.folder')),name,actions,error)
}

export function companionPage(session,change){
  const companion=currentCompanion()
  const lifetime=new AbortController()
  const {signal}=lifetime
  const status=attr(span('mcp-status'),{role:'status'})
  const hair=hairSetup(signal)
  const services=[['cloth','companion.tailoredCloth'],['garment','companion.patternGarments'],['voice','companion.voice']]
  const names={metal:'Metal',cuda:'CUDA',cpu:'CPU'}
  const action=messageButton('companion.connect',async()=>{
    if(companion.connected)companion.disconnect()
    else await ensureCompanion('connection',{signal})
  },'Link2','secondary')
  const check=messageButton('companion.checkComputer',async()=>{
    check.disabled=true
    setMessage(check.lastElementChild,'companion.testingSolvers')
    try{await Promise.all([companion.checkNative(signal),load()])}
    finally{
      check.disabled=false
      setMessage(check.lastElementChild,'companion.checkComputer')
    }
  },'RefreshCw','secondary')
  const list=attr(div(''),{'aria-live':'polite'})
  const results=div('mcp-pair',h('h3','',message('companion.localProcessing')),list,check,
    info(message('companion.checkHint')))
  const remember=toggle(message('companion.remember'),session.draft.rememberCompanion,value=>change('rememberCompanion',value))
  const hint=info('')
  const content=div('mcp-page',
    div('setting-row',div('',h('h3','','Humanoit Companion'),status),action),
    div('setting-check',remember,hint),
    projectFolder(signal),hair.card,results,info(message('companion.jobHint')))
  let connected=false
  async function load(){
    if(!companion.connected)return
    if(!companion.enabled('hair'))await companion.checkNative(signal,['hair'])
    return hair.load()
  }
  function refresh(){
    if(!session.dirty('rememberCompanion'))remember.querySelector('input').checked=companion.remember
    const paired=!connected&&companion.connected
    connected=companion.connected
    if(paired&&content.isConnected&&!content.closest('[hidden]'))load()
    results.hidden=!connected
    setMessage(hint,connected&&companion.supportsRemember===false?'companion.updateReconnect':'companion.reconnectHint')
    setMessage(status,connected?'companion.connected':'companion.disconnected')
    setMessage(action.lastElementChild,connected?'companion.disconnect':'companion.connect')
    list.replaceChildren(...services.map(([key,title])=>{
      const result=companion.services[key]
      const name=key==='cloth'&&result?.backend==='metal'?'Metal + CPU':names[result?.backend]
      const label=!result?message('companion.unchecked'):result.available?name:message('companion.solverUnavailable')
      return div('setting-row',div('',h('h3','',message(title)),result?.reason&&info(result.reason)),span('',label))
    }))
  }
  window.addEventListener('humanoit-companion-changed',refresh,{signal})
  refresh()
  return {id:'companion',title:'Companion',fields:['rememberCompanion'],content,
    aliases:'projects folder directory remember connection local server install connect hardware gpu metal cuda cpu solver safe-hair hair generation',load,dispose:()=>lifetime.abort()}
}
