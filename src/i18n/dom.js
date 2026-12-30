import {button,div,h,tool} from '../app/ui.js'
import {currentLanguage,direction,languages,languageChanges,setLanguage,t} from './index.js'

const bindings=new WeakMap()

function bind(node,attribute,read){
  let messages=bindings.get(node)
  if(!messages)bindings.set(node,messages=new Map())
  messages.set(attribute,read)
  update(node,attribute,read())
  return node
}

function update(node,attribute,value){
  if(attribute){
    if(node.getAttribute(attribute)!==value)node.setAttribute(attribute,value)
  }else if(node.data!==value)node.data=value
}

export function message(key,values){
  return bind(document.createTextNode(''),null,()=>t(key,typeof values==='function'?values():values))
}

export function messageAttribute(node,attribute,key,values){
  return bind(node,attribute,()=>t(key,typeof values==='function'?values():values))
}

export function setMessage(node,key,values){
  const child=node.firstChild
  if(child?.nodeType===Node.TEXT_NODE&&child===node.lastChild)
    bind(child,null,()=>t(key,typeof values==='function'?values():values))
  else node.replaceChildren(message(key,values))
}

export function messageButton(key,action,icon,cls,tip){
  const element=button(message(key),action,icon,cls)
  return tip?messageAttribute(element,'title',tip):element
}

export function messageTool(icon,key,action,cls){
  const element=tool(icon,t(key),action,cls)
  messageAttribute(element,'title',key)
  return messageAttribute(element,'aria-label',key)
}

export function languageControl(){
  const select=h('select')
  for(const {id,name} of languages){
    const option=new Option(name,id)
    option.lang=id
    select.add(option)
  }
  messageAttribute(select,'aria-label','language.label')
  messageAttribute(select,'title','language.label')
  select.value=currentLanguage()
  select.onchange=()=>setLanguage(select.value)
  const control=div('select',select)
  control.dataset.languageControl=''
  return control
}

function refresh(){
  const root=document.documentElement
  root.lang=currentLanguage()
  root.dir=direction()
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT)
  for(let node=root;node;node=walker.nextNode()){
    for(const [attribute,read] of bindings.get(node)??[])update(node,attribute,read())
  }
  for(const select of document.querySelectorAll('[data-language-control] select'))select.value=currentLanguage()
}

export function initializeLanguage(){
  refresh()
  languageChanges.addEventListener('change',refresh)
}
