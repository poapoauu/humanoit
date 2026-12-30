import {attr,button,div,h,icon,info,span} from '../ui.js'
import {integrationPages} from '../api-keys.js'
import {settingsSession} from './session.js'
import {settingsPages} from './pages.js'
import {web} from '../../platform/host.js'
import {languageChanges} from '../../i18n/index.js'
import './settings.css'

import {languageControl,message,messageAttribute,messageButton,setMessage} from '../../i18n/dom.js'

export function settingsDialog(ctx,start='editor'){
  const dock=ctx.inspector.selection?.undockSettings?.()
  const session=settingsSession(ctx)
  if(dock)for(const [key,value] of Object.entries(dock.changes))session.change(key,value)
  const integrations=integrationPages(changed)
  const groups=settingsPages(ctx,session,integrations,changed)
  const pages=groups.flatMap(g=>g.pages)
  const {dialog,main,close}=ctx.modal('Settings',{cls:'settings-window',
    onDismiss(){integrations.clear();session.cancel();dock?.restore()}})
  dialog.addEventListener('close',()=>pages.forEach(page=>page.dispose?.()),{once:true})
  const dismiss=dialog.querySelector('.modal-top button')
  messageAttribute(dismiss,'aria-label','common.closeDialog')
  messageAttribute(dismiss,'title','common.closeDialog')
  dialog.querySelector('h2').replaceChildren(icon('Settings'),message('settings.title'))
  messageAttribute(dialog,'aria-label','settings.title')
  const search=attr(h('input'),{type:'search',autocomplete:'off',spellcheck:false})
  messageAttribute(search,'placeholder','settings.search')
  messageAttribute(search,'aria-label','settings.search')
  const tree=messageAttribute(h('nav','settings-tree'),'aria-label','settings.categories')
  const rail=div('settings-rail',div('search',icon('Search'),search),languageControl(),tree)
  const content=div('settings-content')
  const empty=div('settings-empty',icon('Search'),h('h3','',message('settings.noMatch')),
    messageButton('common.clearSearch',()=>{resetSearch();search.focus()},'','secondary'))
  const status=attr(span('settings-message'),{role:'status'})
  const save=messageButton('common.save',submit,'Save','primary')
  const cancel=messageButton('common.cancel',close,'','secondary')
  const footer=div('settings-footer',status,cancel,save)
  let selected=pages.find(p=>p.id===start)||pages[0],busy=false
  const groupKeys={General:'settings.general',Viewport:'editor.viewport',Export:'export.title',Integrations:'settings.integrations'}
  const pageKeys={editor:'settings.editor',ranges:'settings.ranges',capture:'settings.capture',overlays:'settings.overlays',camera:'settings.camera',studio:'settings.studio',playback:'settings.playback',textures:'settings.textures',packages:'settings.packs',companion:'settings.companion',mcp:'mcp.title'}
  for(const group of groups){
    const list=div('settings-list')
    const head=messageButton(groupKeys[group.title],()=>{
      group.collapsed=!list.hidden
      expand(group,!group.collapsed)
    },group.icon,'settings-group')
    head.append(icon('ChevronDown'))
    group.head=head
    group.list=list
    tree.append(head,list)
    for(const page of group.pages){
      page.group=group
      const key=pageKeys[page.id]
      page.control=key?messageButton(key,()=>show(page),'','settings-item'):button(page.title,()=>show(page),'','settings-item')
      list.append(page.control)
      page.index=[group.title,page.title,page.aliases,page.content.textContent,
        ...Array.from(page.content.querySelectorAll('[aria-label]'),el=>el.getAttribute('aria-label'))].join(' ').toLowerCase()
      const scope=page.scope||message(page.scopeKey||(page.project?'settings.project':page.account?'settings.account':'settings.browser'))
      const note=page.project?message('settings.projectNote'):
        page.account?message('settings.accountNote'):null
      page.panel=attr(h('section','settings-page',
        div('settings-heading',h('h2','',key?message(key):page.title),span('settings-scope',icon(page.project?'Folder':page.account?'LockKeyhole':'Monitor'),scope)),
        note&&info(note),page.content),{'aria-label':page.title})
      if(key)messageAttribute(page.panel,'aria-label',key)
      content.append(page.panel)
    }
  }
  content.append(empty)
  main.append(rail,content,footer)
  function expand(group,open){
    group.head.setAttribute('aria-expanded',String(open))
    group.list.hidden=!open
  }
  function show(target){
    empty.hidden=!!target
    for(const page of pages){
      const active=page===target
      page.panel.hidden=!active
      if(active)page.control.setAttribute('aria-current','page')
      else page.control.removeAttribute('aria-current')
    }
    if(!target)return
    selected=target
    expand(target.group,true)
    target.control.scrollIntoView({block:'nearest'})
    target.load?.()
  }
  function filter(){
    const words=search.value.trim().toLowerCase().split(/\s+/)
    for(const group of groups){
      for(const page of group.pages)page.control.hidden=!words.every(w=>[page.index,group.head.textContent,page.control.textContent,page.content.textContent].join(' ').toLowerCase().includes(w))
      group.head.hidden=group.pages.every(p=>p.control.hidden)
      expand(group,!group.head.hidden&&(!!search.value||!group.collapsed))
    }
    show(selected.control.hidden?pages.find(p=>!p.control.hidden):selected)
  }
  function resetSearch(){search.value='';filter()}
  const refreshSearch=()=>{if(search.value)filter()}
  languageChanges.addEventListener('change',refreshSearch)
  dialog.addEventListener('close',()=>languageChanges.removeEventListener('change',refreshSearch),{once:true})
  search.oninput=filter
  search.onkeydown=e=>{
    if(e.key==='Escape'&&search.value){e.preventDefault();resetSearch()}
    if(e.key==='Enter'||e.key==='ArrowDown'){
      e.preventDefault()
      if(!empty.hidden)return
      if(e.key==='ArrowDown')selected.control.focus()
      else selected.panel.querySelector('button:not(:disabled),input:not(:disabled),select')?.focus()
    }
  }
  tree.onkeydown=e=>{
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return
    e.preventDefault()
    const items=[...tree.querySelectorAll('button')].filter(b=>!b.closest('[hidden]'))
    const i=items.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)
    items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+items.length)%items.length].focus()
  }
  function changed(){
    let dirty=false
    for(const page of pages){
      const edited=page.dirty?.()??page.fields.some(session.dirty)
      page.control.classList.toggle('edited',edited)
      dirty||=edited
    }
    save.disabled=busy||!dirty
    status.classList.remove('error')
    if(dirty)setMessage(status,'settings.dirty')
    else status.textContent=''
  }
  function error(key){
    status.classList.add('error')
    setMessage(status,key)
  }
  function saving(value){
    busy=value
    dialog.setAttribute('aria-busy',String(value))
    rail.inert=content.inert=cancel.disabled=dismiss.disabled=save.disabled=value
    if(value)setMessage(status,'settings.saving')
    else changed()
  }
  async function submit(){
    if(busy)return
    // Commit numeric edits before checking dirty state, also for Cmd/Ctrl+S.
    if(document.activeElement?.matches('input'))document.activeElement.blur()
    changed()
    if(save.disabled)return
    const invalid=integrations.pages.find(p=>p.invalid())
    if(invalid){
      resetSearch()
      show(invalid)
      invalid.input.focus()
      return error('settings.invalidKey')
    }
    saving(true)
    try{
      await session.save(integrations.pages.some(p=>p.dirty())?integrations.save:null)
      dock?.restore()
      dialog.dispatchEvent(new Event('settings-saved'))
      dialog.close()
    }catch(e){
      saving(false)
      error(e.code==='integration-save'?(web?'keys.webSaveFailed':'keys.localSaveFailed'):'settings.saveFailed')
    }
  }
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close()})
  dialog.onkeydown=e=>{
    e.stopPropagation()
    if((e.metaKey||e.ctrlKey)&&['s','f'].includes(e.key.toLowerCase())){
      e.preventDefault()
      if(e.key.toLowerCase()==='s')submit()
      else{search.focus();search.select()}
    }
  }
  content.oninput=e=>{
    if(e.target.closest('.camera-box'))save.disabled=false
  }
  for(const p of integrations.pages)p.content.onkeydown=e=>{if(e.key==='Enter'&&e.target.type==='password'){e.preventDefault();submit()}}
  filter()
  changed()
  search.focus({preventScroll:true})
  return dialog
}
