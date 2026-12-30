import {attr,div,h,icon,span} from './ui.js'
import {message,messageAttribute,messageButton,setMessage} from '../i18n/dom.js'

// The same instructions stay available inside a modal and above an open
// workspace. The browser owns its prompt and site controls.
export function accessNotice(access,signal){
  const title=h('h3')
  const hint=h('p')
  const controls=messageAttribute(attr(span('access-controls',icon('SlidersHorizontal')),{role:'img'}),'aria-label','access.controls')
  const steps=h('ol','access-steps',
    h('li','',controls,' ',message('access.openControls',{host:location.hostname})),
    h('li','',message('access.enable')))
  const action=messageButton('access.request',request,'','primary')
  const status=attr(div('access-message',title,hint),{role:'status','aria-atomic':'true'})
  const notice=div('companion-access',div('access-heading',icon('TriangleAlert'),status),steps,action)
  let busy=false,tried=false
  function render(){
    notice.hidden=!access.needed
    if(notice.hidden)return
    setMessage(title,access.denied?'access.blocked':'access.allow')
    setMessage(hint,access.denied?
      (tried?'access.stillBlocked':'access.reachLocal'):
      busy?'access.browserPrompt':tried?'access.noPrompt':'access.needed')
    notice.classList.toggle('can-request',!access.denied&&!tried)
    action.disabled=busy
    setMessage(action.lastElementChild,busy?'access.waiting':access.denied?'common.check':tried?'common.retry':'access.request')
  }
  async function request(){
    busy=true
    render()
    const denied=access.denied
    await access.request(signal)
    if(signal.aborted)return
    busy=false
    tried=denied===access.denied
    render()
  }
  access.watch(()=>{
    tried=false
    render()
  },signal)
  render()
  return notice
}
