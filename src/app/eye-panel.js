import {eyeFields,eyeLook,paintEye,materialPreset,readMaterialPreset,applyMaterialPreset,opticalKeys} from '../portrait/eye-settings.js'
import {message,messageAttribute,messageButton,messageTool,setMessage} from '../i18n/dom.js'
import {t} from '../i18n/index.js'
import {headPanel} from './face-panel.js'
import {gazePad,setGaze} from './gaze.js'
import {Color} from 'three'
import {div,h,span,button,tool,toggle,select,choose,row,info,component,slider,section,pressed,fmt,attr,clamp,download,readFile,slug} from './ui.js'
import {eyePresets,eyeLimits,eyePatterns,eyeAsset,eyeMatches,checkedPair,creatorEyesOn,
  editedPair,pairFor,eyeSide,defaultEyes,namedEyes} from '../portrait/creator-eyes.js'
import {prepareEyeMaps,hasEyeMaps} from '../portrait/eye-atlas.js'
import './eye-panel.css'
const proceduralPairs=[
  materialPreset({eyeColor:'#648db4',eyeInnerMix:54,eyeSeed:7212,eyeFractal:78,eyeFibres:69,eyePupil:25,eyeCrypts:71},'Blue amber'),
  materialPreset({eyeColor:'#597d66',eyeInnerColor:'#b4b77d',eyeInnerMix:46,eyeSeed:230,eyeFurrows:74,eyeRing:69,eyeRelief:64},'Jade'),
  materialPreset({eyeColor:'#684522',eyeInnerColor:'#e0a053',eyeInnerMix:49,eyeSeed:419,eyeFibres:82,eyeCrypts:59,eyeWetness:76},'Chestnut')
]
const key='ultrahuman.eye-presets.v1'
const selected=s=>pairFor(s.look,s.preset)
const hex=c=>'#'+new Color(...c).getHexString()
const savedEyes=()=>{
  try{return JSON.parse(localStorage.getItem(key)||'[]').map(readMaterialPreset)}catch{return []}
}
function store(ctx,all){
  try{localStorage.setItem(key,JSON.stringify(all));ctx.panel(true);return true}
  catch{ctx.notify(t('eyePreset.storageFull'),true);return false}
}
const label=(name,id=0)=>name+' '+String(id).padStart(3,'0')
function localizeSlider(control,key){
  const values=()=>({name:t(key)})
  setMessage(control.querySelector('.param-label'),key)
  messageAttribute(control.querySelector('input[type=range]'),'aria-label',key)
  messageAttribute(control.querySelector('input[type=number]'),'aria-label','expression.controlValue',values)
  for(const [selector,action] of [
    ['.pg-stepper-arrow:first-child','expression.controlDecrease'],
    ['.pg-stepper-arrow:last-child','expression.controlIncrease'],
    ['.reset-value','expression.controlReset']
  ]){
    const button=control.querySelector(selector)
    if(button){
      messageAttribute(button,'aria-label',action,values)
      if(selector!=='.reset-value')messageAttribute(button,'title',action,values)
    }
  }
  return control
}
export function eyePanel(ctx){
  const panel=div('param-body creator-eye-panel')
  const current=()=>selected(ctx.s)
  const side=ctx.eyeSelection??='both'
  const active=side==='both'?['left','right']:[side]
  const read=()=>current()[eyeSide(side)]
  const enabled=creatorEyesOn(ctx.s.look)
  const switches=choose('Edit eyes',[['both','Both'],['left','Left'],['right','Right']],side,v=>{
    ctx.eyeSelection=v;ctx.panel(true);ctx.focus('eyes')
  })
  messageAttribute(switches,'aria-label','eyeMaterial.edit')
  messageAttribute(switches,'title','eyeMaterial.sides')
  const sideLabels={both:'reference.view.Both',left:'reference.view.Left',right:'reference.view.Right'}
  for(const choice of switches.children)setMessage(choice.lastElementChild,sideLabels[choice.dataset.id])
  const frame=messageTool('Focus','eyeMaterial.frameEyes',()=>ctx.focus('eyes'))
  const face=messageTool('ScanFace','eyeMaterial.frameFace',()=>ctx.focus('head'))
  if(ctx.sub==='Motion'){
    const target=gazePad(()=>ctx.s.head.expression,(x,y,p)=>ctx.edit(s=>setGaze(s.head,x,y),p))
    ctx.watch(target.refresh)
    const pose=ctx.body.head.expressions.filter(c=>c.group==='Eyes').map(c=>{
      const key='expression.control.'+c.id
      return localizeSlider(component(ctx,c,s=>s.head.expression,{labelKey:key}),key)
    })
    panel.append(div('pad stack',ctx.eyes.control,target.root),section(ctx,'Eye pose',pose,true,null,'',message('eyeMaterial.pose')))
    return panel
  }
  if(ctx.sub!=='Presets')panel.append(div('eye-toolbar',switches,face,frame))
  if(ctx.sub==='Shape'){
    panel.append(headPanel(ctx))
    return panel
  }
  const edit=(write,phase='commit',rerender=false)=>{
    const live=phase==='drag'&&ctx.s.look.shade==='studio'&&!ctx.comparing
    ctx.edit(s=>{
      write(s.look)
      s.look.shade='studio'
      if(live){
        ctx.stage.figure.portrait.previewEyes(s.look)
        ctx.stage.render()
      }
    },phase,{panel:rerender,scene:!live})
  }
  const applyPreset=async preset=>{
    if(ctx.loading)return
    const next=preset.eyes,s=ctx.s
    if(next&&!hasEyeMaps(next))await ctx.task(t('eyeMaterial.loading'),async()=>{
      try{await prepareEyeMaps(next)}
      catch(error){throw Error(t('eyeMaterial.loadFailed'),{cause:error})}
    })
    if(s!==ctx.s||next&&!hasEyeMaps(next))return
    edit(look=>applyMaterialPreset(look,preset),'commit',true)
  }
  const setPair=value=>applyPreset({eyes:checkedPair(value)})
  const set=(g,values,phase='commit',rebuild=false)=>{
    const next=editedPair(current(),side,g,values)
    if(!hasEyeMaps(next))return setPair(next)
    edit(look=>{look.creatorEyes=next},phase,rebuild)
  }
  if(ctx.sub==='Presets')return presetsPanel(ctx,panel,current,enabled,setPair,applyPreset)
  const sourcePicker=choose('Eye material',[['studio','Procedural'],['creator','Creator']],enabled?'creator':'studio',id=>{
    if(enabled===(id==='creator'))return
    if(id==='creator')setPair(current())
    else edit(look=>{look.eyeSource='studio'},'commit',true)
  })
  messageAttribute(sourcePicker,'aria-label','eyeMaterial.source')
  for(const choice of sourcePicker.children)setMessage(choice.lastElementChild,'eyeMaterial.'+choice.dataset.id)
  panel.append(div('eye-line eye-source',span('',message('eyeMaterial.material')),sourcePicker))
  if(ctx.s.look.shade!=='studio')panel.append(div('pad',messageButton('eyeMaterial.view',()=>ctx.shade('studio'),'Eye','secondary fill')))
  const readField=id=>eyeLook(ctx.s.look,side==='right'?'right':'left')[id]??eyeFields[id].default
  const change=(id,value,phase)=>edit(look=>{
    if(id==='eyeInnerColor'&&phase==='drag'&&!readField('eyeInnerMix'))paintEye(look,side,'eyeInnerMix',65)
    paintEye(look,side,id,value)
  },phase)
  const field=id=>{
    const c=eyeFields[id]
    const label='eyeMaterial.'+id
    const fieldLabel=()=>({name:t(label)})
    const values=s=>active.map(k=>eyeLook(s.look,k)[id]??c.default)
    const restore=base=>edit(look=>{
      const v=values(base)
      if(side==='both'&&v[0]===v[1])paintEye(look,side,id,v[0])
      else active.forEach((k,i)=>paintEye(look,k,id,v[i]))
    })
    const reset=()=>restore(ctx.origin.state)
    if(typeof c.default==='string'){
      const input=messageAttribute(attr(h('input'),{type:'color'}),'aria-label',label),out=span('eye-hex')
      input.oninput=()=>change(id,input.value,'drag')
      input.onchange=()=>change(id,input.value,'end')
      ctx.watch(()=>{input.value=readField(id);out.textContent=input.value.toUpperCase()})
      const resetButton=tool('RotateCcw','',reset)
      messageAttribute(resetButton,'title','expression.controlReset',fieldLabel)
      messageAttribute(resetButton,'aria-label','expression.controlReset',fieldLabel)
      return row(message(label),div('eye-color',h('label','eye-color-input',input),out,resetButton),'color-row')
    }
    return localizeSlider(slider(ctx,{...c,unit:id==='eyeRotation'?'°':'%'},()=>readField(id),(v,p)=>change(id,v,p),{saved:values,restore,labelKey:label}),label)
  }
  if(ctx.sub==='Optics')panel.append(section(ctx,'Reflections and depth',opticalKeys.map(field),true,null,'',message('eyeMaterial.optics')))
  if(!enabled){
    if(ctx.sub==='Iris'){
      const palette=div('eye-swatches')
      for(const color of ['#372222','#613722','#845229','#b07c3d','#757442','#498369','#648db4','#8999a0']){
        const b=messageAttribute(attr(h('button','swatch'),{type:'button',title:color}),'aria-label','eyeMaterial.swatch',{color})
        b.style.background=color
        b.onclick=()=>change('eyeColor',color)
        ctx.watch(()=>pressed(b,readField('eyeColor')===color))
        palette.append(b)
      }
      const seed=messageAttribute(attr(h('input','eye-number'),{type:'number',min:0,max:99999,step:1}),'aria-label','eyeMaterial.eyeSeed')
      ctx.watch(()=>{if(document.activeElement!==seed)seed.value=readField('eyeSeed')})
      seed.onkeydown=e=>{if(e.key==='Enter')seed.blur()}
      seed.onchange=()=>{
        if(Number.isFinite(seed.valueAsNumber))change('eyeSeed',clamp(Math.round(seed.valueAsNumber),0,99999))
        seed.value=readField('eyeSeed')
      }
      const variation=row(message('eyeMaterial.eyeSeed'),div('eye-line',seed,
        messageTool('RefreshCw','eyeMaterial.newPattern',()=>change('eyeSeed',1+Math.floor(Math.random()*99999))),
        messageTool('RotateCcw','eyeMaterial.resetPattern',()=>edit(look=>{for(const k of active)paintEye(look,k,'eyeSeed',eyeLook(ctx.origin.state.look,k).eyeSeed??0)}))),'eye-seed')
      panel.append(section(ctx,'Iris color',[palette,field('eyeColor'),field('eyeInnerColor'),field('eyeInnerMix')],true,null,'',message('eyeMaterial.eyeColor')),
        section(ctx,'Iris and pupil',['eyeIris','eyePupil','eyeRing'].map(field),true,null,'',message('eyeMaterial.irisPupil')),
        section(ctx,'Iris texture',[variation,...['eyeRotation','eyeFibres','eyeFractal','eyeCrypts','eyeFurrows','eyeRelief'].map(field)],true,null,'',message('eyeMaterial.texture')))
    }else panel.append(section(ctx,'Sclera',['eyeVeins','eyeVesselReach'].map(field),true,null,'',message('eyeMaterial.sclera')))
    return panel
  }
  if(side==='both'&&!eyeMatches(current(),{EyeLeft:read(),EyeRight:read()})){
    panel.append(div('pad',info(message('eyeCreator.asymmetric'))))
  }
  return creatorPanel(ctx,panel,read,set,active,edit)
}

function presetsPanel(ctx,panel,current,enabled,setPair,applyPreset){
  const stored=savedEyes()
  const saveName=attr(h('input','eye-preset-name'),{type:'text',maxlength:72})
  messageAttribute(saveName,'aria-label','eyePreset.name')
  messageAttribute(saveName,'placeholder','eyePreset.placeholder')
  saveName.value=ctx.s.name+' '+String(stored.length+1).padStart(2,'0')
  const name=()=>saveName.value.trim()||label('Eyes',stored.length+1)
  const user=div('eye-user')
  for(const [i,p] of stored.entries()){
    const apply=button(p.name,()=>applyPreset(p),'Eye','eye-saved')
    apply.title=p.name
    const downloadPreset=tool('Download','',()=>download(JSON.stringify(p,null,2),slug(p.name)+'.eyes.json','application/json'))
    const deletePreset=tool('Trash2','',()=>store(ctx,stored.filter((_,j)=>j!==i)))
    for(const attribute of ['aria-label','title']){
      messageAttribute(downloadPreset,attribute,'eyePreset.downloadNamed',{name:p.name})
      messageAttribute(deletePreset,attribute,'eyePreset.deleteNamed',{name:p.name})
    }
    user.append(div('eye-line',apply,downloadPreset,deletePreset))
  }
  const save=messageButton('eyePreset.save',()=>{
    const entry=materialPreset(ctx.s.look,name())
    if(store(ctx,[entry,...stored]))ctx.notify(t('eyePreset.saved',{name:entry.name}))
  },'Save','secondary')
  const write=messageTool('Download','eyePreset.download',()=>download(JSON.stringify(materialPreset(ctx.s.look,name()),null,2),slug(name())+'.eyes.json','application/json'))
  const load=messageTool('Upload','eyePreset.load',async()=>{
    const file=await readFile('.json')
    if(!file)return
    let entry
    try{
      if(file.size<=128000)entry=readMaterialPreset(await file.text())
    }catch{}
    if(!entry){ctx.notify(t('eyePreset.invalidFile'),true);return}
    saveName.value=entry.name
    try{await applyPreset(entry)}
    catch(error){ctx.error(Error(t('eyePreset.applyFailed'),{cause:error}))}
  })
  const grid=div('eye-grid')
  let pick=eyePresets.findIndex(v=>enabled&&eyeMatches(current(),v))
  const selection=span('','')
  const apply=messageButton('eyePreset.applyPair',()=>{if(pick>=0)setPair(eyePresets[pick])},'Check','link')
  const presetValues=i=>({number:String(i+1).padStart(2,'0')})
  let lastPick
  const refreshPick=()=>{
    for(const [i,el] of [...grid.children].entries()){
      pressed(el,i===pick)
      el.classList.toggle('applied',creatorEyesOn(ctx.s.look)&&eyeMatches(eyePresets[i],current()))
    }
    if(pick!==lastPick){
      setMessage(selection,pick===-1?'eyePreset.selectHint':'eyePreset.stock',pick===-1?undefined:presetValues(pick))
      lastPick=pick
    }
    apply.disabled=pick===-1
  }
  for(const [i,entry] of eyePresets.entries()){
    const thumb=attr(h('img'),{src:eyeAsset('preset-'+String(i+1).padStart(2,'0')+'.webp'),alt:'',draggable:false})
    const tile=attr(h('button','eye-tile',thumb,span('',String(i+1).padStart(2,'0'))),{type:'button'})
    for(const attribute of ['aria-label','title'])messageAttribute(tile,attribute,'eyePreset.stock',presetValues(i))
    tile.onclick=e=>{pick=i;refreshPick();if(!e.detail)setPair(entry)}
    tile.ondblclick=()=>setPair(entry)
    grid.append(tile)
  }
  ctx.watch(refreshPick)
  const base=namedEyes(ctx.s.preset)
  const restore=messageButton(base?'eyePreset.character':'eyePreset.defaults',()=>setPair(base||defaultEyes),'RotateCcw','link')
  const library=section(ctx,'My eye presets',[user,div('eye-line',saveName,load,write),save],true,span('eye-count',String(stored.length)),'',message('eyePreset.mine'))
  const pairs=div('eye-pairs',proceduralPairs.map((p,i)=>{
    const b=messageButton(['eyePreset.blueAmber','eyePreset.jade','eyePreset.chestnut'][i],()=>applyPreset(p),'','secondary')
    const dot=span('eye-sample')
    dot.style.background='radial-gradient(#181313 23%, '+p.left.eyeInnerColor+' 29%, '+p.left.eyeColor+' 52%, #211d1b 70%)'
    b.prepend(dot)
    return b
  }))
  panel.append(section(ctx,'Procedural pairs',[pairs],true,null,'',message('eyePreset.proceduralPairs')),
    section(ctx,'Creator pairs',[grid,div('eye-line',selection,apply),restore],true,null,'',message('eyePreset.creatorPairs')),
    library,div('pad',info(message('eyePreset.pairHint'))))
  return panel
}

function creatorPanel(ctx,panel,read,set,active,edit){
  const raw=!!ctx.rawEyes
  const restore=(group,...keys)=>edit(look=>{
    const pair=structuredClone(selected(ctx.s))
    const saved=selected(ctx.origin.state)
    for(const side of active){
      const eye=eyeSide(side)
      for(const key of keys)pair[eye][group][key]=structuredClone(saved[eye][group][key])
    }
    look.creatorEyes=pair
  })
  const props=(g,k)=>{
    const key='eyeCreator.'+k
    const [lo,hi]=eyeLimits[g][k]
    const readValue=()=>read()[g][k]
    const toField=x=>raw?x:(x-lo)/(hi-lo)
    const save=(x,phase)=>set(g,{[k]:Math.fround(raw?x:lo+x*(hi-lo))},phase)
    const tooltip=()=>({name:t(key),value:fmt(readValue(),5),lo,hi})
    const control=slider(ctx,{id:'eye-'+k,label:t(key),min:raw?lo:0,max:raw?hi:1,step:raw?.001:.01},
      ()=>clamp(toField(readValue()),raw?lo:0,raw?hi:1),save,{
        saved:s=>active.map(side=>toField(selected(s)[eyeSide(side)][g][k])),
        restore:()=>restore(g,k),places:raw?4:3,continuous:true,labelKey:key,
        title:()=>t('eyeCreator.range',tooltip())
      })
    messageAttribute(control,'title','eyeCreator.range',tooltip)
    return localizeSlider(control,key)
  }
  const color=(g,k,disabled=false)=>{
    const key='eyeCreator.'+k
    const input=messageAttribute(attr(h('input'),{type:'color'}),'aria-label',key),out=span('eye-hex')
    input.disabled=disabled
    const put=phase=>{if(!disabled)set(g,{[k]:[...new Color(input.value).toArray(),1]},phase)}
    input.oninput=()=>put('drag');input.onchange=()=>put('end')
    const reset=tool('RotateCcw','',()=>restore(g,k));reset.disabled=disabled
    for(const attribute of ['title','aria-label'])messageAttribute(reset,attribute,'expression.controlReset',()=>({name:t(key)}))
    ctx.watch(()=>{input.value=hex(read()[g][k]);out.textContent=input.value.toUpperCase()})
    return row(message(key),div('eye-color',h('label','eye-color-input',input),out,reset),'color-row'+(disabled?' muted':''))
  }
  const iris=k=>props('Iris',k)
  const colorPlane=prefix=>{
    const key='eyeCreator.'+prefix,u=prefix+'ColorU',v=prefix+'ColorV'
    const name=()=>({name:t(key)})
    const dot=h('i'),map=attr(div('iris-plane',dot),{role:'group',tabindex:0})
    messageAttribute(map,'aria-label','eyeCreator.colorField',name)
    map.style.backgroundImage='url("'+eyeAsset('picker.png')+'")'
    const field=(k,label)=>{
      const input=attr(h('input','eye-number'),{type:'number',min:0,max:1,step:'any'})
      messageAttribute(input,'aria-label','eyeCreator.coordinate',()=>({...name(),axis:label}))
      ctx.watch(()=>{if(document.activeElement!==input)input.value=fmt(read().Iris[k],4)})
      input.onkeydown=e=>{if(e.key==='Enter')input.blur();if(e.key==='Escape'){input.value=fmt(read().Iris[k],4);input.blur()}}
      input.onchange=()=>{if(Number.isFinite(input.valueAsNumber))set('Iris',{[k]:clamp(input.valueAsNumber,0,1)});input.value=fmt(read().Iris[k],4)}
      return h('label','',span('',label),input)
    }
    const mark=()=>{
      dot.style.left=read().Iris[u]*100+'%';dot.style.top=read().Iris[v]*100+'%'
    }
    ctx.watch(mark)
    const drag=(e,phase)=>{
      const r=map.getBoundingClientRect()
      set('Iris',{[u]:Math.fround(clamp((e.clientX-r.left)/r.width,0,1)),[v]:Math.fround(clamp((e.clientY-r.top)/r.height,0,1))},phase)
    }
    map.onpointerdown=e=>{if(e.button===0){e.preventDefault();map.setPointerCapture(e.pointerId);drag(e,'drag')}}
    map.onpointermove=e=>{if(map.hasPointerCapture(e.pointerId))drag(e,'drag')}
    map.onpointerup=e=>{if(map.hasPointerCapture(e.pointerId)){map.releasePointerCapture(e.pointerId);drag(e,'end')}}
    map.onpointercancel=()=>set('Iris',{},'end')
    map.onkeydown=e=>{
      const direction={ArrowLeft:[u,-1],ArrowRight:[u,1],ArrowUp:[v,-1],ArrowDown:[v,1]}[e.key]
      if(!direction)return
      const [k,d]=direction;e.preventDefault();e.stopPropagation()
      set('Iris',{[k]:clamp(read().Iris[k]+d*(e.shiftKey?.05:.005),0,1)})
    }
    const reset=tool('RotateCcw','',()=>restore('Iris',u,v))
    for(const attribute of ['title','aria-label'])messageAttribute(reset,attribute,'expression.controlReset',name)
    return div('eye-uv',div('eye-line',span('',message(key)),reset),map,
      div('eye-coord',field(u,'U'),field(v,'V')))
  }
  const mode=choose('',[['norm','Slider'],['raw','Material']],raw?'raw':'norm',v=>{ctx.rawEyes=v==='raw';ctx.panel(true)})
  messageAttribute(mode,'aria-label','eyeCreator.valuesLabel')
  for(const choice of mode.children)setMessage(choice.lastElementChild,'eyeCreator.'+choice.dataset.id)
  panel.append(div('eye-line eye-source',span('',message('eyeCreator.values')),mode))
  if(ctx.sub==='Optics'){
    const sclera=k=>props('Sclera',k)
    const tint=read().Sclera.bUseCustomTint
    panel.append(section(ctx,'Cornea',[props('Cornea','Size'),props('Cornea','LimbusSoftness'),color('Cornea','LimbusColor')],true,null,'',message('eyeCreator.cornea')),
    section(ctx,'Sclera',[sclera('Rotation'),toggle(message('eyeCreator.customTint'),tint,v=>set('Sclera',{bUseCustomTint:v},'commit',true)),
      color('Sclera','Tint',!tint),sclera('TransmissionSpread'),color('Sclera','TransmissionColor'),
      sclera('VascularityIntensity'),sclera('VascularityCoverage')],true,null,'',message('eyeMaterial.sclera')))
    return panel
  }
  const pattern=div('iris-grids')
  for(const [index,id] of eyePatterns.entries()){
    const image=attr(h('img'),{src:eyeAsset('pattern-'+(index+1)+'.webp'),alt:'',draggable:false})
    const tile=attr(h('button','iris-pattern',image),{type:'button'})
    for(const attribute of ['aria-label','title'])messageAttribute(tile,attribute,'eyeCreator.pattern',{number:index+1})
    tile.onclick=()=>set('Iris',{IrisPattern:id})
    ctx.watch(()=>pressed(tile,read().Iris.IrisPattern===id))
    pattern.append(tile)
  }
  const blend=select('',['Radial','Structural'],read().Iris.BlendMethod,v=>set('Iris',{BlendMethod:v}))
  const blendSelect=messageAttribute(blend.querySelector('select'),'aria-label','eyeCreator.blendMethod')
  for(const option of blendSelect.options)setMessage(option,'eyeCreator.'+option.value)
  panel.append(section(ctx,'Iris',[pattern,iris('IrisRotation'),div('eye-split',colorPlane('Primary'),colorPlane('Secondary')),
      iris('ColorBlend'),row(message('eyeCreator.blendMethod'),blend),
      iris('ColorBlendSoftness'),iris('ShadowDetails'),iris('LimbalRingSize'),
      iris('LimbalRingSoftness'),color('Iris','LimbalRingColor'),iris('GlobalSaturation'),color('Iris','GlobalTint')],true,null,'',message('eyeCreator.iris')),
    section(ctx,'Pupil',[props('Pupil','Dilation'),props('Pupil','Feather')],true,null,'',message('eyeCreator.pupil')))
  return panel
}
