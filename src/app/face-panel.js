import {message,messageAttribute,messageButton,setMessage} from '../i18n/dom.js'
import {neckFitControls} from '../survey/neck.js'
import tables from '../epic/tables.js'
import {atlasKey} from '../../services/package-catalog.mjs'
import {nativePack} from '../platform/packages.js'
import {web} from '../platform/host.js'
import {faceMeasurement} from './selection-properties.js'
import {faceLibrary} from "./face-library.js"
import {pairedButton} from './dual-blend.js'
import {alignNeck,blendSources,latestSources,commitBlend,setBlendMode,setFaceBlend,hasLocal,removeBlendStep} from '../head/operations.js'
import {restoreKeys} from './reset.js'
import {featurePanel,lashPanel} from './dental-panel.js'
import {faceBalance} from '../precision/balance/panel.js'
import {anatomy} from '../head/anatomy.js'
import {readStroke,resetStroke} from '../head/strokes.js'
import {gazePad,setGaze} from './gaze.js'
import {pickBrowMotion} from './auto-align/fit-brow-motion.js'
import {ocularControls} from '../head/ocular.js'
import {blendPad} from './blend.js'
import {anatomyRows,precisionPanel,startPrecision,selectPrecision,regionPresets} from './precision-panel.js'
import {h,div,span,button,tool,choose,toggle,select,row,titleRow,info,slider,section,component,groupBy,fmt,clamp,pressed,attr} from './ui.js'
import {allPresets} from '../head/catalog.js'
import {faceSelect} from './face-select.js'
import {faceSettings} from './models.js'
import {t} from '../i18n/index.js'

const dimensions=['Horizontal','Vertical','Depth']
const axes=['Pitch','Yaw','Roll']
// Older studio documents can still contain values outside the UI.
const scaleControl={id:'scale',label:'Head scale',min:.8,max:1.3,step:.01,default:1,unit:'×'}
const faceDelta={id:'detailScale',label:'Global delta',min:0,max:1,step:.01,default:1}
const labelFor=v=>v.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ')
const shape=s=>s.head
const localized=(key,options={})=>({...options,labelKey:key,localizeLabel:true})
const faceField=(key,options)=>localized('faceEdit.'+key,options)
const faceSection=(ctx,name,key,children,open=false,values)=>section(ctx,name,children,open,null,'',message('faceEdit.'+key,values))
function markerName(marker){
  const region=marker.region.replace(/_[LR]$/,'')
  const key='faceMarker.region.'+region
  const regionName=t(key)
  const name=marker.feature!=null?t('faceMarker.point.'+marker.feature):
    marker.side!=null?(regionName===key?region:regionName)+' '+marker.vertex:regionName
  if(name===key)return marker.label
  const side=marker.side??marker.id.match(/_([LR])$/)?.[1]
  return side?t('faceMarker.side.'+side,{name}):name
}
function localizeMarkers(select,markers){
  const byId=new Map(markers.map(marker=>[marker.id,marker]))
  for(const option of select.options){
    const marker=byId.get(option.value)
    if(marker)setMessage(option,'control.accessibleName',()=>({name:markerName(marker)}))
  }
}

export function headPanel(ctx){
  const head=ctx.body.head
  if(!head)return info(message('face.creatorRequired'))
  const set=(key,value,refresh=true)=>ctx.edit(s=>s.head[key]=value,'commit',{panel:refresh})
  const creatorHead=(open=false)=>faceSection(ctx,'Head parameters','headParameters',[
    component(ctx,faceDelta,shape,faceField('detailScale',{ends:true})),
    component(ctx,scaleControl,shape,faceField('scale',{ends:true,inspect:true})),
    messageButton('face.resetHead',()=>ctx.edit(s=>{
      // Reset replaces the identity and clears from-body residuals.
      // The evaluator, landmark layout and current expression stay in place.
      const old=s.head
      s.head=faceSettings('neutral',old)
      for(const k of ['detailScale','hfVariant','hfStrength','hfRegions','hfIterations','symmetry','added','removed','pins',
        'pairedLayout','markerSize','markerSpeed','bounds','hideDuringDrag','regularization','threshold','stabilize'])
        if(Object.hasOwn(old,k))s.head[k]=old[k]
      delete s.attachments.face
    },'commit',{panel:true}),'RotateCcw','secondary fill','face.resetHeadHint'),
    messageButton('face.alignNeck',async()=>{
      if(!head.direct)await ctx.task(t('face.preparingNeck'),()=>head.enableCreator())
      if(head.direct)ctx.edit(s=>alignNeck(s.head,ctx.pending.s.head),'commit',{panel:true})
    },'Link2','secondary fill','face.alignNeckHint')
  ],open)
  const manipulators=()=>faceSection(ctx,'Manipulators','manipulators',[
    component(ctx,{id:'markerSize',label:'Size',min:0,max:5,step:.05,default:1},shape,faceField('markerSize')),
    component(ctx,{id:'markerSpeed',label:'Speed',min:.01,max:1,step:.01,default:.2},shape,faceField('markerSpeed')),
    toggle(message('faceEdit.hideOthers'),ctx.s.head.hideDuringDrag!==false,v=>set('hideDuringDrag',v))
  ])
  const sym=()=>toggle(message('blend.symmetry'),ctx.s.head.symmetry,v=>set('symmetry',v))
  const all={...head.presets,...head.nativePresets}
  if(ctx.s.head.preset?.startsWith('dna:'))all[ctx.s.head.preset]={label:ctx.s.attachments.face?.name||'Imported identity'}
  const grouped=(list,fn,limit=2)=>Object.entries(groupBy(list)).map(([group,controls],i)=>
    faceSection(ctx,group,'group.'+group,controls.map(fn),i<limit))
  if(ctx.sub==='Shape'||ctx.sub==='Precision'){
    const balance=ctx.balance??=faceBalance({
      rig:head,data:ctx.body,current:()=>ctx.s.head,
      look:()=>({...ctx.s.look,frame:-.5*(ctx.model?.values?.[28]??1.7)}),
      front:()=>ctx.dom.references.active?ctx.dom.references.showFaces('Front'):ctx.focus('head',false),
      paint:()=>ctx.dom.references.active?ctx.stage.render():ctx.guides.paint(),
      apply:head=>ctx.edit(s=>{s.head=head}),
      preview:proposal=>{
        // The pose evaluator shares vertex buffers across calls. Evaluate
        // the authored state again on release to restore those buffers.
        if(proposal)ctx.stage.update(ctx.fitIdentity(false,{...ctx.s,head:proposal}),ctx.s.look,false)
        else ctx.draw()
        ctx.guides.paint()
      }
    })
    ctx.watch(balance.refresh)
    const shapeEdit=(id,phase,write)=>ctx.edit(s=>{
      write(s)
      if(phase!=='drag')balance.follow(ctx.pending.s.head,id)
    },phase)
    const shapeRow=c=>{
      const initial=()=>allPresets[ctx.s.head.preset]?.values?.[c.id]??0
      return slider(ctx,c,()=>ctx.s.head.values[c.id]??initial(),(v,p)=>shapeEdit(c.id,p,s=>s.head.values[c.id]=v),{
        ...localized(c.group==='Eyes'?'eyeShape.'+c.id:'faceEdit.shape.'+c.id,
          {accessibleName:()=>t('expression.controlLabel',{
            group:c.group==='Eyes'?t('section.eyes'):t('faceEdit.group.'+c.group),
            control:t(c.group==='Eyes'?'eyeShape.'+c.id:'faceEdit.shape.'+c.id)
          })}),
        inspect:true,aria:c.group+' '+c.label,saved:s=>s.head.values[c.id]??allPresets[s.head.preset]?.values?.[c.id]??0,
        restore:base=>ctx.edit(s=>{
          if(base.head.preset===s.head.preset&&base.head.values[c.id]==null)delete s.head.values[c.id]
          else s.head.values[c.id]=base.head.values[c.id]??allPresets[base.head.preset]?.values?.[c.id]??0
        })})
    }
    if(ctx.sub==='Precision')return precisionPanel(ctx,balance,shapeEdit,shapeRow)
    if(ctx.tab==='Eyes'){
      const side=ctx.eyeSelection[0].toUpperCase()+ctx.eyeSelection.slice(1)
      const {apply,presets}=regionPresets(ctx,'Eyes',side)
      const localizeRow=(row,id,both=false)=>{
        const key='eyeShape.'+id
        const parts=()=>({group:t('section.eyes'),control:t(key)})
        const values=()=>({name:both?t('expression.controlLabel',parts()):t(key)})
        setMessage(row.querySelector('.param-label'),key)
        messageAttribute(row.querySelector('input[type=range]'),'aria-label',both?'expression.controlLabel':key,parts)
        messageAttribute(row.querySelector('input[type=number]'),'aria-label','expression.controlValue',values)
        for(const [selector,action] of [
          ['.pg-stepper-arrow:first-child','expression.controlDecrease'],
          ['.pg-stepper-arrow:last-child','expression.controlIncrease'],
          ['.reset-value','expression.controlReset']
        ]){
          const control=row.querySelector(selector)
          if(control){
            messageAttribute(control,'aria-label',action,values)
            messageAttribute(control,'title',action,values)
          }
        }
        return row
      }
      const rows=controls=>anatomyRows(ctx,controls,shapeEdit,side).map((row,i)=>localizeRow(row,controls[i].id))
      const both=head.controls.filter(c=>c.group==='Eyes').map(c=>localizeRow(shapeRow(c),c.id,true))
      return div('eye-shape',
        div('pad stack',titleRow(message('eyeShape.presets'),
          messageButton('eyeShape.defaultLids',()=>apply({}),'RotateCcw','link')),div('chip-grid',presets)),
        section(ctx,'Eyeballs',rows(ocularControls.slice(0,4)),true,null,'',message('eyeShape.eyeballs')),
        section(ctx,'Lids and folds',rows(ocularControls.slice(4)),true,null,'',message('eyeShape.lids')),
        section(ctx,'Eye shape · both sides',both,true,null,'',message('eyeShape.both')),
        lashPanel(ctx))
    }
    const neckRows=neckFitControls.map(control=>{
      const read=s=>s.head.neckFit?.[control.id]??0
      return slider(ctx,control,()=>read(ctx.s),(value,phase)=>ctx.edit(s=>{
        const fit=s.head.neckFit??={}
        if(value)fit[control.id]=value
        else delete fit[control.id]
        if(!Object.keys(fit).length)delete s.head.neckFit
      },phase,{neck:true}),faceField(control.id==='length'?'neckLength':'neckWidth',{saved:read}))
    })
    function changeHead(id){
      ctx.edit(s=>{s.head=faceSettings(id,s.head)},'commit',{panel:true})
    }
    const restore=messageButton('face.restoreHead',()=>changeHead(ctx.file?.faceId||'neutral'),'RotateCcw','secondary fill')
    const shortcuts=div('face-shortcuts',
      messageButton('face.eyesLids',()=>ctx.switchTab('Eyes',false,'Shape'),'','secondary','face.eyesLidsHint'),
      messageButton('face.brows',()=>{ctx.tabs.Hair='Brows & lashes';ctx.switchTab('Hair')},'','secondary','face.browsHint'),
      messageButton('face.lips',()=>selectPrecision(ctx,'Lips'),'','secondary','face.lipsHint'))
    const frameTools=div('face-shortcuts',...[['Skeleton','skeleton'],['Tissue','tissue'],['Brows','browShape']].map(([region,key])=>
      messageButton('faceEdit.'+key,()=>selectPrecision(ctx,region),'','secondary')))
    const source=faceSelect('Source identity',{'':'Choose source identity…',...all},'',changeHead)
    const sourceSelect=messageAttribute(source.querySelector('select'),'aria-label','faceEdit.source')
    setMessage(sourceSelect.querySelector('option[value=""]'),'faceEdit.chooseSource')
    const panel=div('param-body',
      faceLibrary(ctx),
      div('pad stack',balance.root,frameTools,shortcuts,
        messageButton('face.smoothing',()=>{startPrecision(ctx,'Smooth');ctx.switchSub('Precision')},'','secondary fill')),
      faceSection(ctx,'Neck fit','neckFit',neckRows,true),
      creatorHead(true),
      faceSection(ctx,'Additional shape controls','additional',[
        ...(Object.keys(head.nativePresets??{}).length||ctx.s.head.preset?.startsWith('dna:')?
          [source]:[]),
        restore,
        component(ctx,{id:'neckInfluence',label:'Face influence on neck',min:0,max:1,step:.01,default:1},shape,faceField('neckInfluence')),
        component(ctx,{id:'globalDelta',label:'Identity strength',min:0,max:2,step:.01,default:1,unit:'×'},shape,faceField('globalDelta'))
      ],true))
    const pairedRows=controls=>anatomyRows(ctx,controls,shapeEdit)
    panel.append(faceSection(ctx,'Eyeballs and lids','eyes',[
      messageButton('face.iris',()=>ctx.switchTab('Eyes',false,'Iris'),'Palette','secondary fill'),
      messageButton('face.eyeShape',()=>ctx.switchTab('Eyes',false,'Shape'),'Focus','secondary fill'),
      messageButton('face.gaze',()=>ctx.switchTab('Eyes',false,'Motion'),'Eye','secondary fill')]))
    for(const key of ['Upper jaw','Lower jaw']){
      panel.append(faceSection(ctx,key,key==='Upper jaw'?'upperJaw':'lowerJaw',
        [messageButton('faceEdit.eachSide',()=>selectPrecision(ctx,key),'SlidersHorizontal','secondary fill'),...pairedRows(anatomy[key])]))
    }
    const region=ctx.reliefRegion||head.gizmos[0].id
    if(head.reliefCount){
      const pick=select('Relief region',head.gizmos,region,id=>{ctx.reliefRegion=id;ctx.panel(true)})
      messageAttribute(pick.querySelector('select'),'aria-label','faceEdit.reliefRegion')
      localizeMarkers(pick.querySelector('select'),head.gizmos)
      panel.append(faceSection(ctx,'Surface relief','relief',[
        component(ctx,{id:'hfVariant',label:'Relief variant',min:0,max:head.reliefCount,step:1,default:0},shape,faceField('hfVariant',{ends:true})),
        component(ctx,{id:'hfStrength',label:'Texture position offset',min:0,max:1,step:.01,default:1},shape,faceField('hfStrength')),
        pick,
        component(ctx,{id:region,label:'Regional strength',min:0,max:1,step:.01,default:1},s=>s.head.hfRegions,faceField('regionalStrength')),
        info(message('faceEdit.reliefHint'))
      ]))
    }
    panel.append(...grouped(head.controls.filter(c=>c.group!=='Eyes'),shapeRow))
    return panel
  }
  if(ctx.sub==='Expression'){
    const presets=div('chip-grid')
    for(const [id,e] of Object.entries(head.expressionPresets)){
      const labelKey='expression.preset.'+id
      const label=t(labelKey)===labelKey?e.label:message(labelKey)
      const b=button(label,()=>ctx.edit(s=>{s.head.expression={...e.values};s.head.rawExpression={}},'commit',{panel:true}),'','chip')
      b.dataset.id=id;presets.append(b)
      ctx.watch(()=>pressed(b,JSON.stringify(ctx.s.head.expression)===JSON.stringify(e.values)&&!Object.keys(ctx.s.head.rawExpression).length))
    }
    const target=gazePad(()=>ctx.s.head.expression,(x,y,phase)=>ctx.edit(s=>setGaze(s.head,x,y),phase))
    ctx.watch(target.refresh)
    const anatomySetup=info(message(web&&!nativePack()?'browMotion.anatomyFolder':'browMotion.anatomyRequired'))
    const install=messageButton('browMotion.anatomySetup',async()=>{
      install.disabled=true
      try{
        const {ensureModel}=await import('./package-install.js')
        if(await ensureModel('anatomy'))setMessage(anatomySetup,'browMotion.anatomyVerified')
      }catch(e){anatomySetup.textContent=e.message}
      finally{install.disabled=false}
    },'Download','secondary fill')
    const panel=div('param-body',div('pad stack',titleRow(message('browMotion.previewExpression')),presets,target.root,ctx.eyes.control),
      section(ctx,'Brow motion',!tables[atlasKey]?[anatomySetup,...(web&&!nativePack()?[]:[install])]:[
        toggle(message('browMotion.tissue'),ctx.s.head.tissue===true,v=>set('tissue',v)),
        info(message(ctx.s.head.tissue===true?'browMotion.tissueOn':'browMotion.tissueOff')),
        messageButton('browMotion.inspect',async()=>{
          const {tissueView}=await import('./tissue-view.js')
          tissueView(ctx)
        },'Bone','secondary fill'),
        messageButton('browMotion.fitPhoto',()=>pickBrowMotion(ctx),'Image','secondary fill'),
        info(message('browMotion.photoHelp'))
      ],true,null,'',message('expression.browMotion')),
      Object.entries(groupBy(head.expressions)).map(([group,controls],i)=>{
        const groupKey='expression.group.'+group
        const groupCaption=t(groupKey)===groupKey?group:message(groupKey)
        const rows=controls.map(c=>{
          const row=component(ctx,c,s=>s.head.expression,{aria:c.group+' '+c.label})
          const controlKey='expression.control.'+c.id
          const label=()=>t(controlKey)===controlKey?c.label:t(controlKey)
          const parts=()=>({group:t(groupKey)===groupKey?group:t(groupKey),control:label()})
          const values=()=>({name:t('expression.controlLabel',parts())})
          if(t(controlKey)!==controlKey)setMessage(row.querySelector('.param-label'),controlKey)
          const track=row.querySelector('input[type=range]')
          const value=row.querySelector('input[type=number]')
          messageAttribute(track,'aria-label','expression.controlLabel',parts)
          messageAttribute(value,'aria-label','expression.controlValue',values)
          for(const [selector,key] of [
            ['.pg-stepper-arrow:first-child','expression.controlDecrease'],
            ['.pg-stepper-arrow:last-child','expression.controlIncrease'],
            ['.reset-value','expression.controlReset']
          ]){
            const control=row.querySelector(selector)
            if(control){
              messageAttribute(control,'aria-label',key,values)
              messageAttribute(control,'title',key,values)
            }
          }
          return row
        })
        return section(ctx,group,rows,i<2,null,'',groupCaption)
      }))
    const raw=head.rawControls
    const key=raw.includes(ctx.rawKey)?ctx.rawKey:raw[0];ctx.rawKey=key
    const index=raw.indexOf(key)
    const direct=select('Rig control',raw.map(k=>[k,labelFor(k)]),key,k=>{ctx.rawKey=k;ctx.panel(true)})
    messageAttribute(direct.querySelector('select'),'aria-label','expression.rigControl')
    const ctrl=slider(ctx,{label:'Activation',min:0,max:1,step:.01},()=>ctx.s.head.rawExpression[key]??ctx.model.head?.raw?.[index]??0,(v,p)=>ctx.edit(s=>s.head.rawExpression[key]=v,p),{
      saved:s=>s.head.rawExpression[key],current:s=>s.head.rawExpression[key],
      restore:base=>ctx.edit(s=>{
        if(base.head.rawExpression[key]==null)delete s.head.rawExpression[key]
        else s.head.rawExpression[key]=base.head.rawExpression[key]
      })})
    setMessage(ctrl.querySelector('.param-label'),'expression.activation')
    messageAttribute(ctrl.querySelector('input[type=range]'),'aria-label','expression.activation')
    messageAttribute(ctrl.querySelector('input[type=number]'),'aria-label','expression.activationValue')
    for(const [selector,key] of [
      ['.pg-stepper-arrow:first-child','expression.decrease'],
      ['.pg-stepper-arrow:last-child','expression.increase'],
      ['.reset-value','expression.reset']
    ]){
      const control=ctrl.querySelector(selector)
      if(control){
        messageAttribute(control,'aria-label',key)
        messageAttribute(control,'title',key)
      }
    }
    panel.append(section(ctx,'Raw rig controls',[
      direct,ctrl,messageButton('expression.clearOverrides',()=>set('rawExpression',{}),'RotateCcw','secondary')
    ],false,null,'',message('expression.rawRig')))
    return panel
  }
  if(ctx.sub==='Features')return featurePanel(ctx)
  if(ctx.sub==='Measure'){
    const table=div('read-table')
    for(const m of head.measure(ctx.model)){
      const value=span('number')
      const b=h('button','read-row',span('metric-name',message('faceEdit.measure.'+m.id)),value)
      ctx.watch(()=>{value.textContent=fmt(head.measure(ctx.model).find(x=>x.id===m.id)?.value,2)+' mm';pressed(b,ctx.gauge===m.id)})
      b.onclick=()=>{
        ctx.gauge=ctx.gauge===m.id?null:m.id
        ctx.inspector.select(ctx.gauge==null?null:faceMeasurement(ctx,m))
        ctx.repaint()
      }
      table.append(b)
    }
    return div('pad stack',titleRow(message('faceEdit.distances')),info(message('faceEdit.distanceHint')),table)
  }
  const sculpt=ctx.sub==='Sculpt',blending=ctx.sub==='Blend'
  const list=sculpt?head.markers(ctx.s.head):head.gizmos
  const selected=list.find(x=>x.id===ctx.marker)||list.find(x=>x.vertex===17088||x.id==='nose')||list[0]
  ctx.marker=selected?.id
  const panel=div('param-body')
  const upper=div('pad stack',div('split',sym(),toggle(message('blend.markers'),ctx.markers,v=>{ctx.markers=v;ctx.repaint()})))
  if(sculpt){
    const add=pressed(messageButton(ctx.adding?'faceEdit.pickMesh':'faceEdit.addMarker',()=>{ctx.adding=!ctx.adding;ctx.panel(true)},'Plus','secondary small'),ctx.adding)
    const restore=messageButton('faceEdit.restoreMarkers',()=>ctx.edit(s=>{s.head.added=[];s.head.removed=[];s.head.pins=[];s.head.edits={};s.head.strokes={};for(const step of s.head.appliedBlends||[])if(step.strokes)step.strokes={};s.head.pairedLayout=true},'commit',{panel:true}),'RotateCcw','secondary small')
    upper.append(div('split',add,restore))
    if(!head.direct)upper.append(messageButton('faceEdit.loadSolver',()=>ctx.prepareSculpt(),'RefreshCw','secondary small'))
  }
  const choices=list.map(x=>[x.id,x.label]).sort((a,b)=>a[1].localeCompare(b[1]))
  if(blending)choices.unshift(['global','Whole head'])
  if(blending&&ctx.globalBlend)ctx.marker='global'
  const picker=select('',choices,ctx.marker,id=>ctx.selectMarker(id,true))
  const pickerSelect=messageAttribute(picker.querySelector('select'),'aria-label',sculpt?'faceEdit.landmark':'faceEdit.region')
  localizeMarkers(pickerSelect,list)
  if(blending)setMessage(pickerSelect.options[0],'faceEdit.wholeHead')
  upper.append(picker)
  if(!sculpt&&!blending){
    const mode=choose('Manipulator mode',[['screen','Screen'],['move','Move'],['rotate','Rotate'],['scale','Scale']],
      ctx.faceTool||'screen',v=>{ctx.faceTool=v;ctx.panel(true);ctx.repaint()})
    messageAttribute(mode,'aria-label','faceEdit.mode')
    for(const choice of mode.children)setMessage(choice.lastElementChild,'faceEdit.mode.'+choice.dataset.id)
    upper.append(mode)
  }
  if(!blending)upper.append(info(sculpt?message('faceEdit.sculptHint'):[
    message('faceEdit.transformHint'),' ',message(!ctx.faceTool||ctx.faceTool==='screen'?'faceEdit.depthHint':'faceEdit.handleHint')
  ]))
  panel.append(upper)
  if(blending){
    const id=ctx.marker
    const current=(s=ctx.s)=>blendSources(s.head,id)
    const h=ctx.s.head
    const mode=choose('Head blend mode',[['both','Both'],['proportions','Proportions'],['features','Features']],h.blendMode,
      v=>ctx.edit(s=>setBlendMode(s.head,id,v),'commit',{panel:true}))
    messageAttribute(mode,'aria-label','faceEdit.blendModeLabel')
    for(const choice of mode.children)setMessage(choice.lastElementChild,'faceEdit.blendMode.'+choice.dataset.id)
    const blend=div('pad stack',titleRow(message('faceEdit.blendMode')),mode)
    const apply=(items,phase='commit',redraw=true,restart=false)=>ctx.edit(s=>{
      setFaceBlend(s.head,ctx.pending.s.head,id,items,{restart})
    },phase,{panel:redraw})
    ctx.blendDrag=null
    const previous=latestSources(h)
    const available=Object.keys(all).filter(k=>k!==h.preset&&k!=='neutral')
    const defaultKeys=available.slice(0,3)
    const donors=current().length?current():previous.length?previous:defaultKeys.map(preset=>({preset,weight:0}))
    if(donors.length){
      const labels=donors.map(v=>all[v.preset]?.label||allPresets[v.preset]?.label||v.preset.replace(/^ue:/,''))
      const read=()=>current().map(v=>v.weight)
      const move=(w,p)=>apply(current().map((x,i)=>({...x,weight:w[i]||0})),p,false)
      // Viewport gestures are relative to the complete face on press. The
      // inspector pad edits the current preview weights until Apply blend.
      ctx.blendDrag={labels,keys:donors.map(d=>d.preset),read,
        cancel:()=>{if(ctx.pending)ctx.edit(s=>{s.head=structuredClone(ctx.pending.s.head)},'end',{panel:true})},apply:(w,p)=>p==='end'?ctx.edit(()=>{},'end',{panel:true}):
        apply(donors.map((x,i)=>({...x,weight:w[i]||0})),p,false,true)}
      if(current().length)blend.append(blendPad(ctx,labels,read,move))
      else if(previous.length)blend.append(messageButton('faceEdit.previousSources',()=>apply(donors),'Blend','secondary fill'))
    }
    current().forEach((op,i)=>{
      const change=(diff,phase,redraw)=>apply(current().map((x,j)=>j===i?{...x,...diff}:x),phase,redraw)
      const source=faceSelect('Source face '+(i+1),all,op.preset,v=>change({preset:v}))
      messageAttribute(source.querySelector('select'),'aria-label','faceEdit.sourceNumber',{number:i+1})
      const remove=tool('X','',()=>apply(current().filter((_,j)=>j!==i)))
      for(const attr of ['aria-label','title'])messageAttribute(remove,attr,'faceEdit.removeSource',{number:i+1})
      blend.append(div('split',source,remove),
        slider(ctx,{label:'Influence',min:0,max:1,step:.01},()=>current()[i]?.weight??0,(v,p)=>change({weight:v},p,false),
          faceField('influence',{saved:s=>current(s)[i]?.weight??0})))
    })
    const next=available.find(k=>!current().some(r=>r.preset===k))
    if(current().length<3&&next){
      blend.append(messageButton('faceEdit.addSource',()=>apply([...current(),{preset:next,weight:.4}]),'Plus','secondary fill'))
    }
    if(!current().length&&defaultKeys.length===3)blend.append(messageButton('faceEdit.useThree',()=>{
      apply(defaultKeys.map(preset=>({preset,weight:0})))
    },'Blend','secondary fill'))
    if(current().length){
      const keep=messageButton('blend.apply',()=>ctx.edit(s=>commitBlend(s.head,ctx.pending.s.head),'commit',{panel:true}),'Check','primary fill')
      ctx.watch(()=>keep.disabled=!current().some(x=>x.weight>0))
      blend.append(keep)
      if(id==='global'){
        const both=pairedButton(ctx,current().map(d=>d.preset),'face',()=>current().map(d=>d.weight))
        if(both)blend.append(both)
      }
    }
    blend.append(info(message(donors.length?'faceEdit.blendHint':'faceEdit.noSources')))
    panel.append(blend)
    if(h.appliedBlends?.length){
      const rows=h.appliedBlends.map((step,i)=>{
        const regions=Object.keys(step.blend||{}).filter(k=>step.blend[k]?.some?.(x=>x.weight>0))
        const names=regions.map(k=>{
          if(k==='global')return message('faceEdit.wholeHead')
          const marker=list.find(m=>m.id===k)
          return marker?message('control.accessibleName',()=>({name:markerName(marker)})):labelFor(k)
        })
        if(step.resetNeck)names.push(message('face.alignNeck'))
        if(step.pair&&ctx.s.layers.some(op=>op.pair===step.pair))names.splice(0,names.length,message('blend.headBody'))
        if(hasLocal(step))names.push(message(Object.keys(step.strokes||{}).length?
          (Object.keys(step.regionEdits||{}).length?'faceEdit.sculptTransform':'facePanel.Sculpt'):'facePanel.Transform'))
        const remove=()=>{
          const linked=step.pair&&ctx.s.layers.findIndex(op=>op.pair===step.pair)
          if(Number.isInteger(linked)&&linked>=0)return ctx.changeLayers(list=>list.splice(linked,1))
          ctx.edit(s=>removeBlendStep(s.head,i),'commit',{panel:true})
        }
        const trash=tool('Trash2','',remove)
        for(const attr of ['aria-label','title'])messageAttribute(trash,attr,'faceEdit.removeEdit',{number:i+1})
        return div('split',span('hint',(i+1)+' · ',names.length?names.flatMap((name,index)=>index?[' · ',name]:[name]):message('faceEdit.edit')),trash)
      })
      panel.append(faceSection(ctx,'Applied edits · '+rows.length,'appliedEdits',rows,true,{count:rows.length}))
    }
    panel.append(creatorHead(),manipulators())
    return panel
  }
  if(!selected)return panel
  const id=selected.id,limits=!sculpt&&(head.transformInfo(ctx.s.head,id)||selected.limits)
  const delta=(s=ctx.s)=>sculpt?readStroke(s.head,id):head.transformInfo(s.head,id)||s.head.transforms[id]
  const get=field=>(sculpt?delta():delta()?.[field])||[0,0,0]
  if(sculpt){
    const pinned=ctx.s.head.pins.includes(id)
    upper.append(div('split',pressed(messageButton(pinned?'faceEdit.unpin':'faceEdit.pin',()=>ctx.toggleMarkerPin(id),pinned?'PinOff':'Pin','secondary small'),pinned),
      messageButton('faceEdit.remove',()=>ctx.changeLandmark(selected.vertex,false),'Trash2','secondary small')))
  }else{
    upper.append(toggle(message('faceEdit.bounds'),ctx.s.head.bounds!==false,v=>set('bounds',v)))
  }
  for(const field of sculpt?['translation']:['translation','rotation']){
    const rot=field==='rotation'
    const controls=(rot?axes:dimensions).map((label,i)=>{
      const [min,max]=ctx.markerLimits(selected,field,i)
      const read=()=>get(field)[i]||0
      const write=(v,p)=>ctx.edit(s=>{
        const vec=[...get(field)];vec[i]=v
        ctx.setMarker(s,selected,field,vec)
      },p)
      return slider(ctx,{label,min,max,step:.1,unit:rot?'°':'mm'},read,write,faceField('axis.'+label,
        {readonly:max-min<.001,saved:s=>(sculpt?delta(s):delta(s)?.[field])?.[i]??0,continuous:true,places:2,ends:!sculpt&&max-min>.001}))
    })
    panel.append(faceSection(ctx,rot?'Rotate':'Position',rot?'rotation':'position',controls,true))
  }
  if(!sculpt){
    const bounded=ctx.s.head.bounds!==false
    panel.append(div('pad',slider(ctx,{label:'Scale',unit:'×',min:bounded?limits.minScale:.5,max:bounded?limits.maxScale:1.65,step:.01},()=>delta()?.scale??1,(v,p)=>ctx.edit(s=>ctx.setMarker(s,selected,'scale',v),p),faceField('mode.scale',{saved:s=>delta(s)?.scale??1}))))
  }else{
    const pins=ctx.s.head.pins.length
    panel.append(faceSection(ctx,pins?'Weighted pins · '+pins:'Creator sculpt',pins?'weightedPins':'creatorSculpt',[
      info(message(pins?'faceEdit.pinnedHint':'faceEdit.dragHint')),
      component(ctx,{id:'regularization',label:'Smoothing',min:.00001,max:1,step:.00001,default:.03},shape,faceField('regularization',{places:5})),
      component(ctx,{id:'threshold',label:'PCA threshold',min:.1,max:10,step:.1,default:3},shape,faceField('threshold')),
      toggle(message('faceEdit.stabilize'),ctx.s.head.stabilize!==false,v=>set('stabilize',v)),
      ...(pins?[messageButton('faceEdit.unpinAll',()=>set('pins',[]),'PinOff','secondary small')]:[])
    ],true,{count:pins}))
  }
  panel.append(creatorHead(),manipulators(),div('pad',messageButton('faceEdit.resetSelection',()=>ctx.edit(s=>{
    const saved=ctx.origin.state.head
    const ids=s.head.symmetry?[id,selected.mirror]:[id]
    if(sculpt){
      resetStroke(s.head,selected)
      restoreKeys(s.head.edits,saved.edits,ids)
      for(const [key,stroke] of Object.entries(saved.strokes??{})){
        if(ids.includes(stroke.id)||ids.includes(stroke.mirror))(s.head.strokes??={})[key]=structuredClone(stroke)
      }
    }else for(const key of ['transforms','regionEdits']){
      if(s.head[key]||saved[key])restoreKeys(s.head[key]??={},saved[key],ids)
    }
  },'commit',{panel:true}),'RotateCcw','secondary fill')))
  return panel
}
