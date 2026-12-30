import en from './locales/en.js'
import zhCN from './locales/zh-CN.js'

export const languages=[
  {id:'en',name:'English',dir:'ltr',messages:en},
  {id:'zh-CN',name:'简体中文',dir:'ltr',messages:zhCN}
]
const storageKey='humanoit.ui.language'
const catalogs=new Map(languages.map(language=>[language.id,language]))
const aliases=new Map([['zh','zh-CN'],['zh-hans','zh-CN'],['zh-sg','zh-CN']])
const tags=new Map(languages.map(({id})=>[id.toLowerCase(),id]))
const placeholder=/\{([a-zA-Z][\w]*)\}/g

export function resolveLanguage(preferred=[]){
  for(const value of preferred){
    if(typeof value!=='string')continue
    let tag=value.toLowerCase()
    while(tag){
      const id=tags.get(tag)||aliases.get(tag)
      if(id)return id
      if(tag.startsWith('zh-')&&/(?:^|-)(?:hant|tw|hk|mo)(?:-|$)/.test(tag))break
      tag=tag.includes('-')?tag.slice(0,tag.lastIndexOf('-')):''
    }
  }
  return 'en'
}

function initialLanguage(){
  try{
    const saved=globalThis.localStorage?.getItem(storageKey)
    if(catalogs.has(saved))return saved
  }catch{} // The browser may disable storage.
  return resolveLanguage(globalThis.navigator?.languages)
}

let language=initialLanguage()
export const languageChanges=new EventTarget()
export const currentLanguage=()=>language

export function translate(locale,key,values={}){
  const messages=catalogs.get(locale)?.messages
  const pattern=messages&&Object.hasOwn(messages,key)?messages[key]:Object.hasOwn(en,key)?en[key]:key
  return pattern.replace(placeholder,(match,name)=>Object.hasOwn(values,name)?String(values[name]):match)
}

export const t=(key,values)=>translate(language,key,values)

export function setLanguage(next){
  if(!catalogs.has(next)||next===language)return
  language=next
  try{globalThis.localStorage?.setItem(storageKey,next)}catch{}
  languageChanges.dispatchEvent(new Event('change'))
}

export function direction(){
  return catalogs.get(language).dir
}
