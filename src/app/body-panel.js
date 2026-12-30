import {message,messageAttribute,messageButton,messageTool,setMessage} from '../i18n/dom.js'
import {t} from '../i18n/index.js'
import {pinned,estimated,forgetEstimate,fitBounds} from './fit-targets.js'
import {profileOffsets} from '../survey/profile.js'
import {neckSections} from '../survey/neck.js'
import {torsoPanel} from './breast-panel.js'
import {applyPetiteFit} from '../survey/petite-fit.js'
import {rangeDialog} from './range-report.js'
import {bodyDelta} from './body-delta.js'
import {nativeBlendPanel} from './blend.js'
import {surfaceControls} from '../survey/surface.js'
import {sectionRegion} from './section-editor.js'
import {legacyDetail} from '../survey/legacy.js'
import {div,span,h,attr,icon,button,tool,select,toggle,choose,info,note,titleRow,section,groupBy,slider,component,row,pressed,fmt,clamp,round} from './ui.js'
import {localControls} from '../epic/sculpt.js'
import {surveyReport} from '../survey/index.js'
import {labelOf} from './storage.js'
import {designControls} from '../epic/design.js'

// Relative to the measured design, with the same bilateral mapping used
// for studio presets. Keep the edited prior independent of active pins.
function regionalIdentity(ctx){
  const {native,presets,rawNames}=ctx.body,key=ctx.s.preset
  const controls=native.identityNames.filter(k=>k.startsWith('local_'))
  const regions=[...new Set(controls.map(k=>k.slice(6,k.lastIndexOf('_'))))]
  const region=regions.includes(ctx.identityRegion)?ctx.identityRegion:'spine_03'
  const selectRegion=select('Identity region',regions.map(k=>[k,k.replace(/_l$/,'').replaceAll('_',' ')]),region,k=>{
    ctx.identityRegion=k
    ctx.open.set([ctx.tab,ctx.sub,"","Regional identity"].join("."),true)
    ctx.panel(true)
  })
  messageAttribute(selectRegion.querySelector('select'),'aria-label','body.identityRegion')
  const defaults=designControls[key]??{}
  let seed,original
  function measured(){
    if(!seed)seed=native.evaluate(undefined,presets[key]).raw
    return seed
  }
  const rows=controls.filter(k=>k.startsWith('local_'+region+'_')).map((k,i)=>{
    const index=rawNames.indexOf(k)
    const read=(s=ctx.s)=>s.sourceRaw?s.sourceRaw[index]-measured()[index]:defaults[k]??0
    const set=(v,phase)=>ctx.edit(s=>{
      original??=native.identityControls(measured(),defaults)
      const next=native.identityControls(s.sourceRaw??original,{[k]:v-read()})
      s.sourceRaw=Array.from(next)
      s.prior=null
    },phase,{measure:true,resetFit:true})
    return slider(ctx,{label:'Mode '+(i+1),min:-3,max:3,step:.01},read,set,
      {tip:k,places:3,saved:read,labelKey:'body.identityMode',labelValues:{number:i+1},localizeLabel:true})
  })
  return section(ctx,'Regional identity',[info(message('body.identityHint')),selectRegion,...rows],false,null,'',message('body.identity'))
}

function muscleControl(ctx){
  const read=(s=ctx.s)=>s.detail.muscleDefinition??0
  const write=(value,phase)=>ctx.edit(s=>{
    if(value)s.detail.muscleDefinition=value
    else delete s.detail.muscleDefinition
  },phase,{definition:true})
  const amount=slider(ctx,{id:'muscleDefinition',label:'Muscle definition',min:0,max:100,step:1,unit:'%'},read,write,{
    saved:read,tip:'Transfer local contours to the abdomen, arms and legs. Zero keeps your original shape.'
  })
  return section(ctx,'Definition',[amount],true)
}
function rangeTools(ctx){
  return div('range-settings',
    messageButton('settings.ranges',()=>ctx.preferences('ranges'),'Settings','secondary fill'),
    messageButton('body.inspectRanges',()=>rangeDialog(ctx),'Ruler','secondary fill'),
    bodyDelta(ctx),
    messageButton('body.resetNeutral',()=>ctx.resetParametricBody(),'RotateCcw','secondary fill','body.resetNeutralHint'))
}
const unitFactor={cm:1,mm:10,in:1/2.54}
function pinSet(ctx,ids,active){
  const m=ctx.model,values=m.creatorValues||m.values
  ctx.edit(s=>{
    for(const id of ids){
      forgetEstimate(s,id)
      if(active)s.targets[id]??=values[id]
      else delete s.targets[id]
    }
  },'commit',{measure:true})
}
function param(ctx,c){
  const k=c.id,epic=ctx.s.engine==='epic'
  const labelKey=epic?'body.measurement.'+k:undefined
  const label=()=>labelKey?t(labelKey):c.label
  const read=()=>ctx.s.targets[k]??(ctx.model.creatorValues||ctx.model.values)[k]
  const locked=()=>pinned(ctx.s,k)
  const factor=()=>c.metric?unitFactor[ctx.units]:1
  const suffix=()=>c.metric?ctx.units:''
  const target=s=>s.targets[k]
  const restore=base=>ctx.edit(s=>{
    forgetEstimate(s,k)
    if(estimated(base,k))(s.fitTargets??={})[k]=target(base)
    if(target(base)==null)delete s.targets[k]
    else s.targets[k]=target(base)
    // Reuse the precise native solve only if all other constraints match.
    const same=(!Number.isFinite(s.targets[27])||!!s.ranges.creatorFit===!!base.ranges?.creatorFit)&&
      ['preset','prior','sourceRaw','targets','layers','blend'].every(key=>JSON.stringify(s[key])===JSON.stringify(base[key]))
    s.solved=same?base.solved?.slice()??null:null
  },'commit',{range:true})
  const pin=epic&&!c.diagnostic?tool('Pin','Pin '+c.label,()=>pinSet(ctx,[k],!locked()),'pin'):null
  const value=()=>ctx.model.values[k]
  const measured=()=>(ctx.model.creatorValues||ctx.model.values)[k]
  const title=()=>{
    const range=epic?ctx.bounds[k]:c
    const format=v=>fmt(v*factor(),2)+' '+suffix()
    let txt=label()+' · '+format(measured())
    if(!c.diagnostic)txt+='\n'+format(range.min)+' – '+format(range.max)
    if(epic&&Math.abs(measured()-value())>.005)txt+='\n'+t('body.withSculpt',{value:format(value())})
    return txt
  }
  // Keep the starting value reachable for the entire gesture, even when
  // a preset falls outside the current Creator range.
  let start
  const set=(x,phase)=>{
    if(phase==='drag')start??=read()
    else start=undefined
    ctx.edit(s=>{forgetEstimate(s,k);s.targets[k]=x},phase,{measure:true,measurementId:k})
  }
  const el=slider(ctx,c,read,set,{
    inspect:{measured:value,pin:pin?on=>pinSet(ctx,[k],on):null,valid:()=>c.diagnostic||!ctx.fixed},
    pin,pinned:locked,readonly:c.diagnostic,places:epic?2:0,ends:epic&&ctx.showEnds,
    continuous:epic,saved:target,current:target,restore,unit:suffix,factor,title,labelKey,localizeLabel:epic,
    bounds:()=>epic?fitBounds(ctx.pending?start??read():read(),ctx.bounds[k]):c,
    actual:()=>estimated(ctx.s,k)?t('body.auto'):epic&&locked()?t('body.actual',{value:fmt(measured()*factor(),2)}):'',
    hover:epic?on=>ctx.hoverTape(on?k:null):null
  })
  if(epic)el.dataset.search=c.label
  if(epic&&c.metric){
    const adjusted=span('sculpt-reading')
    el.append(adjusted)
    ctx.watch(()=>{
      if((ctx.s.custom||ctx.s.detail.breasts||ctx.s.detail.glutes)&&Math.abs(value()-measured())>.03){
        setMessage(adjusted,'body.withSculpt',{value:fmt(value()*factor(),2)+' '+suffix()})
      }else adjusted.textContent=''
    })
  }
  return el
}
function fatFit(ctx){
  const creator=ctx.s.ranges.creatorFit===true
  const change=id=>{
    if(creator===(id==='creator'))return
    const pinned=Number.isFinite(ctx.s.targets[27])
    ctx.edit(s=>{
      s.ranges.creatorFit=id==='creator'
      // Changing a preference alone must not refit an existing solution.
      if(!pinned)s.solved=Array.from(ctx.model.raw)
    },'commit',{measure:pinned,resetFit:true,scene:pinned,panel:true})
  }
  const mode=choose('Fat fit',[['stable','Stable'],['creator','Creator']],creator?'creator':'stable',change)
  messageAttribute(mode,'aria-label','body.fatFit')
  setMessage(mode.firstElementChild.lastElementChild,'body.fatStable')
  return div('fat-fit',row(message('body.fatFit'),mode),info(message(creator?'body.fatCreatorHint':'body.fatStableHint')))
}
export function bodyParams(ctx){
  const epic=ctx.s.engine==='epic'
  const clear=messageButton('body.clearPins',()=>ctx.edit(s=>{for(const id in s.targets)if(pinned(s,id))delete s.targets[id]},'commit',{measure:true,resetFit:!ctx.s.ranges?.creatorFit}),'','link')
  const count=span('pin-count')
  const gear=pressed(messageTool('SlidersHorizontal','body.rangeTools',()=>{ctx.showRanges=!ctx.showRanges;ctx.panel(true)}),ctx.showRanges)
  const panel=div('param-body')
  if(epic){
    ctx.watch(()=>{
      const ids=Object.keys(ctx.s.targets),n=ids.filter(k=>pinned(ctx.s,k)).length
      const auto=ids.length-n
      setMessage(count,auto?'body.pinSummary':'body.pinned',{count:n,auto})
      clear.disabled=n===0
    })
    panel.append(div('section-tools',count,clear,gear))
    if(!ctx.fixed&&ctx.runtime.athletic)panel.append(muscleControl(ctx))
    if(ctx.s.preset==='asian'&&!ctx.file&&!ctx.s.detail.sections){
      const apply=button('Apply '+labelOf(ctx.s.preset)+' fit',()=>{
        ctx.gluteTab='shape'
        ctx.edit(applyPetiteFit,'commit',{panel:true})
      },'UserRound','secondary fill','Add missing chest and hip settings while keeping existing edits')
      const row=div('pad',apply)
      ctx.watch(()=>{row.hidden=!!(ctx.s.detail.glutes&&ctx.s.detail.breasts)})
      panel.append(row)
    }
    if(ctx.s.custom||Object.keys(ctx.s.detail||{}).some(key=>!['breasts','glutes','muscleDefinition'].includes(key))){
      panel.append(div('section-tools',toggle(message('body.applySculpt'),!!ctx.s.custom,v=>ctx.edit(s=>s.custom=v,'commit',{panel:true})),
        messageTool('Info','body.sculptHint',()=>ctx.notify(t('body.sculptToggleHint')))))
    }
    if(ctx.showRanges)panel.append(rangeTools(ctx))
    if(!ctx.file&&!ctx.s.prior&&!ctx.s.layers.length&&ctx.body.native?.identityNames&&Object.hasOwn(ctx.body.presets,ctx.s.preset))
      panel.append(regionalIdentity(ctx))
  }
  if(ctx.fixed){
    panel.append(note(message('body.fixedHint')),
      div('pad',messageButton('body.fitParametric',()=>ctx.convertFixed(),'UserRound','secondary fill')))
  }
  for(const [group,controls] of Object.entries(groupBy(ctx.body.controls))){
    const ids=controls.filter(c=>!c.diagnostic).map(c=>c.id)
    const pin=epic&&ids.length&&!ctx.fixed?tool('Pin','Pin '+group+' group',e=>{
      e.preventDefault();e.stopPropagation()
      pinSet(ctx,ids,!ids.every(k=>pinned(ctx.s,k)))
    },'pin group-pin'):null
    const groupKey='body.group.'+group
    const caption=epic?message(groupKey):group
    if(pin)ctx.watch(()=>{
      const n=ids.filter(k=>pinned(ctx.s,k)).length
      pressed(pin,n===ids.length);pin.classList.toggle('mixed',n>0&&n<ids.length)
      const action=n===ids.length?'body.releaseGroup':'body.pinGroup'
      const values=()=>({name:t(groupKey)})
      messageAttribute(pin,'title',action,values)
      messageAttribute(pin,'aria-label',action,values)
    })
    const content=controls.map(c=>param(ctx,ctx.fixed?{...c,diagnostic:true}:c))
    if(epic&&!ctx.fixed&&group==='Global'&&ctx.body.native)content.splice(controls.findIndex(c=>c.id===27)+1,0,fatFit(ctx))
    if(group==='Diagnostics')content.unshift(info(message('body.diagnostics')))
    const fields=epic&&!ctx.fixed&&['Upper Torso','Lower Torso'].includes(group)
      ?torsoPanel(ctx,content,pin,unitFactor,group==='Lower Torso'):content
    panel.append(section(ctx,group,fields,false,pin,'',caption))
  }
  return panel
}

const groups={
  'Upper body':['head','posture','deltoid','armProfile','forearmProfile','hands'],
  'Torso':['abdomen','taper'],
  'Lower body':['contour','shinDefinition','ankles','length','feet','instep']
}
export const sculptOffsets={
  ...profileOffsets,
  shoulderSpan:['Shoulder breadth',-36,36],shoulderLevel:['Shoulder height',-40,40],neckLift:['Neck height',-22,22],
  ...Object.fromEntries(neckSections.map(([id,label,max,,min=-max])=>[id,[label,min,max]])),
  sternalDrop:['Sternum position',-16,16],pelvisLift:['Pelvis height',-24,24],pelvicSpan:['Pelvis breadth',-26,26],
  calfLength:['Shin length',-40,40],headWidth:['Head breadth',-18,18],headDepth:['Head depth',-18,18],headHeight:['Head height',-18,18],
  palmDepth:['Palm thickness',-6,6],heelWidth:['Heel breadth',-12,12],ballDepth:['Forefoot depth',-9,9],
  innerAnkle:['Inner ankle',-8,8],outerAnkle:['Outer ankle',-8,8],forefoot:['Forefoot breadth',-14,14]
}
export function customBody(ctx){
  const enabled=ctx.s.custom
  const localized=(id,options={})=>({...options,labelKey:'sculpt.'+id,localizeLabel:true})
  const panel=div('param-body',div('pad',
    toggle(message('body.applySculpt'),enabled,v=>ctx.edit(s=>s.custom=v,'commit',{panel:true})),
    info(message('sculpt.hint'))))
  if(!enabled)return panel
  const table=Object.fromEntries(localControls.map(([id,label,min=-100,max=100])=>[id,{id,label,min,max,unit:'%',step:1}]))
  for(const [group,ids] of Object.entries(groups))
    panel.append(section(ctx,group,ids.map(id=>component(ctx,table[id],s=>s.detail,localized(id,{inspect:true}))),
      group!=='Lower body',null,'',message('sculpt.'+group)))
  if(ctx.s.detail.sections){
    if(ctx.s.detail.sections.surface){
      const sliders=surfaceControls.map(([id,label,min,max,unit='mm'])=>
        component(ctx,{id,label,min,max,unit,step:1,default:legacyDetail.sections.surface[id]},s=>s.detail.sections?.surface,
          localized(id==='seatBlend'?'surfaceSeatBlend':id)))
      sliders.push(messageButton('sculpt.restoreTorso',()=>ctx.edit(s=>{
        s.detail.sections.surface={...legacyDetail.sections.surface}
      },'commit',{panel:true}),'RotateCcw','secondary'))
      panel.append(section(ctx,'Torso shaping',sliders,true,null,'',message('sculpt.Torso shaping')))
    }
    const rows=ctx.s.detail.sections.rows
    const index=Math.max(0,rows.findIndex(r=>r[0]===(ctx.sectionLevel??462)))
    const axes=['Width','Depth']
    const controls=axes.map(k=>component(ctx,{label:k+' influence',id:'section'+k,unit:'%',min:0,max:150,step:1,default:100},s=>s.detail,localized('section'+k)))
    const local=axes.map((name,k)=>slider(ctx,{label:name+' adjustment',unit:'%',min:-30,max:30,step:.5},
      ()=>ctx.s.detail.sections.rows[index][k+1],
      (v,phase)=>ctx.edit(s=>s.detail.sections.rows[index][k+1]=v,phase),
      localized('local'+name,{saved:s=>s.detail.sections?.rows.find(r=>r[0]===rows[index][0])?.[k+1]??0})))
    const {units}=ctx.s.detail.sections
    const legacy=units===legacyDetail.sections.units
    const pick=select('',rows.map((_,i)=>[String(i),'']),String(index),v=>{
      ctx.sectionLevel=rows[+v][0]
      ctx.panel(true)
    })
    const picker=messageAttribute(pick.querySelector('select'),'aria-label','sculpt.section')
    rows.forEach(([y],i)=>setMessage(picker.options[i],legacy?'sculpt.legacySection':'sculpt.fromCrown',
      legacy?()=>({region:t('bodyRegion.'+sectionRegion(y)),value:y+110}):{value:fmt(100*y/units,1)}))
    const restore=messageButton('sculpt.restoreSection',()=>ctx.edit(s=>{
      const level=s.detail.sections.rows[index][0]
      const original=(legacy?legacyDetail.sections:ctx.origin.state.detail.sections)?.rows.find(r=>r[0]===level)
      if(original)s.detail.sections.rows[index]=original.slice()
    },'commit'),'RotateCcw','secondary')
    panel.append(section(ctx,'Reference outline',[...controls,pick,...local,restore],true,null,'',message('sculpt.Reference outline')))
    panel.append(section(ctx,'Arm sections',[['armCap','Shoulder taper'],['forearmTaper','Forearm taper'],['wristTaper','Wrist taper']].map(
      ([id,label])=>component(ctx,{label,id,unit:'%',min:-30,max:30,step:.5},s=>s.detail,localized(id))),false,null,'',message('sculpt.Arm sections')))
  }
  const profile=new Set(neckSections.map(([id])=>id))
  for(const name of ['Body profile','Neck profile','Landmark offsets']){
    const rows=Object.entries(sculptOffsets).filter(([id])=>
      (profile.has(id)?'Neck profile':id in profileOffsets?'Body profile':'Landmark offsets')===name)
    panel.append(section(ctx,name,rows.map(([id,[label,min,max]])=>
      slider(ctx,{label,id,min,max,step:.1,unit:'mm'},()=>ctx.s.detail.survey?.[id]??0,
        (v,p)=>ctx.edit(s=>(s.detail.survey??={})[id]=v,p),localized(id,{inspect:true,saved:s=>s.detail.survey?.[id]??0}))),
      false,null,'',message('sculpt.'+name)))
  }
  return panel
}
export function bodyBlend(ctx){
  if(ctx.s.engine==='epic')return nativeBlendPanel(ctx)
  return div('pad stack',info(message('blend.momentum')))
}
export function surveyPanel(ctx){
  const panel=div('param-body')
  const tools=div('pad stack',titleRow(message('survey.title')),info(message('survey.hint')))
  const compare=toggle(message('survey.compare'),ctx.compareSurvey,v=>{ctx.compareSurvey=v;ctx.panel(true)})
  tools.append(compare)
  panel.append(tools)
  const rows=surveyReport(ctx.body,ctx.model)
  const fields=[]
  for(const [status,label] of [['direct','Measured'],['proxy','Estimated landmarks'],['unsupported','Unavailable']]){
    const table=div('read-table')
    const list=rows.filter(r=>r.status===status)
    for(const r of list){
      const value=span('number')
      const target=span('target')
      const el=div('read-row',span('metric-name',message('survey.name.'+r.id)),value,target)
      el.dataset.search=r.label
      messageAttribute(el,'title','survey.method.'+r.id)
      table.append(el)
      fields.push({id:r.id,value,target})
    }
    if(list.length)panel.append(section(ctx,label+' · '+list.length,table,status!=='unsupported',null,'',message('survey.'+status,{count:list.length})))
  }
  ctx.watch(()=>{
    const report=surveyReport(ctx.body,ctx.model)
    for(const {id,value,target} of fields){
      const r=report.find(row=>row.id===id)
      const unit=r.unit==='mm'?' mm':'°'
      value.textContent=r.value==null?'—':fmt(r.value,1)+unit
      target.textContent=ctx.compareSurvey&&r.target!=null?fmt(r.target,1):''
    }
  })
  return panel
}
