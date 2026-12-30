// Adapted from NixieFX src/editor/projects/ProjectWorkspace.tsx.
// Keep the launcher, project rows and forms native to Humanoit's dialog stack.
import {catalog,chooseFolder,projectStore} from '../project-catalog.js'
import {h,span,div,icon,tool,button,attr,readFile} from '../ui.js'
import {showAbout} from '../about.js'
import './projects.css'

import {languageControl,message,messageAttribute,messageButton,messageTool,setMessage} from '../../i18n/dom.js'

const colors=['#cc785c','#d8965a','#bf6a4a','#c9a263','#a8794e','#8aa86b','#d2855f','#b5654a']
function projectIcon({name,thumb}){
  const words=name.trim().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const initials=(words.length>1?words[0][0]+words[1][0]:name.slice(0,2)).toUpperCase()
  const seed=Array.from(name).reduce((total,char)=>total+char.charCodeAt(0),0)
  const face=attr(span('pg-welcome-project-icon',initials),{'aria-hidden':true})
  face.style.setProperty('--pg-project-accent',colors[seed%colors.length])
  if(thumb){
    const img=attr(h('img'),{alt:'',loading:'lazy'})
    img.onerror=()=>face.textContent=initials
    img.src=thumb
    face.replaceChildren(img)
  }
  return face
}
export function projectModal(name,ic,key){
  const dialog=attr(h('dialog','pg-project-modal'),{'aria-label':name})
  if(key)messageAttribute(dialog,'aria-label',key)
  const close=()=>dialog.close()
  dialog.append(div('pg-modal-head',span('pg-modal-title',span('pg-modal-title-icon',icon(ic)),key?message(key):name),
    messageTool('X','common.closeDialog',close,'pg-modal-close')))
  document.body.append(dialog)
  dialog.onclose=()=>dialog.remove()
  return dialog
}

// The same folder choice applies to opening and saving. Directory imports
// below keep their own read-only picker and never become a save target.
function folderControls(dialog,error,onChange){
  if(!projectStore.choose)return null
  const panel=div('pg-project-folder')
  const location=span('pg-project-location')
  const allow=messageButton('project.allowAccess',()=>run(projectStore.authorize),'','pg-btn')
  const choose=button('',()=>run(projectStore.choose),'FolderOpen','pg-btn')
  const label=span('')
  choose.append(label)
  panel.append(location,allow,choose)
  async function run(action){
    panel.inert=true
    error.textContent=''
    try{await action()}
    catch(e){if(e.name!=='AbortError')error.textContent=e.message}
    finally{panel.inert=false}
  }
  function update(){
    const {projectsName:name,connected,sessionOnly}=projectStore
    if(name){location.textContent=name;location.title=name}
    else{setMessage(location,'project.noFolderSelected');location.removeAttribute('title')}
    if(sessionOnly)location.append(h('small','',message('project.sessionFolder')))
    else if(name&&!connected)location.append(h('small','',message('project.accessRequired')))
    allow.hidden=!name||connected
    setMessage(label,name?'project.changeFolder':'project.chooseFolder')
  }
  const sync=()=>{update();onChange()}
  window.addEventListener('humanoit-projects-changed',sync)
  dialog.addEventListener('close',()=>window.removeEventListener('humanoit-projects-changed',sync))
  update()
  return panel
}

export function unsavedChanges(name){
  const dialog=projectModal('Unsaved changes','TriangleAlert','project.unsaved')
  const action=(key,value,cls='')=>messageButton(key,()=>dialog.close(value),'','pg-btn '+cls)
  dialog.append(div('pg-project-form',h('p','pg-project-hint',message('project.savePrompt',{name})),
    div('pg-project-form-actions',action('common.cancel',''),action('project.discard','discard'),action('common.save','save','primary'))))
  return new Promise(resolve=>{
    dialog.addEventListener('close',()=>resolve(dialog.returnValue))
    dialog.showModal()
  })
}

export function saveAs(name,submit,errorMessage=''){
  const dialog=projectModal('Save project as','Save','project.saveAs')
  const form=attr(h('form','pg-project-form'),{autocomplete:'off'})
  const field=attr(h('input','pg-field-input'),{type:'text',maxlength:80,required:true,spellcheck:false})
  messageAttribute(field,'aria-label','project.fileName')
  const error=attr(div('pg-project-error',errorMessage),{role:'alert'})
  const path=h('p','pg-project-hint')
  const save=messageButton('common.save',null,'Save','pg-btn primary')
  const cancel=messageButton('common.cancel',()=>dialog.close(),'','pg-btn')
  save.type='submit'
  field.value=name
  const basename=()=>field.value.trim().replace(/\.humanoit$/i,'').trim()
  field.oninput=()=>{
    const filename=basename()
    if(projectStore.folder)path.textContent=projectStore.folder+(filename||'Untitled')+'.humanoit'
    else setMessage(path,'project.saveDestination')
    save.disabled=!filename||projectStore.connected===false
  }
  field.oninput()
  const folder=folderControls(dialog,error,field.oninput)
  if(folder)form.append(folder)
  form.append(h('label','pg-project-field',span('',message('project.fileName')),field),path,error,div('pg-project-form-actions',cancel,save))
  dialog.append(form)
  form.onsubmit=async event=>{
    event.preventDefault()
    if(save.disabled)return
    form.inert=true;save.disabled=true
    dialog.querySelector('.pg-modal-close').disabled=true
    error.textContent=''
    try{
      await submit(basename())
      dialog.close('saved')
    }catch(e){
      error.textContent=e.message
      form.inert=false;field.oninput()
      dialog.querySelector('.pg-modal-close').disabled=false
      field.focus()
    }
  }
  dialog.oncancel=e=>{if(form.inert)e.preventDefault()}
  return new Promise(resolve=>{
    dialog.addEventListener('close',()=>resolve(dialog.returnValue==='saved'))
    dialog.showModal()
    field.select()
  })
}

export function launcher({closed=false,open}){
  const create=()=>open({fresh:true})
  async function importFile(){
    const external=await readFile('.humanoit,.ultrahuman,.forma,.zip,.json')
    return external&&open({external})
  }
  const dialog=messageAttribute(h('dialog','pg-project-launcher'),'aria-label','project.launcher')
  const title=span('pg-welcome-main-title')
  const body=div('pg-welcome-main-body')
  const input=attr(h('input'),{type:'text',autocomplete:'off',placeholder:'Search projects…','aria-label':'Search projects'})
  messageAttribute(input,'placeholder','project.searchPlaceholder')
  messageAttribute(input,'aria-label','project.search')
  const clear=messageTool('X','common.clearSearch',()=>{input.value='';render();input.focus()},'pg-welcome-clear')
  const search=h('label','pg-welcome-search',icon('Search'),input,clear)
  let source='recent',projects=[],request=0
  const error=attr(div('pg-project-error'),{role:'alert'})
  const status=span('',message('project.local'))
  const panel=div('pg-welcome-panel')
  const close=()=>{if(!closed&&!panel.inert)dialog.close()}
  async function run(action){
    if(panel.inert)return
    panel.inert=true
    error.textContent=''
    const previous=source==='folder'?'project.externalCopies':'project.local'
    setMessage(status,'project.opening')
    try{
      if(await action())dialog.close()
    }catch(e){error.textContent=e.message}
    finally{
      setMessage(status,previous)
      panel.inert=false
    }
  }
  function start(label,description,ic,action,accent=false){
    const arrow=icon('ChevronRight')
    arrow.classList.add('pg-welcome-start-chevron')
    const el=h('button','pg-welcome-start-btn',span('pg-welcome-start-icon'+(accent?' accent':''),icon(ic)),
      span('pg-welcome-start-copy',span('pg-welcome-start-title',message(label)),span('pg-welcome-start-desc',message(description))),arrow)
    messageAttribute(el,'aria-label',label)
    el.onclick=action
    return el
  }
  const importLabel=projectStore.choose?'project.importFolder':'project.openFolder'
  const views={
    recent:['project.recent','Clock'],
    templates:['project.templates','Image'],
    browser:['project.browser','Library'],
    folder:[importLabel,'FolderOpen']
  }
  const recent=start('project.recent','project.recentDescription','Clock',()=>refresh('recent'))
  const templates=start('project.templates','project.templatesDescription','Image',()=>refresh('templates'))
  const directory=start(importLabel,'project.folderDescription','FolderOpen',()=>refresh('folder'))
  const library=messageButton('project.browser',()=>refresh('browser'),'Library','link')
  const actions={recent,templates,browser:library,folder:directory}
  const aside=h('aside','pg-welcome-aside',
    div('pg-welcome-brand',attr(h('img'),{src:'./humanoit.png',alt:'',width:44,height:44}),
      span('pg-welcome-brand-text',span('pg-welcome-brand-name','Humanoit'),span('pg-welcome-brand-sub',message('editor.character')))),
    messageButton('editor.about',showAbout,'Info','link about-link'),
    div('pg-welcome-start',span('pg-welcome-section-label',message('project.start')),
      start('project.new','project.newDescription','FilePlus2',()=>run(create),true),
      directory,templates,recent),
    languageControl(),
    div('pg-welcome-more',messageButton('project.import',()=>run(importFile),'FileUp','link'),library),
    div('pg-welcome-foot',span('pg-welcome-foot-dot'),status))
  const folder=folderControls(dialog,error,()=>{
    // A folder change invalidates every displayed file before the next
    // listing has finished, including same-named projects in another folder.
    projects=[]
    body.replaceChildren()
    refresh('recent')
  })
  panel.append(aside,div('pg-welcome-main',div('pg-welcome-main-head',title,search,
    messageTool('RefreshCw','project.refresh',()=>refresh(source)),!closed&&messageTool('X','common.closeDialog',close)),folder,error,body))
  dialog.append(panel)
  document.body.append(dialog)
  dialog.oncancel=e=>{if(closed||panel.inert)e.preventDefault()}
  dialog.onclose=()=>dialog.remove()
  dialog.onclick=e=>{if(e.target===dialog)close()}
  function render(){
    const query=input.value.trim().toLowerCase()
    clear.hidden=!input.value
    const list=h('ul','pg-welcome-project-list')
    let selected
    for(const row of projects){
      const path=row.path
      if(!row.name.toLowerCase().includes(query)&&!path.toLowerCase().includes(query))continue
      const time=row.updated&&new Date(row.updated).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
      const entry=attr(h('button','pg-welcome-project-row',projectIcon(row),
        span('pg-welcome-project-copy',span('pg-welcome-project-name',row.name),span('pg-welcome-project-path',path)),
        span('pg-welcome-project-open',message('common.open'),icon('ChevronRight'))),{title:time?path+' · '+time:path})
      entry.onclick=()=>run(()=>open(row))
      const select=()=>{selected?.classList.remove('selected');selected=entry;entry.classList.add('selected')}
      entry.onmouseenter=entry.onfocus=select
      if(!selected)select()
      list.append(h('li','',entry))
    }
    if(!projects.length)body.replaceChildren(div('pg-welcome-empty',span('pg-welcome-empty-icon',icon('FolderOpen')),
      span('pg-welcome-empty-title',message(source==='browser'?'project.noBrowser':source==='folder'?'project.noFolder':'project.empty')),
      span('pg-welcome-empty-desc',message(source==='folder'?'project.folderHint':source==='browser'?'project.browserHint':'project.emptyHint'))))
    else if(!selected)body.replaceChildren(div('pg-welcome-nomatch',icon('Search'),message('project.noMatch'),
      messageButton('common.clearSearch',()=>clear.click(),'','pg-btn')))
    else body.replaceChildren(list)
  }
  input.oninput=render
  input.onkeydown=e=>{
    const first=body.querySelector('.pg-welcome-project-row')
    if(e.key==='ArrowDown')first?.focus()
    if(e.key==='Enter')first?.click()
  }
  body.onkeydown=e=>{
    if(!['ArrowDown','ArrowUp'].includes(e.key))return
    e.preventDefault()
    const row=e.target.closest('li')
    const next=e.key==='ArrowDown'?row?.nextElementSibling:row?.previousElementSibling
    next?.firstElementChild.focus()
  }
  async function refresh(next){
    const ticket=++request
    error.textContent=''
    try{
      const rows=next==='folder'?await chooseFolder():await catalog(next)
      if(ticket!==request||!rows)return
      source=next
      projects=rows
      if(folder)folder.hidden=source!=='recent'
      for(const [key,action] of Object.entries(actions))action.setAttribute('aria-pressed',String(source===key))
      input.value='';input.disabled=!projects.length
      const [label,ic]=views[source]
      title.replaceChildren(icon(ic),message(label),span('pg-welcome-count',projects.length))
      setMessage(status,source==='folder'?'project.externalCopies':'project.local')
      body.scrollTop=0
      render()
      if(!input.disabled&&!matchMedia('(pointer: coarse)').matches)input.focus()
    }catch(e){
      if(ticket===request&&e.name!=='AbortError')error.textContent=e.message
    }
  }
  dialog.showModal()
  refresh('recent')
}
