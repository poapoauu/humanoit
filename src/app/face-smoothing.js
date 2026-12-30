import {smoothRegions} from '../head/smoothing.js'
import {choose,div,info,slider,titleRow,toggle} from './ui.js'
import {message,messageAttribute,messageButton,setMessage} from '../i18n/dom.js'

export function smoothingPanel(ctx,ui){
  const brush=ui.brush??={radius:16,strength:40,mirror:true}
  const areas=smoothRegions.map(id=>{
    const read=s=>s.head.smoothing?.[id]??0
    return slider(ctx,{label:id[0].toUpperCase()+id.slice(1),min:0,max:100,unit:'%'},
      ()=>read(ctx.s),(value,phase)=>ctx.edit(s=>{(s.head.smoothing??={})[id]=value},phase),
      {saved:read,labelKey:'faceSmooth.'+id,localizeLabel:true})
  })
  const field=(key,label,min,max,unit)=>slider(ctx,{label,min,max,unit},()=>brush[key],v=>{brush[key]=v},
    {labelKey:'faceSmooth.'+key,localizeLabel:true})
  const modes=choose('Brush mode',['Orbit','Paint','Erase'],ctx.adding?brush.mode:'Orbit',mode=>{
    brush.mode=mode;ctx.adding=mode!=='Orbit';ctx.panel(true);ctx.repaint()
  })
  messageAttribute(modes,'aria-label','faceSmooth.mode')
  for(const choice of modes.children)setMessage(choice.lastElementChild,'faceSmooth.'+choice.dataset.id)
  return div('pad stack',
    titleRow(message('faceSmooth.title'),messageButton('editor.resetAll',()=>ctx.edit(s=>{delete s.head.smoothing},'commit',{panel:true}),'RotateCcw','link')),
    ...areas,
    titleRow(message('faceSmooth.brush'),toggle(message('faceSmooth.mirror'),brush.mirror,v=>{brush.mirror=v})),
    modes,
    field('radius','Radius',4,40,'mm'),field('strength','Strength',1,100,'%'),
    info(message(ctx.adding?'faceSmooth.activeHint':'faceSmooth.hint')),
    messageButton('faceSmooth.clear',()=>ctx.edit(s=>{if(s.head.smoothing)delete s.head.smoothing.paint},'commit',{panel:true}),'','secondary fill'))
}
