import {t} from '../../i18n/index.js'
import {fitFace} from './fit-face.js'
import {irisFractions,neutralEyes} from './iris-height.js'
import {fitIris} from './fit-iris.js'
import {fitBody} from './fit-body.js'
import {correspondences} from './overlay.js'
import {detect,detectHead,hipCrop} from './detect.js'
import {createView} from './features.js'
import {faceControls,extremityControls} from './controls.js'
import {solve} from './solve.js'
import {isRigged} from '../../rig/schema.js'

const angleLabel=angle=>t('reference.view.'+angle)
const modeLabel=mode=>t('fit.mode.'+mode)
const pause=()=>new Promise(resolve=>setTimeout(resolve,0))
export async function autoAlign(ctx,pairs,face,scope,onOutline){
  if(ctx.loading||ctx.pending)return
  if(ctx.motion.active)return ctx.notify(t('fit.stopMotion'),true)
  if(!pairs.length)return ctx.notify(t('fit.addReference'))
  const original=ctx.s
  const inspect=scope==='outline'
  if(inspect)scope='glutes'
  const facial=['face','shape','eyes','mouth'].includes(scope)
  const local=scope==='hands'||scope==='feet'
  const locked=isRigged(original)
  const skip=[],views=[],results=[]
  let irises
  async function refine(state,placements,info,valid){
    if(!irises)return state
    const front=views.find(v=>v.angle==='Front')
    const camera=placements.find(([key])=>key===front.key)?.[1].camera??state.attachments[front.key].camera
    const fit=await fitIris(ctx,state,irises,camera,valid,progress)
    if(!fit)return state
    info.iris=fit.result
    info.changed++
    return fit.state
  }
  let cancel=false,last=0
  function escape(e){
    if(e.key==='Escape'){e.stopImmediatePropagation();cancel=true}
  }
  async function progress(text,force=false){
    if(force||performance.now()-last>75){
      ctx.dom.busy.textContent=t('fit.cancelHint',{stage:text})
      await pause()
      last=performance.now()
    }
    if(cancel||ctx.s!==original)throw new DOMException('Cancelled','AbortError')
  }
  const outcome=await ctx.task(t('fit.detect'),async()=>{
    window.addEventListener('keydown',escape,true)
    let touched=false
    try{
      for(const pair of pairs){
        await progress(t('fit.detectView',{angle:angleLabel(pair.angle)}),true)
        const image=pair.layer.querySelector('img')
        if(!image.src){
          if(!face&&['both','pose','body','glutes'].includes(scope))
            return {error:t('fit.unavailable',{angle:angleLabel(pair.angle)})}
          skip.push(t('fit.viewLoading',{angle:angleLabel(pair.angle)}))
          continue
        }
        if(facial&&pair.angle==='Back')continue
        const data=facial&&!face?await detectHead(image,pair.item().flip):await detect(image,face,pair.item().flip)
        if(!face&&pair.angle==='Side'&&['both','pose','body'].includes(scope)&&ctx.body.head&&data.inside){
          // The optional crop comes from the body photo, never the portrait board.
          const crop=await detectHead(image,pair.item().flip,data).catch(()=>null)
          if(crop?.points)data.profile=crop
        }
        if(!face&&pair.angle==='Side'&&['both','body','glutes'].includes(scope)&&ctx.body.engine==='epic'&&data.inside)
          data.hip=hipCrop(image,pair.item().flip,data)
        const view=!data.error&&createView(ctx,pair,data,face,locked&&facial?'photo':scope)
        if(!view){skip.push(angleLabel(pair.angle)+' · '+(data.error||t('fit.fewPoints')));continue}
        if(face&&!locked&&pair.angle==='Front'&&['face','shape','eyes'].includes(scope)&&neutralEyes(original.head))
          irises=irisFractions(data)
        views.push(view)
      }
      if(!views.length)return {error:t('fit.clearer',{reason:skip.join(' · ')||t('fit.noPhoto')})}
      if(inspect){
        for(const v of views)v.calibrate(ctx.model)
        return {inspect:true}
      }
      let state=ctx.snapshot()
      const modes=scope==='photo'?[]:local?[scope]:facial?locked?[]:['face']:
        ['pose','body'].filter(k=>(scope==='both'||scope===k)&&(k==='pose'||!ctx.fixed&&!locked))
      touched=true
      const full=modes.includes('body')||modes.includes('pose')
      if(face&&!locked&&['face','shape'].includes(scope)){
        await progress(t('fit.measureFace'),true)
        const fit=await fitFace(ctx,state,views,scope,progress)
        fit.state=await refine(fit.state,fit.placements,fit.info,fit.valid)
        await progress(t('fit.checkFace'),true)
        results.push(fit.info)
        return fit
      }
      if(scope==='glutes'){
        if(locked||ctx.fixed||ctx.body.engine!=='epic')return {error:t('fit.editableBody')}
        if(!views.some(v=>v.hipFrame))return {error:t('fit.sideHips')}
        const fit=await fitBody(ctx,state,views,['glutes'],progress)
        if(!fit.results.length)return {unchanged:t('fit.glutesUnchanged')}
        results.push(...fit.results)
        return {state:fit.state,placements:[]}
      }
      if(full){
        const fit=await fitBody(ctx,state,views,modes,progress)
        state=fit.state
        results.push(...fit.results)
      }else for(const mode of modes){
        await progress(t('fit.preparing',{mode:modeLabel(mode)}),true)
        const m=ctx.fitIdentity(false,state)
        const controls=local?extremityControls(state,views,mode):faceControls(ctx,state,m,views,scope)
        const result=await solve(controls,s=>{
          const model=ctx.fitIdentity(false,s)
          return {model,residual:views.flatMap(v=>v.measure(model,mode).residual)}
        },(pass,i,n)=>progress(t('fit.pass',{mode:modeLabel(mode),pass:pass+1,progress:n?' · '+(i+1)+'/'+n:''})))
        const {changed,start,end,count}=result
        results.push({mode,changed,start,end,count})
        state=result.state
        if(mode==='face')state=await refine(state,[],results.at(-1),controls.valid)
      }
      await progress(t('fit.checkAlign'),true)
      const m=ctx.fitIdentity(false,state)
      const placements=views.map(view=>[view.key,{...view.measure(m,'photo').placement,
        ...(view.camera?{camera:view.camera}:{})}])
      return {state,placements}
    }catch(e){
      if(e.name==='AbortError')return {error:t('fit.cancelled')}
      throw e
    }finally{
      window.removeEventListener('keydown',escape,true)
      // Candidate evaluations share the live rig's mutable buffers.
      if(touched)ctx.draw()
    }
  })
  if(!outcome||original!==ctx.s)return
  if(outcome.unchanged){ctx.notify(outcome.unchanged);return}
  if(outcome.error){ctx.notify(outcome.error,true);return}
  if(outcome.inspect){
    onOutline?.(views,results,skip)
    return {inspected:true}
  }
  const changed=results.filter(r=>r.changed)
  const body=changed.some(r=>r.mode==='body')
  const {state,placements}=outcome
  const placementChanged=placements.some(([key,placement])=>
    Object.entries(placement).some(([field,value])=>original.attachments[key][field]!==value))
  let applied=false
  ctx.edit(s=>{
    for(const [key,placement] of placements)Object.assign(s.attachments[key],placement)
    for(const {mode,pitch} of changed){
      if(mode==='face'){
        s.head=state.head
        if(pitch!=null)s.angles=state.angles
      }
      if(mode==='body'){s.targets=state.targets;if(state.fitTargets)s.fitTargets=state.fitTargets}
      if(mode==='glutes'||mode==='profile')s.detail=state.detail
      if(mode==='neck'){s.angles=state.angles;s.detail=state.detail}
      if(mode==='pose'||local){s.pose=state.pose;s.angles=state.angles}
    }
    applied=true
  },'commit',{measure:body,resetFit:true,panel:true})
  if(!applied||original!==ctx.s)return
  for(const view of views){
    const pair=pairs.find(p=>p.key===view.key)
    pair.matches=correspondences(view,pair.item(),face||facial)
  }
  const detail=(changed.some(r=>r.mode==='neck')?changed:results).map(({mode,changed})=>
    t(!changed?'fit.unchanged':changed===1?'fit.oneControl':'fit.controls',{mode:modeLabel(mode),count:changed}))
  for(const result of changed)if(result.mode==='face'){
    if(result.iris)detail.push(t('fit.iris',{delta:(result.iris.delta>0?'+':'')+result.iris.delta}))
    if(result.pitch!=null)detail.push(t('fit.headPitch',{pitch:result.pitch}))
    for(const [i,v] of views.entries()){
      if(v.angle==='Front'||result.after?.[i]==null)continue
      detail.push(t('fit.profileGap',{before:result.before[i].toFixed(1),after:result.after[i].toFixed(1)}))
    }
  }
  const hips=changed.find(r=>r.mode==='glutes')
  if(hips)detail.push(t('fit.sideGap',{before:hips.gapBefore.toFixed(1),after:hips.gapAfter.toFixed(1)}))
  if(scope==='photo')detail.push(t('fit.photosOnly'))
  else if(!changed.length&&placementChanged)detail.push(t('fit.alignmentOnly'))
  if(scope!=='photo'&&(locked||!face&&ctx.fixed&&!facial))detail.push(t('fit.locked'))
  for(const v of views)if(v.camera)detail.push(t('fit.lens',{angle:angleLabel(v.angle),focal:v.camera.focal}))
  if(changed.length||placementChanged)detail.push(t('fit.undo'))
  const message=[views.map(v=>angleLabel(v.angle)).join(' + '),...detail,...skip].join(' · ')
  ctx.notify(message)
  if(!face&&['body','both','glutes','pose'].includes(scope)&&ctx.body.engine==='epic'&&!locked&&!ctx.fixed)
    onOutline?.(views,results,skip)
  return {views:views.map(v=>({angle:v.angle,marks:v.marks.length,sections:v.spans.length,contour:v.outline?.samples.length})),results}
}
