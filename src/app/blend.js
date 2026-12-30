import {blendProperties} from './selection-properties.js'
import {pairedButton,defaultKeys} from './dual-blend.js'
import {div,span,tool,toggle,select,choose,titleRow,section,slider,info,attr,fmt} from './ui.js'
import {labelOf} from './storage.js'
import {bodyDelta} from './body-delta.js'
import {message,messageAttribute,messageButton,setMessage} from '../i18n/dom.js'
import {t} from '../i18n/index.js'
export const regionName=id=>{
  const name=id.replace(/_[lr]$/,'').replace(/_/g,' ')
  return name[0].toUpperCase()+name.slice(1)+(id.endsWith('_l')?' · L':id.endsWith('_r')?' · R':'')
}
function regionText(id){
  const base=id.replace(/_[lr]$/,'')
  const key='bodyRegion.'+base
  const name=t(key)
  if(name===key)return regionName(id)
  return id===base?name:t(id.endsWith('_l')?'blend.regionLeft':'blend.regionRight',{name})
}
const coords=[[0,-1],[-Math.sqrt(.75),.5],[Math.sqrt(.75),.5]]
export function blendPoint(w){
  if(w.every(v=>!v))return [0,0]
  if(w.length<3)w=[w[0],w[1]??0,0]
  const r=Math.min(1,w.reduce((a,b)=>a+b,0))
  for(let i=0;i<3;i++){
    const j=(i+1)%3
    if(w[i]+w[j]>0&&!(w[(i+2)%3]>0)){
      const t=(i+w[j]/(w[i]+w[j]))*Math.PI*2/3
      return [-r*Math.sin(t),-r*Math.cos(t)]
    }
  }
  return coords.reduce(([x,y],p,i)=>[x+w[i]*p[0],y+w[i]*p[1]],[0,0])
}
function loc(node,x,y){
  node.style.left=(50+x*50)+'%';node.style.top=(50+y*50)+'%'
}
export function blendPad(ctx,names,get,update){
  const root=div('radial-wrap')
  const pad=messageAttribute(attr(div('blend-pad'),{role:'group'}),'aria-label','blend.wheel')
  const dot=div('blend-dot'),home=div('blend-center')
  pad.append(home)
  const labels=[]
  for(const [i,[x,y]] of coords.entries()){
    const name=names[i]
    const slot=div('donor '+(!name?'blank':''),span('donor-name',name||'—'),span('donor-pct'))
    loc(slot,x,y);labels.push(slot.lastChild)
    pad.append(slot)
  }
  pad.append(dot);root.append(pad)
  ctx.watch(()=>{
    const weights=get()
    loc(dot,...blendPoint(weights))
    labels.forEach((el,i)=>el.textContent=names[i]?fmt(100*(weights[i]||0),0)+'%':'')
  })
  pad.onpointerdown=e=>{
    if(e.button!==0||ctx.loading)return
    e.preventDefault()
    const rect=pad.getBoundingClientRect()
    pad.setPointerCapture(e.pointerId)
    let ticket=null,latest
    const move=(ev,phase='drag')=>{
      if(ev.pointerId!==e.pointerId)return
      const x=2*(ev.clientX-rect.left)/rect.width-1,y=2*(ev.clientY-rect.top)/rect.height-1
      const w=ctx.body.native.blendWeights(x,y,ctx.tab==='Face'?Math.max(.01,ctx.s.head.markerSize??1):ctx.markerSize||1).map((a,i)=>names[i]&&a>=1e-6?Math.min(1,a):0)
      if(ctx.tab!=='Body')return update(w,phase)
      latest=w
      if(ticket===null)ticket=requestAnimationFrame(()=>{ticket=null;update(latest,'drag')})
    }
    pad.onpointermove=x=>move(x)
    pad.onlostpointercapture=()=>{
      pad.onpointermove=pad.onlostpointercapture=null
      if(ticket!==null)cancelAnimationFrame(ticket)
      update(latest??get(),'end')
    }
    move(e)
  }
  return root
}

export function nativeBlendPanel(ctx){
  const ops=ctx.s.layers
  const current=ops.at(-1),active=current&&!current.sealed?current:null
  const choices=ctx.blendChoices()
  const regionOptions=[...ctx.library.groups,...ctx.library.regions].map(id=>[id,regionName(id)])
  const panel=div('param-body'),top=div('pad stack')
  ctx.blendDrag={keys:current?.sources.map(x=>x.key)??defaultKeys(ctx)}
  // Start the lazy face backend and immutable donors while the user picks a
  // marker. A first drag can also await the same backend during a cold load.
  ctx.body.head.enableCreator().catch(ctx.error)
  if(typeof requestIdleCallback==='function')ctx.warmBlend(ctx.blendDrag.keys).catch(ctx.error)
  const create=(region='Whole')=>{
    if(ctx.s.layers.length>=40)return ctx.notify(t('blend.limit'))
    const sources=ctx.blendDrag.keys.map(key=>({key,weight:0}))
    ctx.changeLayers(list=>{
      if(list.length)list.at(-1).sealed=true
      list.push({type:current?.type||'Both',region,symmetry:ctx.newSymmetry??current?.symmetry??true,sources})
    })
  }
  const direct=fn=>ctx.edit(s=>{fn(s.layers.at(-1));if(s.layers.at(-1).sources.some(v=>v.weight)){s.solved=null;s.targets={}}},'commit',{panel:true,range:true})
  ctx.pickRegion=region=>{
    ctx.inspector.select(blendProperties('body-blend:'+region,regionText(region),()=>
      ctx.s.layers.findLast(layer=>layer.region===region)?.sources))
    if(active?.region===region)return
    if(active&&!active.sources.some(x=>x.weight>0))direct(op=>op.region=region)
    else create(region)
  }
  const selected=()=>ctx.s.layers.at(-1)
  const view=div('split',toggle(message('blend.markers'),ctx.bodyMarkers!==false,v=>{ctx.bodyMarkers=v;ctx.repaint()}),
    toggle(message('blend.symmetry'),active?.symmetry??ctx.newSymmetry??current?.symmetry??true,v=>{if(active)direct(op=>op.symmetry=v);else ctx.newSymmetry=v}))
  const region=select('',regionOptions,active?.region||'Whole',key=>ctx.pickRegion(key))
  const regionSelect=messageAttribute(region.querySelector('select'),'aria-label','blend.region')
  for(const option of regionSelect.options)setMessage(option,'blend.regionName',()=>({name:regionText(option.value)}))
  top.append(view,titleRow(message('blend.region')),region)
  panel.append(top)
  if(!active){
    top.append(info(message(ops.length?'blend.continue':'blend.startHint')),
      messageButton('blend.start',()=>create(),'Blend','primary fill'))
  }else{
    let preview
    const apply=(values,phase)=>{
      const sampling=!!preview?.render
      if(phase!=='drag')preview=undefined
      else preview??={}
      ctx.edit(s=>{
        const op=s.layers.at(-1)
        const was=op.sources.some(v=>v.weight>0)
        const active=values.some(v=>v>0)
        if(active&&!was&&!sampling){
          // Opening the tool is inert. Only a real blend consumes the current
          // solve. Capture both constraints and the exact solver iterate.
          op.pins={...s.targets}
          if(Object.keys(op.pins).length||s.solved)op.anchor=Array.from(ctx.model.raw)
          else delete op.anchor
          s.targets={};s.solved=null
        }else if(!active&&(was||sampling)&&!(sampling&&preview)&&op.pins){
          s.targets={...op.pins};s.solved=op.anchor??null
        }
        for(let i=0;i<op.sources.length;i++)op.sources[i].weight=values[i]||0
      },phase,{range:true,blendPreview:preview})
    }
    const read=()=>selected().sources.map(x=>x.weight)
    ctx.blendDrag={labels:active.sources.map(x=>labelOf(x.key)),keys:active.sources.map(x=>x.key),apply,read}
    const mode=choose('Blend attribute',['Both','Shape','Skeleton'],active.type,v=>direct(x=>x.type=v))
    messageAttribute(mode,'aria-label','blend.attribute')
    for(const choice of mode.children)setMessage(choice.lastElementChild,'blend.type.'+choice.dataset.id)
    const circle=blendPad(ctx,ctx.blendDrag.labels,read,apply)
    top.append(mode,circle,info(message('blend.dragHint')))
    const list=div('pad stack blend-list')
    active.sources.forEach(({key},i)=>{
      // An older blend can still reference a body outside the current gallery.
      const options=choices.some(([id])=>id===key)?choices:[[key,labelOf(key)],...choices]
      const pick=select('Body source '+(i+1),options,key,v=>ctx.changeLayers(a=>a.at(-1).sources[i].key=v))
      messageAttribute(pick.querySelector('select'),'aria-label','blend.source',{number:i+1})
      const compare=tool('Columns2','',()=>ctx.compare(key))
      for(const attribute of ['title','aria-label'])messageAttribute(compare,attribute,'blend.compare',{name:labelOf(key)})
      const source=div('split',span('source-no',String(i+1)),pick,compare)
      list.append(source,slider(ctx,{label:'Weight '+(i+1),min:0,max:100,unit:'%',step:1},()=>read()[i]*100,(v,p)=>{
        const w=read();w[i]=v*.01;apply(w,p)
      },{continuous:true,saved:s=>(s.layers[ops.length-1]?.sources[i]?.weight??0)*100,
        labelKey:'blend.weight',labelValues:{number:i+1},localizeLabel:true}))
    })
    const keep=messageButton('blend.apply',()=>ctx.bakeBlend(),'Check','primary fill')
    ctx.watch(()=>keep.disabled=!read().some(x=>x>0))
    list.append(keep,messageButton('blend.cancel',()=>ctx.changeLayers(list=>list.pop()),'X','secondary fill'))
    if(active.region==='Whole'){
      const both=pairedButton(ctx,ctx.blendDrag.keys,'body',read)
      if(both)list.append(both)
    }
    panel.append(list)
  }
  if(ops.some(x=>x.sealed)){
    const past=ops.map((op,i)=>{
      if(!op.sealed)return null
      const label=op.pair&&ctx.s.head.appliedBlends?.some(step=>step.pair===op.pair)?message('blend.headBody'):
        [message('blend.regionName',()=>({name:regionText(op.region)})),' · ',message('blend.type.'+op.type)]
      const remove=tool('Trash2','',()=>ctx.changeLayers(list=>list.splice(i,1)))
      for(const attribute of ['title','aria-label'])messageAttribute(remove,attribute,'blend.remove',{number:i+1})
      return div('split',span('line-label',label),remove)
    })
    panel.append(section(ctx,'Applied blends',past,true,null,'',message('blend.applied')))
  }
  panel.append(div('pad',bodyDelta(ctx)))
  return panel
}
