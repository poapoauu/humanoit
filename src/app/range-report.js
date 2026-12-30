import {div,span,h,fmt,download,slug,info} from './ui.js'
import {message,messageAttribute,messageButton,messageTool} from '../i18n/dom.js'
import './range-report.css'

// Probe engine bounds against the visible identity without perturbing the
// native solver's in-progress state. Scale, target and fit are separate inputs.
export function rangeReport(ctx){
  const b=ctx.body,m=ctx.model,s=ctx.s
  const values=m.creatorValues||m.values,scale=ctx.activeFile?.scale||1
  const height=values[0],target=s.targets[0]
  const query=opts=>b.native.ranges({height,scale,target,...opts})
  const fixed=query({scaleByHeight:false})
  const standard=query({scaleByHeight:true})
  const current=query(s.ranges)
  const rows=b.controls.map(c=>{
    const k=c.id,d=b.contours[k]
    const provided=Number.isFinite(d.minInputValue)&&Number.isFinite(d.maxInputValue)
    const variable=Number.isFinite(d.minVariableInputRange?.lower)&&Number.isFinite(d.maxVariableInputRange?.upper)
    return {id:k,label:c.label,group:c.group,unit:c.metric?'cm':'',editable:!ctx.fixed&&!c.diagnostic,
      origin:provided||variable?'DNA':'Global sweep',fixed:fixed[k],default:standard[k],active:current[k],
      target:s.targets[k]??null,fit:values[k],sculpt:m.values[k]}
  })
  return {model:s.name,height,heightTarget:target??null,scale,settings:{...s.ranges},rows}
}
export function rangeDialog(ctx){
  const report=rangeReport(ctx),{settings}=report
  const dialog=messageAttribute(h('dialog','window limits-window'),'aria-label','bodyRanges.title')
  const close=()=>dialog.close()
  dialog.onclose=()=>dialog.remove()
  const title=div('modal-top',h('h2','',message('bodyRanges.title')),messageTool('X','common.closeDialog',close))
  const status=div('limits-status',
    span('',message(report.heightTarget!==null?'bodyRanges.heightPinned':'bodyRanges.height',{value:fmt(report.heightTarget??report.height,2)})),
    span('',message('bodyRanges.scale',{value:fmt(report.scale,4)})),
    span('',message(settings.scaleByHeight?'bodyRanges.heightScaled':'bodyRanges.fixed')),
    span('',message(settings.creatorFit?'bodyRanges.creator':'bodyRanges.stable')),
    span('',message(settings.unlock?'bodyRanges.unlocked':'bodyRanges.standard',{value:fmt(settings.multiplier,2)})))
  const table=h('table','limits-table'),rows=h('tbody')
  const columns=['measurement','source','fixedColumn','atHeight','current','pinned','fitted','sculpted']
  const row=h('tr','',columns.map(key=>h('th','',message('bodyRanges.'+key))))
  table.append(h('thead','',row),rows)
  const bounds=range=>fmt(range.min,2)+' – '+fmt(range.max,2)
  const cell=n=>n==null?'—':fmt(n,2)
  for(const c of report.rows){
    const line=h('tr','',h('th','',message('body.measurement.'+c.id)),
      [c.origin==='DNA'?c.origin:message('bodyRanges.sweep'),bounds(c.fixed),bounds(c.default),
        c.editable?bounds(c.active):message('bodyRanges.readonly'),cell(c.target),cell(c.fit),cell(c.sculpt)].map(txt=>h('td','',txt)))
    if(c.target!=null)line.classList.add('constrained')
    if(c.editable&&(c.fit<c.active.min||c.fit>c.active.max))line.children[6].classList.add('outside')
    rows.append(line)
  }
  const text=info(message('bodyRanges.hint'))
  const footer=div('modal-bottom',messageButton('bodyRanges.download',()=>download(JSON.stringify(report,null,2),slug(report.model)+'-ranges.json','application/json'),'Download','secondary'),messageButton('bodyRanges.done',close,'','primary'))
  dialog.append(title,div('limits-context',status,text),div('limits-scroll',table),footer)
  document.body.append(dialog)
  dialog.showModal()
}
