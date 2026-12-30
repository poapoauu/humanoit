import {getAsset,saveAsset} from './storage.js'
import {readFile,attr,h,div,span,clamp} from './ui.js'
import {slot,facePlacement} from './reference-data.js'
import {message,messageAttribute,messageButton,setMessage} from '../i18n/dom.js'
import {t} from '../i18n/index.js'

const accept='image/png,image/jpeg,image/webp'
async function decode(bytes){
  const data=new Uint8Array(bytes)
  const type=data[0]===137&&data[1]===80?'image/png':data[0]===255&&data[1]===216?'image/jpeg':
    String.fromCharCode(...data.slice(8,12))==='WEBP'?'image/webp':null
  if(!type)throw Error(t('reference.imageFormat'))
  const url=URL.createObjectURL(new Blob([data],{type}))
  try{
    const image=new Image()
    image.src=url
    await image.decode()
    if(image.naturalWidth*image.naturalHeight>48e6)throw Error()
    return url
  }catch{
    URL.revokeObjectURL(url)
    throw Error(t('reference.imageDecode'))
  }
}

// Keep one object URL per visible pair. Loading a different project, undoing
// an import or closing the board invalidates any unfinished image reads.
export function referenceImage(ctx,angle,pictures,reset,face=false){
  const key=slot(angle,face)
  let id,url,request=0,upload=0
  function clear(){
    request++;id=null
    for(const image of pictures)image.removeAttribute('src')
    if(url)URL.revokeObjectURL(url)
    url=null
  }
  async function sync(item){
    if((item?.id??null)===id)return
    clear()
    if(!item)return
    const token=request
    id=item.id
    try{
      const next=await decode(await getAsset(id))
      if(token!==request){URL.revokeObjectURL(next);return}
      url=next
      for(const image of pictures)image.src=url
    }catch(e){
      if(token===request)ctx.notify(t('reference.imageRead',{angle:t('reference.view.'+angle),error:e.message}),true)
    }
  }
  async function add(file){
    const state=ctx.s,token=++upload,prior=state.attachments[key]
    try{
      file??=await readFile(accept)
      if(!file)return
      if(file.size>32e6)throw Error(t('reference.imageFileSize'))
      const data=await file.arrayBuffer()
      URL.revokeObjectURL(await decode(data))
      const item=await saveAsset(data,file.name)
      if(token!==upload||state!==ctx.s||prior!==ctx.s.attachments[key]||ctx.loading)return
      reset()
      const placement=face?facePlacement():{height:ctx.stage.figure.geometry.boundingBox.max.y,x:0,y:0,flip:false}
      ctx.edit(s=>s.attachments[key]={...item,...placement},'commit',{scene:false,panel:face})
    }catch(e){ctx.notify(e.message,true)}
  }
  return {sync,add,clear(){upload++;clear()}}
}

// Split sheets in source pixels. A crop becomes a regular attachment so the
// original and all other views remain available through the project history.
export function cropReference(image,angle,apply){
  const width=image.naturalWidth,height=image.naturalHeight
  if(!width||!height)return
  const photo=h('img')
  photo.src=image.src
  const box=div('ref-crop-box'),frame=div('ref-crop-frame',photo,box)
  const angleText=()=>({angle:t('reference.view.'+angle)})
  const modal=messageAttribute(h('dialog','window ref-crop'),'aria-label','reference.cropTitle',angleText)
  const coordinates=['left','top','width','height'].map(key=>'reference.crop.'+key)
  const fields=coordinates.map(key=>messageAttribute(attr(h('input'),{type:'number',min:0}),'aria-label',key))
  const error=attr(span('ref-crop-error'),{role:'status'})
  const save=messageButton('reference.cropApply',async()=>{
    const [x,y,w,h]=values()
    save.disabled=true
    try{
      const canvas=document.createElement('canvas')
      canvas.width=w;canvas.height=h
      canvas.getContext('2d').drawImage(photo,x,y,w,h,0,0,w,h)
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
      if(!blob){
        setMessage(error,'reference.cropFailed')
        save.disabled=false
        return
      }
      if(!modal.open)return
      modal.close()
      await apply(new File([blob],angle+'.png',{type:'image/png'}))
    }catch(e){error.textContent=e.message;save.disabled=false}
  },'Check','primary')
  const values=()=>fields.map(f=>f.valueAsNumber)
  function update(){
    const [x,y,w,h]=values()
    const invalid=!values().every(Number.isInteger)||x<0||y<0||w<=0||h<=0||x+w>width||y+h>height
    save.disabled=invalid
    if(invalid)setMessage(error,'reference.cropBounds')
    else error.textContent=''
    if(!invalid)Object.assign(box.style,{left:100*x/width+'%',top:100*y/height+'%',width:100*w/width+'%',height:100*h/height+'%'})
  }
  function section(x,w){
    ;[x,0,w,height].forEach((n,i)=>fields[i].value=n)
    update()
  }
  const half=Math.floor(width/2)
  const options=div('ref-row',messageButton('reference.cropFull',()=>section(0,width),'','secondary'),
    messageButton('reference.cropLeft',()=>section(0,half),'','secondary'),messageButton('reference.cropRight',()=>section(half,width-half),'','secondary'))
  let start
  frame.onpointerdown=e=>{
    const rect=frame.getBoundingClientRect()
    const position=e=>[Math.round(clamp((e.clientX-rect.left)/rect.width,0,1)*width),Math.round(clamp((e.clientY-rect.top)/rect.height,0,1)*height)]
    start=position(e)
    frame.setPointerCapture(e.pointerId)
    frame.onpointermove=m=>{
      if(!frame.hasPointerCapture(m.pointerId))return
      const [x,y]=position(m),[x0,y0]=start
      ;[Math.min(x,x0),Math.min(y,y0),Math.abs(x-x0),Math.abs(y-y0)].forEach((v,i)=>fields[i].value=v)
      update()
    }
  }
  for(const f of fields)f.oninput=update
  section(0,width)
  modal.append(h('h2','',message('reference.cropTitle',angleText)),span('hint',message('reference.cropHelp')),
    frame,options,div('ref-bounds',fields.map((field,i)=>h('label','',message(coordinates[i]),field))),
    div('ref-row',error,messageButton('common.cancel',()=>modal.close(),'','secondary'),save))
  modal.onclose=()=>modal.remove()
  document.body.append(modal);modal.showModal()
}
