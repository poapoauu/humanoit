import {choose,div,info,readFile,section,slider,titleRow,toggle} from './ui.js'
import {message,messageAttribute,messageButton,setMessage} from '../i18n/dom.js'
import {t} from '../i18n/index.js'
import {faceAngles,facePlacement,photoRotation} from './reference-data.js'
import {faceDocument} from '../precision/document.js'

async function fitMesh(ctx){
  const file=await readFile('.glb,.obj')
  if(!file)return
  try{
    const {fitDialog}=await import('../precision/solve/panel.js')
    const doc=faceDocument(ctx.s.head,ctx.s.look,ctx.s.name)
    // Use this character's unposed underlying body in the fitting worker.
    // Restore the shared pose buffers before opening the dialog.
    try{doc.restPositions=ctx.fitIdentity(false,{...ctx.s,head:null}).restPositions.slice()}
    finally{ctx.draw()}
    fitDialog(file,doc,ctx.body.head.direct,result=>{
      ctx.edit(s=>s.head=result,'commit',{panel:true})
      ctx.notify(t('precisionReference.fitApplied'))
    })
  }catch(e){ctx.error(e)}
}
export function referencePanel(ctx,ui){
  const board=ctx.dom.references,angle=board.faceAngle||ui.angle,pair=board.facePair(angle)
  const image=pair.item()
  const orient=v=>{
    ui.angle=v
    if(board.active)board.showFaces(v)
    else{ctx.crop='head';ctx.view.focus('head',v.toLowerCase(),false)}
  }
  const chooseImage=async()=>{
    const file=await readFile('image/png,image/jpeg,image/webp')
    if(!file)return
    ui.showPhoto=true
    orient(angle)
    await pair.asset.add(file)
  }
  const angles=choose('Reference angle',faceAngles,angle,v=>{orient(v);ctx.panel(true)})
  messageAttribute(angles,'aria-label','precisionReference.angle')
  for(const choice of angles.children)setMessage(choice.lastElementChild,'reference.view.'+choice.dataset.id)
  const top=div('pad stack',titleRow(message('precisionReference.photos')),
    messageButton('precisionReference.compare',()=>board.showFaces(),'Columns2','secondary fill'),
    info(message('precisionReference.compareHint')),angles,
    messageButton(image?'precisionReference.replace':'precisionReference.choose',chooseImage,'Image','secondary fill'))
  const out=[top]
  if(image){
    const edit=(write,phase='commit')=>{
      ctx.edit(s=>write(s.attachments[pair.key]),phase,{scene:false})
      if(board.active)ctx.stage.render()
    }
    const controls=[
      ['height',{label:'Height',min:10,max:2400,step:.5,unit:'mm'}],
      ['x',{label:'Horizontal',min:-800,max:800,step:.5,unit:'mm'}],
      ['y',{label:'Vertical',min:-800,max:800,step:.5,unit:'mm'}],
      ['rotation',{label:'Rotation',unit:'°',...photoRotation}]
    ]
    out.push(section(ctx,'Image alignment',[
      messageButton('precisionReference.align',async()=>{await board.showFaces(angle);await board.runFit(pair)},'Scan','primary fill','precisionReference.alignTip'),
      ...controls.map(([key,control])=>{
        const factor=control.unit==='mm'?1000:1
        return slider(ctx,control,()=>factor*(pair.item()?.[key]??0),
          (v,phase)=>edit(item=>item[key]=v/factor,phase),
          {labelKey:'precisionReference.'+key,localizeLabel:true,saved:s=>factor*(s.attachments[pair.key]?.[key]??facePlacement()[key])})
      }),
      div('precision-actions',
        messageButton('precisionReference.center',()=>edit(item=>{item.x=item.y=0}),'Focus','secondary'),
        messageButton('precisionReference.reset',()=>edit(item=>{
          const defaults=facePlacement(),saved=ctx.origin.state.attachments[pair.key]
          for(const k of Object.keys(defaults))item[k]=saved?.[k]??defaults[k]
        }),'RotateCcw','secondary')),
      messageButton('precisionReference.remove',()=>ctx.edit(s=>delete s.attachments[pair.key],'commit',{scene:false,panel:true}),'Trash2','secondary fill')
    ],true,null,'',message('precisionReference.alignment')))
    out.push(section(ctx,'Single viewport',[
      toggle(message('precisionReference.show'),!!ui.showPhoto,v=>{ui.showPhoto=v;ctx.guides.paint()}),
      slider(ctx,{label:'Opacity',min:0,max:100,step:1,unit:'%'},()=>ui.photoOpacity,v=>{ui.photoOpacity=v;ctx.guides.paint()},
        {labelKey:'precisionReference.opacity',localizeLabel:true}),
      info(message('precisionReference.viewportHint'))
    ],true,null,'',message('precisionReference.viewport')))
  }
  const fit=messageButton('precisionReference.fit',()=>fitMesh(ctx),'ScanFace','secondary fill')
  fit.disabled=ctx.s.head.preset.startsWith('dna:')
  out.push(section(ctx,'3D reference',[fit,info(message(fit.disabled?'precisionReference.fitDisabled':'precisionReference.fitHint'))],
    true,null,'',message('precisionReference.mesh')))
  return out
}
export function photoGuide(ctx,center,px){
  const ui=ctx.precision
  if(!ui?.showPhoto)return ''
  const pair=ctx.dom.references.facePair(ctx.view.name()),image=pair?.item()
  const img=pair?.layer.querySelector('img')
  if(!image||!img?.naturalHeight)return ''
  const h=px*1000*image.height,w=h*img.naturalWidth/img.naturalHeight
  const x=center[0]+px*1000*image.x,y=center[1]-px*1000*image.y
  return '<image href="'+img.src+'" opacity="'+ui.photoOpacity/100+'" x="'+(-w/2)+'" y="'+(-h/2)+'" width="'+w+'" height="'+h+'" transform="translate('+x+' '+y+') rotate('+(image.rotation??0)+') scale('+(image.flip?-1:1)+' 1)"/>'
}
