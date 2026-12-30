import {message,messageAttribute,messageButton,messageTool,setMessage} from '../../i18n/dom.js'
import {t} from '../../i18n/index.js'
import {attr,button,div,h,icon,pressed,select,span} from '../../app/ui.js'
import {links,rf,library} from './geometry.js'
import {measureHead,solveBalance} from './solver.js'
import {fitRF,fitSteps,rfFrame,extra,groups} from './rf.js'
import {browSamples} from './brows.js'
import {drawGuide} from './overlay.js'
import './panel.css'

const key='forma.balance.reference.1'
function saved(){
  try{
    const v=JSON.parse(localStorage.getItem(key))
    if(links.every(({key:k})=>Number.isFinite(v?.[k])&&v[k]>.05&&v[k]<1.3))return v
  }catch{}
}
const percent=x=>(100*x).toFixed(1)
const row=(...items)=>div('bal-line',...items)
const feature=key=>({name:t('balance.feature.'+key)})
const signed=value=>(value>0?'+':'')+value
function sliderName({key,label,side}){
  const messageKey=['anatomy.','faceEdit.shape.','eyeShape.'].map(prefix=>prefix+key).find(key=>t(key)!==key)
  const name=messageKey?t(messageKey):label
  return side?t(side==='left'?'faceMarker.side.L':'faceMarker.side.R',{name}):name
}
export function faceBalance({rig,data,current,look=()=>({}),paint,apply,preview,front}){
  const root=div('face-balance')
  const enabled=new Set([...links.map(x=>x.key),...extra.filter(k=>k!=='brows'&&k!=='thickness')])
  const refs={mask:rf,library,saved:saved()}
  let mode='Off',source='mask',opacity=78,strength=100,visible=true,holding=null
  let job,frame,baseline,actual,frozen,fit,live=false,proposal,preset,showErrors=false
  const alignment={scale:100,offset:0,lift:0}
  let lastKey,ratios,previewRatios,stencil=true,solution,viewOK=true
  const trigger=messageButton('balance.title',()=>setMode(mode==='Off'?'Guides':'Off'),'VenetianMask','balance-trigger')
  const body=div('bal-body')
  const note=attr(div('bal-note'),{role:'status'})
  const warning=div('bal-warning',message('balance.frontWarning'))
  const instructions=div('bal-info')
  const help=h('details','bal-help',h('summary','',message('balance.help')),
    h('p','',message('balance.helpGuides')),
    h('p','',message('balance.helpMeasure')),
    h('p','',message('balance.helpTargets')))
  const triggerState=span('bal-state')
  trigger.append(triggerState)
  root.append(trigger,body)
  const modes=['Off','Guides','Auto'].map(id=>attr(messageButton('balance.mode.'+id,()=>setMode(id)),{'data-mode':id}))
  const show=messageTool('Eye','balance.show',()=>{visible=!visible;refresh();paint()})
  const mask=messageButton('balance.mask',()=>{stencil=!stencil;refresh();paint()},'VenetianMask')
  const reference=select('Balance reference',[],'',v=>{
    if(v==='snapshot')refs.snapshot={...read()}
    source=v;stencil=v==='mask';reset()
  })
  const selector=messageAttribute(reference.querySelector('select'),'aria-label','balance.reference')
  function options(){
    const options=['mask','library','snapshot','saved','custom'].filter(id=>id==='snapshot'||refs[id]).map(id=>{
      const option=new Option('',id)
      setMessage(option,id==='mask'?'balance.mask':'balance.source.'+(id==='snapshot'&&source==='snapshot'?'captured':id))
      return option
    })
    selector.replaceChildren(...options)
    selector.value=source
  }
  function read(){
    const head=current(),style=look(),id=JSON.stringify([head,style.frame,style.browLength,style.browSoftness,style.browDensity])
    if(lastKey!==id){
      const m=measureHead(rig,data,head)
      ratios=m.ratios;actual=m.p
      if(!frame||preset!==head.preset){
        baseline=m.p;frozen=null;preset=head.preset
        frame=rfFrame(baseline,rig.mirrorVertex,alignment)
      }
      fit=null;job=null
      if(live){live=false;previewRatios=null;proposal=null;preview(null)}
      lastKey=id;solution=null;note.textContent=''
    }
    return ratios
  }
  function reset(messageKey='',keepTrial=false){
    if(!keepTrial)trial=0
    end();fit=null
    solution=null
    options();refresh();paint()
    if(messageKey)setMessage(note,messageKey)
    else note.textContent=''
  }
  function setMode(v){
    end();mode=v;visible=true
    if(mode!=='Off')read()
    reset()
    if(mode!=='Off'&&!viewOK)front()
  }
  function range(key,value,onchange){
    const input=attr(h('input'),{type:'range',min:0,max:100,step:1})
    messageAttribute(input,'aria-label','balance.rangeLabel',()=>({name:t(key)}))
    const out=h('output')
    input.value=value;out.textContent=value+'%'
    input.oninput=()=>{out.textContent=input.value+'%';onchange(+input.value)}
    return h('label','bal-slider',span('',message(key)),input,out)
  }
  const lock=messageButton('balance.lock',()=>{
    if(enabled.has('outline'))enabled.delete('outline')
    else enabled.add('outline')
    reset()
  },'LockKeyhole','','balance.lockTip')
  const table=div('bal-table'),measurement=span('',message('balance.current'))
  table.append(span('',message('balance.adjust')),span('',message('balance.relationship')),measurement,span('',message('balance.target')))
  const fields=links.map(({key})=>{
    const input=attr(h('input'),{type:'checkbox'})
    messageAttribute(input,'aria-label','balance.adjustLabel',()=>feature(key))
    input.checked=enabled.has(key)
    input.onchange=()=>{if(input.checked)enabled.add(key);else enabled.delete(key);reset()}
    const label=h('label','',message('balance.feature.'+key))
    label.onclick=()=>input.click()
    const value=h('output')
    const target=attr(h('input'),{type:'number',min:6,max:125,step:.1})
    messageAttribute(target,'aria-label','balance.targetLabel',()=>feature(key))
    target.onchange=()=>{
      const n=target.valueAsNumber
      if(n>=6&&n<=125){
        refs.custom={...refs[source],[key]:n/100}
        source='custom';stencil=false
      }
      target.value=percent(refs[source][key])
      reset()
    }
    target.onkeydown=e=>{if(e.key==='Enter')target.blur()}
    table.append(input,label,value,target)
    return {key,value,target,input}
  })
  const capture=messageTool('Focus','balance.capture',()=>{
    refs.snapshot={...read()};source='snapshot';stencil=false;reset('balance.captured')
  })
  const store=messageTool('Save','balance.save',()=>{
    try{
      localStorage.setItem(key,JSON.stringify(refs[source]))
      refs.saved={...refs[source]};reset('balance.saved')
    }catch{setMessage(note,'balance.storage')}
  })
  function solve(before,driver){
    return solveBalance({rig,data,head:current(),target:refs[source],enabled,strength,before,driver})
  }
  function showSolution(result){
    const entries=Object.entries(result.values)
    const details=entries.flatMap(([key,value],i)=>{
      const values=()=>({name:Object.hasOwn(groups,key)?feature(key).name:t('faceEdit.shape.'+key),value:signed(value)})
      return [...(i?[' · ']:[]),message('balance.changedValue',values)]
    })
    if(result.messageKey)details.push(...(entries.length?[' ']:[]),message(result.messageKey))
    note.replaceChildren(...details)
  }
  function suggestion(){
    read()
    if(source==='mask'){
      fit??=fitRF({rig,data,head:current(),enabled,frame,look:look()})
      const q=fit?.at(strength)
      if(!q){
        setMessage(note,fit?'balance.blocked':'balance.selectFeature')
        return null
      }
      const limits=fit.changes.filter(c=>c.limit).length
      note.replaceChildren(message('balance.fitSummary',{sliders:fit.changes.length,passes:fit.history.length-1}),
        ...(limits?[message('balance.atLimit',{count:limits})]:[]),...(fit.blocked?[message('balance.safety')]:[]))
      changeList.replaceChildren(...fit.changes.map(c=>div('bal-change',
        span('',message('control.accessibleName',()=>({name:sliderName(c)}))),
        span('',signed(Number((c.delta*strength/100).toFixed(2)))))))
      return q
    }
    solution??=solve()
    showSolution(solution)
    return Object.keys(solution.values).length?{head:merge(solution.values),ratios:solution.ratios}:null
  }
  function merge(values){
    const head=current()
    return {...head,values:{...head.values,...values}}
  }
  function end(){
    if(job){job=null;note.textContent='';refresh()}
    if(!holding&&!live)return
    window.removeEventListener('blur',end)
    if(holding)pressed(holding,false)
    holding=null;live=false;proposal=null
    previewRatios=null
    refresh()
    preview(null)
  }
  function display(q){
    proposal=q
    previewRatios=q.ratios
    refresh()
    preview(q.head)
  }
  function previewButton(label,propose){
    const b=button(label,null,'Eye','bal-hold')
    function begin(){
      if(holding)return
      if(live)return
      const q=propose()
      if(!q)return
      holding=b;pressed(b,true)
      window.addEventListener('blur',end,{once:true})
      if(b===hold)display(q)
      else preview(merge(q))
    }
    const release=()=>{if(holding===b)end()}
    b.onpointerdown=e=>{if(e.button===0){b.setPointerCapture(e.pointerId);begin()}}
    b.onlostpointercapture=b.onpointercancel=b.onblur=release
    b.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();begin()}}
    b.onkeyup=release
    return b
  }
  const hold=previewButton(message('balance.hold'),suggestion)
  // A local coordinate search. Each choice updates the target, never the
  // character. Repeated passes halve the interval to refine a preference.
  let trial=0,sign=1
  const trialTitle=div('bal-info')
  function round(){
    const rows=links.filter(x=>enabled.has(x.key))
    if(!rows.length)return
    const item=rows[trial%rows.length]
    const pass=Math.floor(trial/rows.length)
    return {...item,pass,amount:Math.max(.003,(item.vertical ? .015 : .021)*.5**pass)}
  }
  function variation(side){
    const item=round()
    if(!item)return
    const {key,amount}=item
    const goal={...refs[source]}
    goal[key]=Math.max(.06,Math.min(1.25,goal[key]+side*sign*amount))
    return goal
  }
  function prefer(side){
    if(side){
      refs.custom=variation(side)
      source='custom';stencil=false
    }
    sign=Math.random()<.5?-1:1
    trial++
    reset(side?'balance.updated':'',true)
  }
  const trials=div('bal-actions')
  const choices=div('bal-actions')
  for(const [name,side] of [['A',-1],['B',1]]){
    trials.append(previewButton(message('balance.holdVariant',{name}),()=>{
      const result=solveBalance({rig,data,head:current(),target:variation(side),enabled,strength})
      if(Object.keys(result.values).length)note.textContent=''
      else showSolution(result)
      return result.values
    }))
    choices.append(button(message('balance.pickVariant',{name}),()=>prefer(side)))
  }
  choices.append(messageButton('balance.skip',()=>prefer(0)))
  const tune=h('details','bal-help bal-tune',h('summary','',message('balance.compare')),
    div('bal-stack',div('bal-info',message('balance.compareHint')),
      trialTitle,trials,choices))
  const accept=messageButton('balance.apply',()=>{
    const q=proposal??suggestion(),summary=[...note.childNodes]
    end()
    if(q&&strength){
      apply(q.head);refresh();note.replaceChildren(...summary)
    }
  },'Check','primary')
  const optimize=messageButton('balance.fit',()=>{
    if(live||job){end();return}
    read()
    const finish=()=>{
      const q=suggestion()
      if(q){live=true;display(q)}
    }
    if(fit){finish();return}
    const task=job=fitSteps({rig,data,head:structuredClone(current()),enabled:new Set(enabled),frame,look:look()})
    refresh()
    setMessage(note,'balance.measuring')
    function run(){
      if(task!==job)return
      try{
        const start=performance.now()
        do{
          const {value,done}=task.next()
          if(done){
            job=null;fit=value;refresh()
            if(value)finish()
            else setMessage(note,'balance.noControls')
            return
          }
          setMessage(note,'balance.pass',{number:value+1})
        }while(performance.now()-start<24)
        requestAnimationFrame(run)
      }catch(e){
        job=null;refresh();note.textContent=e.message
      }
    }
    requestAnimationFrame(run)
  },'ScanFace','primary')
  const actions=div('bal-actions',optimize,hold,accept)
  const changeList=div('bal-changes')
  const changes=h('details','bal-help',h('summary','',message('balance.changes')),changeList)
  const features=div('bal-features')
  const checks=new Map(fields.map(({key,input})=>[key,input]))
  for(const key of extra){
    const input=attr(h('input'),{type:'checkbox'})
    messageAttribute(input,'aria-label','balance.adjustLabel',()=>feature(key))
    input.checked=enabled.has(key)
    input.onchange=()=>{if(input.checked)enabled.add(key);else enabled.delete(key);reset()}
    checks.set(key,input)
    features.append(h('label','',input,message('balance.feature.'+key)))
  }
  const chooseFeatures=keys=>{
    for(const [key,input] of checks){
      input.checked=keys.includes(key)
      if(input.checked)enabled.add(key)
      else enabled.delete(key)
    }
    reset()
  }
  const scope=div('bal-actions',
    messageButton('balance.all',()=>chooseFeatures(Object.keys(groups))),
    messageButton('balance.browsOnly',()=>chooseFeatures(['brows','thickness'])),
    messageButton('balance.clear',()=>chooseFeatures([])))
  const errors=messageButton('balance.gaps',()=>{showErrors=!showErrors;pressed(errors,showErrors);paint()})
  const align=h('details','bal-help',h('summary','',message('balance.align')),div('bal-stack'))
  for(const [key,min,max,step,unit] of [['scale',90,110,.5,'%'],['offset',-8,8,.25,' mm'],['lift',-8,8,.25,' mm']]){
    const input=attr(h('input'),{type:'range',min,max,step})
    messageAttribute(input,'aria-label','balance.maskLabel',()=>({name:t('balance.'+key)}))
    const out=h('output')
    const sync=()=>{input.value=alignment[key];out.textContent=alignment[key]+unit}
    sync()
    input.oninput=()=>{
      alignment[key]=+input.value;sync()
      frame=rfFrame(baseline,rig.mirrorVertex,alignment)
      reset()
    }
    align.lastChild.append(h('label','bal-slider',message('balance.'+key),input,out))
  }
  const recenter=messageButton('balance.recenter',()=>{
    end()
    Object.assign(alignment,{scale:100,offset:0,lift:0})
    for(const input of align.querySelectorAll('input')){
      input.value=input.min==='90'?100:0
      input.nextSibling.textContent=input.min==='90'?'100%':'0 mm'
    }
    frame=null;lastKey=null;reset()
  })
  align.lastChild.append(row(recenter,errors))
  const strengthRow=range('balance.strength',strength,v=>{
    strength=v;solution=null;note.textContent=''
    if(live){
      const q=suggestion()
      if(q)display(q)
      else end()
    }
    refresh()
  })
  body.append(row(div('bal-mode',modes),messageTool('ScanFace','balance.front',front),show),
    row(reference,capture,store),row(mask,lock),
    range('balance.opacity',opacity,v=>{opacity=v;paint()}),align,strengthRow,
    warning,actions,instructions,note,changes,scope,features,table,tune,help)
  function refresh(){
    setMessage(triggerState,'balance.mode.'+mode)
    pressed(trigger,mode!=='Off');trigger.setAttribute('aria-expanded',String(mode!=='Off'))
    body.hidden=mode==='Off'
    if(body.hidden)return
    const authored=read(),r=previewRatios??authored
    const rfMode=source==='mask'
    optimize.hidden=scope.hidden=features.hidden=align.hidden=!rfMode
    lock.hidden=mode!=='Auto'
    setMessage(optimize.lastElementChild,live||job?'common.cancel':'balance.fit')
    hold.disabled=live
    changes.hidden=!rfMode||!fit||!fit.changes.length
    const strengthKey=live?'balance.blend':'balance.strength'
    setMessage(strengthRow.firstElementChild,strengthKey)
    messageAttribute(strengthRow.querySelector('input'),'aria-label','balance.rangeLabel',()=>({name:t(strengthKey)}))
    setMessage(measurement,previewRatios?'balance.preview':'balance.current')
    modes.forEach(b=>pressed(b,b.dataset.mode===mode))
    pressed(show,visible);pressed(mask,stencil)
    const locked=!enabled.has('outline')
    pressed(lock,locked)
    lock.replaceChildren(icon(locked?'LockKeyhole':'LockKeyholeOpen',14),message(locked?'balance.locked':'balance.unlocked'))
    warning.hidden=viewOK||!visible
    for(const {key,value,target} of fields){
      value.textContent=r?percent(r[key])+'%':'—'
      if(document.activeElement!==target)target.value=percent(refs[source][key])
    }
    setMessage(instructions,mode==='Auto'?'balance.autoHint':'balance.guidesHint')
    if(rfMode&&proposal){
      const key=Object.keys(groups).find(key=>groups[key][0]===proposal.worst)
      const summary=message('balance.gap',()=>({
        before:fit.initial.toFixed(2),after:proposal.rms.toFixed(2),
        name:key?feature(key).name:proposal.worst,gap:proposal.gap.toFixed(2)
      }))
      instructions.replaceChildren(summary)
      if(proposal.browRms!=null)instructions.append(message('balance.browGap',{before:fit.browInitial.toFixed(2),after:proposal.browRms.toFixed(2)}))
    }else if(previewRatios){
      const gap=({key})=>Math.abs(r[key]-refs[source][key])*100
      const worst=links.filter(x=>enabled.has(x.key)).sort((a,b)=>gap(b)-gap(a))[0]
      if(worst)setMessage(instructions,gap(worst)<.01?'balance.within':'balance.worst',
        ()=>({...feature(worst.key),gap:gap(worst).toFixed(2)}))
    }
    const item=round()
    setMessage(trialTitle,item?'balance.trial':'balance.checkRelation',item?()=>({...feature(item.key),number:item.pass+1}):undefined)
    const canFit=!!r&&(!!item||rfMode&&extra.some(k=>enabled.has(k)))
    hold.disabled=!!job||live||!canFit||!strength
    optimize.disabled=!live&&!canFit
    accept.disabled=!!job||!canFit||!strength||!!(live&&!fit?.changes.length)
    tune.hidden=live||!!job
    if(rfMode&&!previewRatios&&mode!=='Auto')setMessage(instructions,'balance.fitHint')
    for(const b of [...trials.children,...choices.children])b.disabled=!r||!item||!strength
  }
  function overlay(point,positions){
    if(mode==='Off'||!visible||(holding&&holding!==hold))return ''
    if(positions&&!frozen)frozen=positions.slice(0,baseline.length)
    const brows=showErrors&&source==='mask'&&(enabled.has('brows')||enabled.has('thickness'))?
      proposal?.brows??browSamples(data,look(),current(),actual,frame):[]
    const svg=drawGuide(point,rig.mirrorVertex,{projectBase:id=>point(id,frozen??undefined),target:refs[source],enabled,opacity,mask:stencil,
      frame:source==='mask'?frame:null,baseline,showErrors,brows})
    viewOK=!!svg;warning.hidden=viewOK
    return svg
  }
  function follow(before,driver){
    if(mode!=='Auto'||!before)return false
    const result=solve(before,driver)
    if(Object.keys(result.values).length)Object.assign(current().values??={},result.values)
    refresh();showSolution(result)
    return !!Object.keys(result.values).length
  }
  options();refresh()
  return {root,refresh,overlay,follow,cancel:end,open:()=>setMode('Guides'),get active(){return mode!=='Off'},get auto(){return mode==='Auto'}}
}
