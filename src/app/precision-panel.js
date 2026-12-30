import {smoothingPanel} from './face-smoothing.js'
import {lipTools,lipMaterialPanel} from '../lips/panel.js'
import {anatomy} from '../head/anatomy.js'
import {regionalPresets} from '../precision/region-presets.js'
import {button,choose,div,section,slider,titleRow,clamp} from './ui.js'
import {pointPanel} from './precision-points.js'
import {referencePanel} from './precision-reference.js'
import {gazePad,setGaze} from './gaze.js'
import {message,messageAttribute,messageButton,setMessage} from '../i18n/dom.js'
import {t} from '../i18n/index.js'
import './precision-panel.css'

const sides=['left','right']
const eyeControlIds=new Set(anatomy.Eyes.map(control=>control.id))
const regions=['Skeleton','Tissue','Brows','Eyes','Nose','Lips','Cheeks','Chin','Outline','Upper jaw','Lower jaw']
const regionKey=region=>'precision.region.'+region
function localizeChoices(node,key,labelKey){
  messageAttribute(node,'aria-label',key)
  for(const choice of node.children)setMessage(choice.lastElementChild,labelKey(choice.dataset.id))
  return node
}
export function precisionState(ctx){
  return ctx.precision??={mode:'Regions',region:'Eyes',side:'Both',group:'Eyes',vertex:3896,mirror:true,photoOpacity:48,angle:'Front'}
}
export function startPrecision(ctx,requested){
  const ui=precisionState(ctx)
  if(regions.includes(requested))ui.region=requested
  if(['Reference','Points','Smooth'].includes(requested))ui.mode=requested
}
export function selectPrecision(ctx,region){
  const ui=precisionState(ctx)
  ui.mode='Regions';ui.region=region;ui.visitedPoints=false
  ctx.switchSub('Precision')
  frameRegion(ctx,region)
}
function frameRegion(ctx,region){
  if(region==='Eyes'){
    ctx.eyeSelection=precisionState(ctx).side.toLowerCase()
    ctx.focus('eyes')
  }else ctx.focus(region==='Lips'?'mouth':'head')
}

function setValue(s,side,id,value){
  const map=((s.head.anatomy??={})[side]??={})
  if(value)map[id]=value
  else delete map[id]
}
export function anatomyRows(ctx,controls,shapeEdit,side='Both'){
  return controls.map(({id,label,paired})=>{
    const active=paired||side==='Both'?sides:[side.toLowerCase()]
    const read=k=>ctx.s.head.anatomy?.[k]?.[id]??0
    const mean=()=>active.reduce((sum,k)=>sum+read(k),0)/active.length
    const gap=()=>active.length===2?Math.abs(read('left')-read('right'))*.5:0
    return slider(ctx,{id,label,min:-100,max:100,step:.5},mean,(v,phase)=>shapeEdit(id,phase,s=>{
      const diff=v-mean()
      for(const k of active)setValue(s,k,id,clamp(read(k)+diff,-100,100))
    }),{labelKey:(eyeControlIds.has(id)?'eyeShape.':'anatomy.')+id,
      localizeLabel:true,bounds:()=>({min:gap()-100,max:100-gap()}),disabled:()=>gap()>=100,
      saved:s=>active.map(k=>s.head.anatomy?.[k]?.[id]??0),
      restore:base=>ctx.edit(s=>active.forEach(k=>setValue(s,k,id,base.head.anatomy?.[k]?.[id]??0)))})
  })
}
function regionPanel(ctx,ui,shapeEdit,shapeRow){
  const {region,side}=ui
  const regionLabel=({Eyes:'Eye',Lips:'Lip',Cheeks:'Cheek'})[region]||region
  const regionValues=()=>({region:t(regionKey(region))})
  const controls=anatomy[region]
  const {apply,presets}=regionPresets(ctx,region,side)
  const frame=button(message('precision.frame',()=>({region:t(regionKey(region)).toLowerCase()})),()=>frameRegion(ctx,region),'Focus','link')
  const intro=div('pad stack',titleRow(message('precision.region'),frame),
    localizeChoices(choose('Shape region',regions,region,v=>{
      ui.region=v;ui.visitedPoints=false;ctx.panel();ctx.repaint()
      if(['eyes','mouth'].includes(ctx.crop))frameRegion(ctx,v)
    },'precision-grid'),'precision.shapeRegion',regionKey),
    region==='Lips'?lipTools(ctx):null,
    titleRow(message('precision.sideHeading')),localizeChoices(choose('Character side',['Both','Left','Right'],side,v=>{
      ui.side=v;ctx.panel(true)
      if(region==='Eyes'&&ctx.crop==='eyes')frameRegion(ctx,region)
    }),'precision.side',id=>'reference.view.'+id),
    titleRow(message('precision.presets',regionValues),messageButton('precision.defaults',()=>apply({}),'RotateCcw','link')),
    div('chip-grid',presets))
  const result=[intro]
  if(region==='Lips')result.push(
    section(ctx,'Mouth size and position',ctx.body.head.controls.filter(c=>c.group==='Mouth').map(shapeRow),false,null,'',message('precision.mouthPosition')),
    lipMaterialPanel(ctx))
  if(region==='Skeleton')result.push(div('pad bal-info',message('precision.skeletonHint')))
  if(region==='Tissue')result.push(div('pad bal-info',message('precision.tissueHint')))
  if(controls.some(c=>c.structural)){
    result.push(section(ctx,'Structure',anatomyRows(ctx,controls.filter(c=>c.structural),shapeEdit,side),true,null,region,message('precision.structure')))
  }
  if(region==='Brows'){
    result.push(section(ctx,'Brow shape and thickness',anatomyRows(ctx,controls.filter(c=>c.groom),shapeEdit,side),true,null,'',message('precision.browShape')))
    result.push(div('pad',messageButton('precision.browMaterial',()=>{ctx.tabs.Hair='Brows & lashes';ctx.switchTab('Hair')},'','secondary fill')))
  }
  result.push(section(ctx,region==='Brows'?'Brow movement and support':regionLabel+' adjustments',
    anatomyRows(ctx,controls.filter(c=>!c.structural&&!c.groom),shapeEdit,side),true,null,'',
    message(region==='Brows'?'precision.browMovement':'precision.adjustments',regionValues)))
  if(region==='Eyes'){
    const pad=gazePad(()=>ctx.s.head.expression,(x,y,p)=>ctx.edit(s=>setGaze(s.head,x,y),p))
    ctx.watch(pad.refresh)
    result.push(section(ctx,'Gaze and motion',[pad.root,ctx.eyes.control],false,null,'',message('precision.gaze')))
  }
  if(region==='Skeleton'||region.endsWith('jaw'))result.push(div('pad',messageButton('precision.teeth',()=>{ctx.featureTool='teeth';ctx.switchSub('Features')},'Smile','secondary fill')))
  return result
}
export function precisionPanel(ctx,balance,shapeEdit,shapeRow){
  const ui=precisionState(ctx)
  const tabs=choose('Precision tools',['Regions','Points','Smooth','Reference'],ui.mode,mode=>{
    ui.mode=mode;ctx.adding=false
    if(mode==='Points'){
      ctx.eyes.set('off')
      if(['Eyes','Nose','Lips'].includes(ui.region)&&!ui.visitedPoints){
        ui.group=ui.region;ui.vertex={Eyes:3896,Nose:17088,Lips:6135}[ui.group]
      }
      ui.visitedPoints=true
    }
    ctx.panel();ctx.repaint()
  })
  const header=div('pad stack',balance.root,
    titleRow(message('facePanel.Precision'),messageButton('precision.faceFiles',()=>ctx.faceFiles(),'FolderOpen','link')),
    localizeChoices(tabs,'precision.tools',id=>'precision.mode.'+id))
  const contents=ui.mode==='Regions'?regionPanel(ctx,ui,shapeEdit,shapeRow):
    ui.mode==='Points'?pointPanel(ctx,ui):ui.mode==='Smooth'?smoothingPanel(ctx,ui):referencePanel(ctx,ui)
  return div('param-body precision-panel',header,contents)
}

const eyePresetKeys={
  Hooded:'eyeShape.preset.hooded','Deep set':'eyeShape.preset.deepSet','Soft lids':'eyeShape.preset.softLids',
  'Wide awake':'eyeShape.preset.wideAwake','Relaxed lids':'eyeShape.preset.relaxedLids','Defined rim':'eyeShape.preset.definedRim'
}
const eyePresetTips={Both:'eyeShape.applyBoth',Left:'eyeShape.applyLeft',Right:'eyeShape.applyRight'}

export function regionPresets(ctx,region,side){
  const controls=anatomy[region]
  const apply=values=>ctx.edit(s=>{
    for(const {id,paired} of controls){
      for(const k of paired||side==='Both'?sides:[side.toLowerCase()])setValue(s,k,id,values[id]??0)
    }
  })
  const presets=Object.entries(regionalPresets[region]).map(([name,values])=>{
    const action=()=>apply(values)
    if(region==='Eyes'&&Object.hasOwn(eyePresetKeys,name))
      return messageButton(eyePresetKeys[name],action,'','chip',eyePresetTips[side])
    const preset=messageButton('precision.preset.'+region+'.'+name,action,'','chip')
    return messageAttribute(preset,'title','precision.apply'+side,()=>({region:t(regionKey(region)).toLowerCase()}))
  })
  return {apply,presets}
}
