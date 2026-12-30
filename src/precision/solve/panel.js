import './panel.css'
import {h,div,span,attr,download} from '../../app/ui.js'
import {message,messageAttribute,messageButton,setMessage} from '../../i18n/dom.js'
import {currentLanguage,t} from '../../i18n/index.js'
import {anchors} from './surface.js'

function limitName(id){
  if(currentLanguage()==='en')return id
  const [side,control]=id.includes('.')?id.split('.'):[null,id]
  const key=['anatomy.','faceEdit.shape.','eyeShape.'].map(prefix=>prefix+control).find(key=>t(key)!==key)
  if(!key)return id
  const name=t(key)
  return side==='left'||side==='right'?t(side==='left'?'faceMarker.side.L':'faceMarker.side.R',{name}):name
}

export function fitDialog(file,doc,direct,apply){
  if(!file.size||file.size>320e6)throw Error(t('surfaceFit.meshSize'))
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module',name:'Fit facial sliders'})
  const dialog=messageAttribute(h('dialog','shape-fit'),'aria-label','surfaceFit.title')
  const close=()=>dialog.close()
  dialog.onclose=()=>{worker.terminate();dialog.remove()}
  const status=attr(div('fit-status',message('surfaceFit.opening')),{'aria-live':'polite'})
  const body=div('fit-body'),actions=div('actions'),cancel=messageButton('common.cancel',close)
  const footer=(...buttons)=>actions.replaceChildren(cancel,...buttons)
  footer()
  dialog.append(h('strong','',message('surfaceFit.title')),status,body,actions)
  document.body.append(dialog);dialog.showModal()
  const canvas=attr(h('canvas'),{width:900,height:900})
  const ctx=canvas.getContext('2d')
  let marks={},rgba
  const bite=attr(h('input'),{type:'checkbox'})
  function mark(){
    const k=Object.keys(marks).length
    if(k<anchors.length)setMessage(status,'surfaceFit.mark',()=>({
      step:k+1,total:anchors.length,point:t('surfaceFit.anchor.'+anchors[k][0])
    }))
    else setMessage(status,'surfaceFit.ready')
    ctx.putImageData(new ImageData(rgba,900,900),0,0)
    for(const [x,y] of Object.values(marks)){
      ctx.fillStyle='#ffce58';ctx.strokeStyle='#35200d';ctx.lineWidth=2
      ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fill();ctx.stroke()
    }
    const back=messageButton('surfaceFit.undo',()=>{delete marks[anchors[k-1][0]];mark()})
    back.disabled=!k
    const turn=messageButton('surfaceFit.turn',()=>{body.replaceChildren();footer();worker.postMessage({turn:90})})
    const solve=messageButton('surfaceFit.fit',()=>{
      body.replaceChildren(div('hint',message('surfaceFit.fitting')))
      footer()
      worker.postMessage({points:marks,doc,direct,fitBite:bite.checked})
    },'ScanFace','primary')
    solve.disabled=k!==anchors.length
    footer(turn,back,solve)
  }
  canvas.onclick=e=>{
    const next=anchors[Object.keys(marks).length]
    if(!next)return
    const rect=canvas.getBoundingClientRect()
    marks[next[0]]=[Math.floor((e.clientX-rect.left)*900/rect.width),Math.floor((e.clientY-rect.top)*900/rect.height)]
    mark()
  }
  function fail(key,values){
    setMessage(status,key,values);footer();body.replaceChildren()
    worker.terminate()
  }
  worker.onerror=e=>e.message?fail('surfaceFit.failed',{detail:e.message}):fail('surfaceFit.workerFailed')
  worker.onmessage=({data})=>{
    if(data.errorKey)return fail(data.errorKey,data.anchor==null?undefined:
      ()=>({point:t('surfaceFit.anchor.'+data.anchor)}))
    if(data.error)return fail('surfaceFit.failed',{detail:data.error})
    if(data.messageKey)setMessage(status,data.messageKey)
    if(data.rgba){
      rgba=data.rgba;marks={}
      messageAttribute(canvas,'aria-label','surfaceFit.canvas')
      body.replaceChildren(canvas,div('hint',message('surfaceFit.meshHint')))
      body.append(h('label','fit-option',bite,message('surfaceFit.bite')),div('hint',message('surfaceFit.sliderHint')))
      mark()
    }
    if(data.entry){
      const {iteration,validation}=data.entry
      setMessage(status,'surfaceFit.step',{step:iteration,mean:validation.All.mean.toFixed(2)})
    }
    if(data.fit){
      worker.terminate()
      const {head,report}=data.fit,a=report.history[0].validation,b=report.history.at(-1).validation
      setMessage(status,'surfaceFit.result',{before:a.All.mean.toFixed(2),after:b.All.mean.toFixed(2),count:b.All.n})
      body.replaceChildren(div('hint',message('surfaceFit.alignment',{error:data.rms.toFixed(2)})))
      for(const [name,{mean}] of Object.entries(b))if(name!=='All'){
        body.append(div('metric',message('surfaceFit.region.'+name),span('',a[name].mean.toFixed(2)+' → '+mean.toFixed(2)+' mm')))
      }
      body.append(div('hint',message('surfaceFit.samples',{controls:report.controls,warnings:report.history.at(-1).normalWarnings,samples:report.samples})))
      if(report.limits.length)body.append(div('hint',message('surfaceFit.limits',()=>({names:report.limits.map(limitName).join(', ')}))))
      const accept=messageButton('surfaceFit.apply',()=>{apply(head);close()},'Check','primary')
      accept.disabled=report.history.length===1
      footer(messageButton('surfaceFit.report',()=>{
        download(JSON.stringify({alignmentRms:data.rms,marks,...report},null,2),'surface-fit.json','application/json')
      }),accept)
    }
  }
  worker.postMessage({file,base:new URL(import.meta.env.BASE_URL,document.baseURI).href})
}
