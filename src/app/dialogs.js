import {message,messageAttribute} from '../i18n/dom.js'
import {t} from '../i18n/index.js'
import {showAbout} from './about.js'
import {settingsDialog} from './settings/dialog.js'
import {legacyDraft,assemblyIncludesProject,projectTypes} from './storage.js'
import {applyStyle,readHairFile} from '../hair-studio/library.js'
import {hairstyleLimit} from '../platform/hairstyles.js'
import {isRigged} from '../rig/schema.js'
import {$,all,div,h,span,attr,icon,button,tool,select,info,titleRow,download,slug,readFile} from './ui.js'
import {engines,faceSettings} from './models.js'
import {stateFor} from './runtime.js'
import {sharedKey,draftKey,parseFace,applyFace,faceDocument} from '../precision/document.js'

import {presetChoices} from './preset-parts.js'
let popup
export function dismiss(){
  if(popup){popup.remove();popup=null}
}
function menu(anchor,choices){
  dismiss()
  const box=attr(div('popover'),{role:'menu'})
  const rect=anchor.getBoundingClientRect()
  const el=[]
  for(const item of choices){
    if(!item){box.append(h('hr'));continue}
    const [name,ic,fn,key,cls]=item
    const b=attr(button(name,()=>{dismiss();fn()},ic,'option '+(cls||'')),{role:'menuitem'})
    if(key)b.append(h('kbd','',key))
    el.push(b);box.append(b)
  }
  popup=box;document.body.append(box)
  box.style.left=Math.max(8,Math.min(rect.left,window.innerWidth-box.offsetWidth-8))+'px'
  box.style.top=Math.max(8,Math.min(rect.bottom+6,window.innerHeight-box.offsetHeight-10))+'px'
  box.onkeydown=e=>{
    if(e.key==='Escape'){e.stopPropagation();dismiss();anchor.focus()}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();el[(el.indexOf(document.activeElement)+(e.key==='ArrowUp'?-1:1)+el.length)%el.length].focus()
    }
  }
  el[0]?.focus({preventScroll:true})
}
function modal(title,opts={}){
  dismiss()
  const dialog=attr(h('dialog','window '+(opts.cls||'')),{'aria-label':title})
  const close=()=>{
    opts.onDismiss?.()
    dialog.close()
  }
  const head=div('modal-top',h('h2','',title),tool('X','Close dialog',close))
  const main=div('modal-main')
  dialog.append(head,main)
  document.body.append(dialog)
  dialog.addEventListener('close',()=>dialog.remove())
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog||dialog.getAttribute('aria-busy')==='true')return
    const {x,y,width,height}=dialog.getBoundingClientRect()
    if(e.clientX<x||e.clientX>x+width||e.clientY<y||e.clientY>y+height)close()
  })
  dialog.showModal()
  return {dialog,main,close}
}
function action(name,description,ico,go){
  return hAction()
  function hAction(){
    const el=h('button','action-row',span('action-icon',icon(ico,19)),span('action-text',h('b','',name),span('',description)),icon('ChevronRight',15))
    el.onclick=go
    return el
  }
}
export function bindDialogs(ctx){
  ctx.showMenu=menu
  ctx.modal=modal
  ctx.importAny=async file=>{
    const state=ctx.s
    file??=await readFile(projectTypes+',.json,.dna,.body,.face,.bin,.zip,.glb,.obj,.hair')
    if(!file)return
    if(/\.hair$/i.test(file.name)){
      if(ctx.loading||state!==ctx.s)return
      if($('dialog.pg-project-launcher[open]'))return ctx.notify('Open a character before importing a hairstyle.',true)
      if(state.engine!=='epic')return ctx.notify('Switch to the MetaHuman body to apply a hairstyle.')
      if(ctx.hairPreview)return ctx.notify('Apply or leave the hairstyle preview before importing a style.')
      if(file.size>hairstyleLimit(false))return ctx.notify('Choose a hairstyle under 130 MB',true)
      // Keep parsing and attachment storage inside the library's undoable task.
      return applyStyle(ctx,{load:()=>readHairFile(file)})
    }
    if(/\.glb$/i.test(file.name)&&file.size>128e6&&ctx.s.engine==='epic')return ctx.customMesh(file)
    if(file.size>256e6)return ctx.notify('Choose a file under 256 MB',true)
    if(/\.obj$/i.test(file.name))return ctx.conformMesh(file)
    if(/\.glb$/i.test(file.name))return ctx.chooseGarment(file)
    return ctx.importDocument(file)
  }
  ctx.customMesh=async (file,example=false)=>{
    const {customDialog}=await import('./custom-dialog.js')
    return customDialog(ctx,modal,file,example)
  }
  ctx.conformMesh=async file=>{
    const {conformDialog}=await import('./conform-dialog.js')
    return conformDialog(ctx,modal,file)
  }
  ctx.menu=anchor=>menu(anchor,[
    [message('project.new'),'FilePlus2',()=>ctx.files.fresh()],
    [message('project.open'),'FolderOpen',()=>ctx.files.show(),'⌘O'],
    [message('project.import'),'FileUp',()=>ctx.importAny()],
    ...(ctx.s.engine==='epic'?[[message('project.conformMesh'),'Scan',()=>ctx.conformMesh()],[message('project.customMesh'),'ScanLine',()=>ctx.customMesh()]]:[]),
    null,
    [message('project.rename'),'FileText',()=>ctx.renameProject()],
    [message('project.save'),'Save',()=>ctx.files.save(),'⌘S'],
    [message('project.saveAsMenu'),'Copy',()=>ctx.files.save(true),'⇧⌘S'],
    [message('project.download'),'FileDown',()=>ctx.downloadProject()],
    [message('project.close'),'X',()=>ctx.files.close()],
    ...(legacyDraft()?[[message('project.recoverDraft'),'History',()=>ctx.recoverDraft()]]:[]),
    null,
    [message('settings.title'),'Settings',()=>ctx.preferences(),'⌘,'],
    [message('project.changeEngine'),'SwitchCamera',()=>ctx.changeEngine()],
    [message('project.shortcuts'),'CircleHelp',()=>ctx.help(),'?'],
    [message('editor.about'),'Info',showAbout]
  ])
  ctx.presetMenu=(anchor,id)=>menu(anchor,[
    ['Open preset','FolderOpen',()=>ctx.loadCard(id)],
    ...presetChoices(ctx,id),
    ...(ctx.s.preset!==id?[null,['Compare','Columns2',()=>ctx.compare(id)]]:[])
  ])
  ctx.savedMenu=(anchor,item)=>menu(anchor,[
    ['Open','FolderOpen',()=>ctx.loadCard(item.id,item)],
    ...presetChoices(ctx,item.id,item),
    ['Download','Download',()=>ctx.downloadProject(item.state)],
    null,['Delete saved copy','Trash2',()=>{
      const {main,close}=modal('Delete saved copy?')
      main.append(info('Your current draft stays open. The saved copy of “'+item.state.name+'” will be removed from this browser.'),
        div('modal-bottom',button('Cancel',close,'','secondary'),button('Delete copy',()=>{close();ctx.deleteSaved(item)},'Trash2','primary danger')))
    },'','danger']
  ])
  ctx.preferences=page=>settingsDialog(ctx,page)
  ctx.help=()=>{
    const {main}=modal('Using Humanoit Editor')
    const table=div('key-list')
    for(const [action,key] of [['Pan','Drag the preview'],['Orbit','Drag the gizmo or Alt + drag'],['Zoom','Wheel / pinch'],['Axis gizmo','Click an axis to snap'],['Axis views','1 Front · 3 Side · 7 Top'],['Opposite view','Shift + 1 / 3 / 7'],['Switch projection','5'],['Frame body','F'],['Find controls','I · Hover or tap the model · Esc to exit'],['Turntable','Space'],['Maximize viewport','Tab'],['Edit landmark depth','Shift + drag'],['Pin a sculpt point','Alt + click'],['Adjust a value','Drag · Shift for fine control'],['Enter a value','Click the number'],['Reset one slider','Click ↺ or double-click its label'],['Reset a section','Reset Body, Face, etc.'],['Reset all edits','Reset all · Undo to reverse'],['Undo & redo','⌘Z  ·  ⇧⌘Z'],[message('project.save'),'⌘S'],[message('project.saveAsMenu'),'⇧⌘S'],[message('project.open'),'⌘O'],[message('settings.title'),'⌘,']])
      table.append(div('line',span('',action),h('kbd','',key)))
    main.append(table,info('Body parameters are targets. Pinning keeps a target active while you edit other dimensions. The fit can differ from its target. Use Settings → Body ranges to extend target limits.'),
      info('Save sets the reset point for all sliders. Until your first save, Reset uses the starting point. Save as creates a separate file in ~/Humanoit/Projects.'),
      info('Turn off Show clothing for a plain one-piece in Studio. Select Clay for a monochrome model. Your outfit stays saved. Use Open project to find workspace files and browser saves.'))
  }
  ctx.changeEngine=()=>{
    const {main,close}=modal('Choose a body engine')
    for(const [key,name] of Object.entries(engines))main.append(action(name,key==='epic'?'MetaHuman body, face, rig and wardrobe':'Momentum parametric body and pose preview',key==='epic'?'UserRound':'PersonStanding',async()=>{
      close()
      if(key!==ctx.s.engine)ctx.task('Preparing model…',()=>ctx.replace(stateFor(undefined,key),{newProject:true,tab:'Body',sub:'Params'}))
    }))
    main.append(info('Changing engines opens a new project. Undo to return to this one.'))
  }
  ctx.importPrecision=async json=>{
    if(ctx.s.engine!=='epic')throw Error('Open a MetaHuman body first.')
    await ctx.body.head.enableCreator()
    const doc=parseFace(json,ctx.body.head)
    const state=ctx.snapshot()
    applyFace(state,doc);state.head={...faceSettings(),...state.head}
    delete state.attachments.face
    await ctx.replace(state,{tab:'Face',sub:'Precision'})
    ctx.notify('Applied '+doc.name)
  }
  ctx.faceFiles=()=>{
    const {main,close}=modal('Face files')
    main.append(action('Import face','Open a .face or .face.json file on this character','FileUp',()=>{close();ctx.importAny()}))
    for(const [label,key] of [['Saved face',sharedKey],['Face draft',draftKey]]){
      let doc
      try{doc=JSON.parse(localStorage.getItem(key))}catch{}
      if(doc?.head)main.append(action(label,doc.name,'ScanFace',()=>{close();ctx.task('Applying face…',()=>ctx.importPrecision(doc))}))
    }
    main.append(action('Download face','Editable precision points, shape and color','Download',()=>{
      close();download(JSON.stringify(faceDocument(ctx.s.head,ctx.s.look,ctx.s.name),null,2),slug(ctx.s.name)+'.face.json','application/json')
    }))
    main.append(info('Face edits are saved with the character. Use Import to load a .face.json file.'))
  }
  ctx.chooseGarment=(file,slot='outer')=>{
    const {main,close}=modal('Fit a garment')
    let fit='auto'
    main.append(info(file.name),
      ctx.s.engine==='epic'?div('scan-import-links',
        button('Fit a custom character',()=>{close();ctx.customMesh(file)},'ScanLine','link'),
        button('Conform a template',()=>{close();ctx.conformMesh(file)},'Scan','link')):div(''),
      div('stack',
      titleRow('Layer'),select('Garment layer',{outer:'Outer layer',bottom:'Bottom',head:'Headwear'},slot,v=>slot=v),
      titleRow('Fit'),select('Garment fit',{auto:'Fit to region',anchor:'Aligned with template'},fit,v=>fit=v),
      info('Use an embedded GLB. Already aligned meshes should match the neutral A-pose in metres.')),
      div('modal-bottom',button('Cancel',close,'','secondary'),button('Fit garment',()=>{close();ctx.addGarment(slot,file,fit)},'Shirt','primary')))
  }
  ctx.exportMenu=()=>{
    if(ctx.hairPreview)return ctx.notify(t('export.hairPreview'))
    const name=ctx.s.name
    const {dialog,main,close}=modal(t('export.for',{name}),{cls:'export-window'})
    dialog.querySelector('h2').replaceChildren(message('export.for',{name}))
    messageAttribute(dialog,'aria-label','export.for',{name})
    const save=(name,description,ico,fn)=>main.append(action(name,description,ico,()=>{close();fn()}))
    const send=kind=>()=>ctx.task(t('export.preparing'),async()=>{
      const {exportAsset}=await import('./export.js')
      await exportAsset(ctx,kind)
    })
    const size=button(ctx.resolution+' px',()=>{
      ctx.preferences('textures').addEventListener('settings-saved',updateSize)
    },'Settings','secondary')
    const updateSize=()=>size.lastChild.textContent=ctx.resolution+' px'
    messageAttribute(size,'aria-label','export.textureSettings')
    main.append(div('line atlas',span('',message('export.textureSize')),size))
    save(message('export.project'),message('export.projectHint'),'FileBox',()=>ctx.downloadProject())
    save(message('export.rigged'),message('export.riggedHint'),'PersonStanding',send('glb'))
    if(ctx.s.engine==='epic'){
      if(isRigged(ctx.s))save(message('export.animation'),message('export.animationHint'),'Bone',send('animation'))
      else save(message('export.buildRig'),message('export.buildRigHint'),'Bone',()=>ctx.switchTab('Pose',true,'Rigging'))
    }
    save(message('export.surface'),message('export.surfaceHint'),'Box',send('obj'))
    if(ctx.clothing?.instances().length)main.append(info(message('export.wardrobeNote')))
    if(ctx.s.engine==='epic'){
      main.append(titleRow(message('export.creator')))
      save(message('export.body'),message('export.bodyHint'),'Ruler',send('bodyState'))
      save(message('export.face'),message('export.faceHint'),'ScanFace',send('faceState'))
      main.append(info(message('export.importHint')))
      main.append(titleRow(message('export.assembly')))
      save(message('export.templates'),message('export.templatesHint'),'Scan',send('templates'))
      save(message('export.localAssembly'),assemblyIncludesProject(ctx.s)?
        message('export.localWithProject'):
        message('export.localWithoutProject'),
        'Archive',send('assembly'))
    }
    if(ctx.s.engine==='epic'){
      main.append(titleRow(message('settings.textures')))
      save(message('export.maps'),message('export.mapsHint'),'Layers',send('maps'))
      save(message('export.faceMaps'),message('export.faceMapsHint'),'ScanFace',send('faceMaps'))
    }
    main.append(titleRow(message('export.reference')))
    if(ctx.s.engine==='epic')save(message('export.editableFace'),message('export.editableFaceHint'),'FileJson2',()=>{
      download(JSON.stringify(faceDocument(ctx.s.head,ctx.s.look,ctx.s.name),null,2),slug(ctx.s.name)+'.face.json','application/json')
    })
    save(message('export.measurements'),message('export.measurementsHint'),'FileSpreadsheet',send('csv'))
    save(message('export.viewportImage'),message('export.viewportImageHint'),'Camera',()=>ctx.capture())
    main.append(info(message('export.projectNote')))
  }
  ctx.events=()=>{
    window.addEventListener('pointerdown',e=>{if(popup&&!popup.contains(e.target))dismiss()},true)
    window.addEventListener('resize',dismiss)
    window.addEventListener('keydown',e=>{
      const cmd=e.ctrlKey||e.metaKey,k=e.key.toLowerCase()
      if(ctx.loading||$('dialog[open],.pg-floating-panel:popover-open')){
        if(cmd&&(k==='s'||k==='o'))e.preventDefault()
        return
      }
      if(cmd&&k===','){e.preventDefault();ctx.preferences();return}
      const editing=e.target.matches('input,textarea,select,[contenteditable]')
      if(cmd&&(k==='s'||k==='o')){
        e.preventDefault()
        if(editing)e.target.blur()
        dismiss()
        if(k==='s')ctx.files.save(e.shiftKey)
        else ctx.files.show()
        return
      }
      if(!popup&&!cmd&&ctx.dom.preview.shortcut(e))return
      if(editing&&!e.target.matches('input[type=range]'))return
      if(cmd&&(k==='z'||k==='y')){e.preventDefault();ctx.travel(e.shiftKey||k==='y'?1:-1);return}
      if(editing||cmd||e.altKey||e.repeat)return
      if(k==='escape'){
        if(popup){dismiss();return}
        if(ctx.motion.active||ctx.motion.loading){ctx.motion.cancelPreview();return}
        if(ctx.adding){ctx.adding=false;ctx.panel(true);return}
        if(ctx.dom.root.classList.contains('maximized'))ctx.maximize()
        else if(ctx.dom.root.matches('.open-gallery,.open-inspector'))ctx.drawer(null)
        else if(ctx.inspector.selection)ctx.inspector.select(null)
      }else if(k==='?')ctx.help()
    })
    window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()})
    window.addEventListener('drop',e=>{
      if(!e.dataTransfer.files.length)return
      e.preventDefault()
      if(!$('dialog[open]'))ctx.importAny(e.dataTransfer.files[0])
    })
  }
}
