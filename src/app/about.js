import pkg from '../../package.json' with {type:'json'}
import {message,messageAttribute,messageTool} from '../i18n/dom.js'
import {attr,div,h,span,toggle} from './ui.js'
import {usagePreference,setUsagePreference} from '../platform/web/usage.js'

export function showAbout(){
  const dialog=messageAttribute(h('dialog','window about-window'),'aria-label','editor.about')
  const close=()=>dialog.close()
  const logo=attr(h('img'),{src:'./humanoit.png',width:48,height:48,alt:''})
  const credits=attr(h('a','',message('packages.credits')),{
    href:'./licenses/index.html',target:'_blank',rel:'noopener'
  })
  dialog.append(
    div('modal-top',h('h2','',message('editor.about')),messageTool('X','common.closeDialog',close)),
    div('modal-main',
      div('about-brand',logo,div('',h('strong','',message('editor.name')),span('',message('about.version',{version:pkg.version})))),
      h('p','',message('about.description')),
      div('about-technology',credits)))
  const usage=import.meta.env.MODE==='web'?usagePreference():null
  if(usage!==null){
    const control=toggle(message('about.usage'),usage,enabled=>{
      if(!setUsagePreference(enabled))control.querySelector('input').checked=!enabled
    })
    dialog.querySelector('.modal-main').append(div('about-technology',control,
      h('small','',message('about.usageNote'))))
  }
  dialog.onclose=()=>dialog.remove()
  dialog.onclick=e=>{
    if(e.target!==dialog)return
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
  }
  document.body.append(dialog)
  dialog.showModal()
}
