import {crownControls,smileControls,enamelControls,dentalPresets,setDentalPreset} from '../head/dental-identity.js'
import {isRigged} from '../rig/schema.js'
import {message,messageAttribute,messageButton,messageTool,setMessage} from '../i18n/dom.js'
import {t} from '../i18n/index.js'
import {Color} from 'three'
import {div,h,span,tool,toggle,row,slider,section,pressed,attr,choose,titleRow,clamp,fmt,info} from './ui.js'
import {headAsset,lashTypes,dentalDefaults,lashDefaults} from '../portrait/head-properties.js'
import './dental-panel.css'

const localized=labelKey=>({labelKey,localizeLabel:true})
const caption=(ctx,name,key,contents)=>section(ctx,name,contents,true,null,'',message(key))
// Slot origins and orientations relative to the 336 x 257 editor preview.
const diagram={
  narrow:[-140,-30],recession:[-75,-30,1],canine:[-25,-30,1],length:[70,-15,1],
  upperShift:[70,-75],overbite:[120,-40],wear:[-100,40,1],spacing:[-25,70],
  lowerShift:[40,80],overjet:[130,20]
}

function materialFields(ctx,key,defaults){
  const get=()=>ctx.s.look[key]??defaults
  function write(values,phase='commit',panel=false){
    ctx.edit(s=>{s.look[key]={...get(),...values};s.look.shade='studio'},phase,{panel})
  }
  const prefix=key==='creatorLashes'?'lashes.field.':'dental.field.'
  const accessibleName=id=>t(key==='creatorLashes'?'lashes.accessibleField':'dental.accessibleField',
    {name:t(prefix+id).toLowerCase()})
  const field=(id,label=id)=>slider(ctx,{id,label,min:0,max:1,step:.001},()=>get()[id],(v,p)=>write({[id]:Math.fround(v)},p),
    {...localized(prefix+id),accessibleName:()=>accessibleName(id),places:3,continuous:true,saved:s=>s.look[key]?.[id]??defaults[id]})
  function tint(id){
    const labelKey=prefix+id
    const input=messageAttribute(attr(h('input'),{type:'color'}),'aria-label',labelKey),value=span('eye-hex')
    const update=phase=>write({[id]:[...new Color(input.value).toArray(),1]},phase)
    input.oninput=()=>update('drag')
    input.onchange=()=>update('end')
    ctx.watch(()=>{
      input.value='#'+new Color(...get()[id]).getHexString()
      value.textContent=input.value.toUpperCase()
    })
    const reset=tool('RotateCcw','',()=>write({[id]:structuredClone(ctx.origin.state.look[key]?.[id]??defaults[id])}))
    for(const attribute of ['title','aria-label'])messageAttribute(reset,attribute,'expression.controlReset',()=>({name:t(labelKey)}))
    return row(message(labelKey),div('eye-color',h('label','eye-color-input',input),value,reset),'color-row')
  }
  return {get,field,tint,write}
}

export function lashPanel(ctx){
  const m=materialFields(ctx,'creatorLashes',lashDefaults)
  const select=id=>ctx.edit(s=>{
    s.head.lashes=id
    s.look.creatorLashes??=structuredClone(lashDefaults)
    if(id==='default')s.look.creatorLashes.bEnableGrooms=true
    s.look.shade='studio'
  },'commit',{panel:true})
  const active=ctx.s.head.lashes||'default'
  const list=messageAttribute(attr(div('lash-tiles'),{role:'group'}),'aria-label','lashes.shape')
  for(const name of [...lashTypes,'default']){
    const key='lashes.style.'+name
    const pic=name==='none'?span('mk-off'):name==='default'?span('lash-default',message(key)):
      attr(h('img'),{src:headAsset(name+'-preview.png'),alt:'',draggable:false})
    const b=attr(pressed(h('button','mk-tile',pic),name===active),{type:'button'})
    for(const attribute of ['title','aria-label'])messageAttribute(b,attribute,key)
    b.dataset.lash=name;b.onclick=()=>select(name)
    list.append(b)
  }
  if(isRigged(ctx.s)){list.inert=true;messageAttribute(list,'title','facePanel.rigHint');list.style.opacity='.45'}
  const puck=span('lash-point')
  const pad=attr(div('lash-color',attr(h('img'),{src:headAsset('hair.png'),alt:'',draggable:false}),puck),
    {role:'group'})
  messageAttribute(pad,'aria-label','lashes.palette')
  ctx.watch(()=>{puck.style.left=m.get().Melanin*100+'%';puck.style.top=m.get().Redness*100+'%'})
  const pick=(e,phase)=>{
    const {x,y,width,height}=pad.getBoundingClientRect()
    m.write({Melanin:clamp((e.clientX-x)/width,0,1),Redness:clamp((e.clientY-y)/height,0,1)},phase)
  }
  pad.onpointerdown=e=>{if(e.button===0){pad.setPointerCapture(e.pointerId);pick(e,'drag')}}
  pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))pick(e,'drag')}
  pad.onpointerup=e=>{if(pad.hasPointerCapture(e.pointerId)){pad.releasePointerCapture(e.pointerId);pick(e,'end')}}
  pad.onpointercancel=()=>m.write({Melanin:m.get().Melanin,Redness:m.get().Redness},'end')
  const enabled=active!=='none'
  const controls=div('pad stack',titleRow(message('dental.lashes'),span('mk-selection',message('lashes.style.'+active)),
    messageTool('Focus','lashes.frame',()=>ctx.focus('eyes'))),list)
  if(enabled&&active!=='default')controls.append(toggle(message('lashes.enableGrooms'),m.get().bEnableGrooms,v=>m.write({bEnableGrooms:v},'commit',true)))
  if(enabled&&(active==='default'||m.get().bEnableGrooms))controls.append(
    m.field('UpperLength','Upper length'),m.field('LowerLength','Lower length'),
    m.field('FibreWidth','Thickness'),m.field('Curl'),m.field('Fan','Outer sweep'),m.field('Clumping'))
  if(enabled)controls.append(m.tint('DyeColor'),div('lash-picker',pad,div('lash-fields',m.field('Melanin'),m.field('Redness'))),m.field('Roughness'))
  return div('makeup-panel creator-eye-panel lash-panel',controls)
}

export function featurePanel(ctx){
  const lashes=ctx.featureTool==='lashes'
  const switcher=choose('Head model',[['teeth','Teeth','Smile'],['lashes','Eyelashes','Eye']],lashes?'lashes':'teeth',id=>{
    if(ctx.featureTool===id)return
    ctx.featureTool=id;ctx.teethVisible=true
    ctx.refreshDental();ctx.panel();ctx.repaint();ctx.focus(ctx.featureCrop())
  })
  messageAttribute(switcher,'aria-label','dental.headModel')
  for(const choice of switcher.children)setMessage(choice.lastElementChild,'dental.'+choice.dataset.id)
  const panel=div('param-body creator-eye-panel dental-panel',div('pad stack',switcher))
  if(lashes){panel.append(lashPanel(ctx));return panel}
  const data=()=>ctx.s.head.teeth
  const controls=ctx.body.head.teethControls
  const get=id=>controls.find(c=>c.id===id)
  const write=(c,v,phase='commit')=>ctx.edit(s=>{
    if(c.id==='variation')delete s.head.teeth.variant
    s.head.teeth[c.id]=Math.fround(v)
  },phase)
  const field=c=>slider(ctx,c,()=>data()[c.id]??0,(n,p)=>write(c,n,p),{
    ...localized('dental.field.'+c.id),
    places:c.id==='seed'?0:3,continuous:c.id!=='seed',saved:s=>s.head.teeth[c.id]??0,hover:on=>{
      if(diagram[c.id]&&on)highlight(c.id)
    }
  })
  const arch=messageAttribute(attr(div('dental-map',attr(h('img'),{src:headAsset('teeth.png'),alt:'',draggable:false})),
    {role:'group'}),'aria-label','dental.biteMap')
  const readout=span('dental-property'),num=span('dental-number')
  const highlights=new Map()
  function highlight(id){
    if(!diagram[id])return
    ctx.toothSelection=id
    for(const [k,b] of highlights)b.classList.toggle('picked',id===k)
    setMessage(readout,'dental.field.'+id)
    num.textContent=fmt(data()[id]??0,3)
  }
  for(const [id,[x,y,vertical]] of Object.entries(diagram)){
    const c=get(id)
    const b=attr(h('button','bite-handle'+(vertical?' vertical':'')),{
      type:'button',role:'slider','aria-orientation':vertical?'vertical':'horizontal',
      'aria-valuemin':c.min,'aria-valuemax':c.max
    })
    messageAttribute(b,'title','dental.field.'+id)
    messageAttribute(b,'aria-label','dental.diagram',()=>({name:t('dental.field.'+id)}))
    b.append(span('bite-axis'),span('bite-knob'))
    b.style.left=50+x/3.36+'%';b.style.top=50+y/2.57+'%'
    let grab
    function move(e,phase){
      if(!grab||grab.pointer!==e.pointerId)return
      const distance=vertical?grab.y-e.clientY:e.clientX-grab.x
      const next=grab.value+(e.shiftKey?.1:1)*distance*(c.max-c.min)/Math.max(60,arch.clientWidth*.27)
      const val=clamp(next,c.min,c.max)
      if(val!==grab.value||grab.dragging){
        grab.dragging=true;write(c,val,phase)
      }
      highlight(id)
    }
    b.onfocus=()=>highlight(id)
    b.onpointerenter=()=>{if(!arch.querySelector('.moving'))highlight(id)}
    b.onpointerdown=e=>{
      if(e.button!==0||grab)return
      b.setPointerCapture(e.pointerId)
      grab={pointer:e.pointerId,value:data()[id]??0,x:e.clientX,y:e.clientY}
      b.classList.add('moving');highlight(id)
    }
    b.onpointermove=e=>move(e,'drag')
    b.onpointerup=e=>{
      if(grab?.pointer!==e.pointerId)return
      move(e,'end');grab=null;b.releasePointerCapture(e.pointerId);b.classList.remove('moving')
    }
    b.onlostpointercapture=()=>{if(grab?.dragging)write(c,data()[id]??0,'end');grab=null;b.classList.remove('moving')}
    b.ondblclick=()=>write(c,0)
    b.onkeydown=e=>{
      const delta={ArrowRight:1,ArrowUp:1,ArrowDown:-1,ArrowLeft:-1}[e.key]
      if(delta==null&&!['Home','End'].includes(e.key))return
      e.preventDefault();e.stopPropagation()
      write(c,delta?clamp((data()[id]??0)+delta*(e.shiftKey?.001:.01),c.min,c.max):e.key==='Home'?c.min:c.max)
    }
    ctx.watch(()=>{
      const n=data()[id]??0
      b.setAttribute('aria-valuenow',String(n))
      b.style.setProperty('--bite-pos',((n-c.min)/(c.max-c.min)-.5)*70+'px')
    })
    highlights.set(id,b);arch.append(b)
  }
  ctx.watch(()=>highlight(ctx.toothSelection??'length'))
  const show=toggle(message('dental.showTeeth'),ctx.teethVisible!==false,on=>{
    ctx.teethVisible=on;ctx.refreshDental();ctx.panel(true);ctx.repaint()
  })
  const modes=choose('Dental preview',[['','Inspect'],['smile','Smile'],['laugh','Laugh']],ctx.dentalPose||'',id=>{
    ctx.dentalPose=id;ctx.teethVisible=true;ctx.refreshDental();ctx.panel(true);ctx.repaint()
  })
  messageAttribute(modes,'aria-label','dental.preview')
  for(const choice of modes.children)setMessage(choice.lastElementChild,choice.dataset.id?'expression.preset.'+choice.dataset.id:'dental.inspect')
  const preview=div('pad stack',div('dental-tools',show,messageTool('Focus','dental.frameMouth',()=>ctx.focus('mouth'))),modes)
  if(ctx.teethVisible!==false&&!ctx.dentalPose){
    preview.append(field({id:'jawOpen',label:'Jaw open',min:0,max:1,step:.001}))
    if(!isRigged(ctx.s))preview.append(arch,div('bite-summary',readout,num,
      messageTool('RotateCcw','dental.resetSelected',()=>write(get(ctx.toothSelection),ctx.origin.state.head.teeth[ctx.toothSelection]??0))))
  }
  panel.append(preview)
  const m=materialFields(ctx,'creatorDental',dentalDefaults)
  const tones=enamelControls.map(c=>slider(ctx,c,()=>m.get()[c.id]??0,(v,p)=>m.write({[c.id]:v},p),
    {...localized('dental.field.'+c.id),saved:s=>s.look.creatorDental?.[c.id]??0}))
  let switched=false
  const smile=smileControls.map(c=>slider(ctx,c,()=>ctx.s.head.smileStyle?.[c.id]??0,(v,p)=>{
    if(!ctx.dentalPose||ctx.teethVisible===false){
      ctx.dentalPose='smile';ctx.teethVisible=true
      for(const b of modes.children)pressed(b,b.dataset.id==='smile')
      show.querySelector('input').checked=true
      // Keep the active stepper under the pointer while dragging.
      switched=true
    }
    ctx.edit(s=>{(s.head.smileStyle??={})[c.id]=v},p,{panel:switched})
  },{...localized('dental.field.'+c.id),saved:s=>s.head.smileStyle?.[c.id]??0}))
  if(!isRigged(ctx.s))panel.append(caption(ctx,'Smile style','dental.smileStyle',[smile[0],info(message('dental.smileHint')),...smile.slice(1)]))
  panel.append(caption(ctx,'Teeth material','dental.material',[...tones,info(message('dental.materialHint')),
    m.tint('TeethColor'),m.tint('GumColor'),m.tint('PlaqueColor'),m.field('PlaqueAmount','Plaque amount')]))
  if(isRigged(ctx.s)){
    preview.append(info(message('facePanel.rigHint')))
  }else{
    const styles=div('dental-styles',Object.keys(dentalPresets).map(name=>messageButton('dental.preset.'+name,
      ()=>ctx.edit(s=>setDentalPreset(s.head,name),'commit',{panel:true}),'','secondary')))
    const identity=[styles,...crownControls.map(field),field(get('length')),field(get('spacing')),field(get('canine')),field(get('variation'))]
    if(data().variant!=null){
      const legacy=info(message('dental.legacyVariation',{number:data().variant}))
      ctx.watch(()=>legacy.hidden=data().variant==null);identity.push(legacy)
    }
    panel.append(caption(ctx,'Dental identity','dental.identity',identity),
      caption(ctx,'Bite and wear','dental.bite',controls.filter(c=>!['length','spacing','canine','variation'].includes(c.id)).map(field)))
  }
  return panel
}
