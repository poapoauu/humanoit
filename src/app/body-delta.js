import {component} from './ui.js'
import {messageAttribute} from '../i18n/dom.js'

// Shared by the Params and Blend tools. Only snapshots, imported geometry and
// non-empty blends can contain a difference from the statistical body model.
export function bodyDelta(ctx){
  const control=component(ctx,{id:'bodyDelta',label:'Body delta',min:0,max:1,step:.01,default:1},s=>s,{
    labelKey:'blend.delta',localizeLabel:true,
    ends:ctx.showEnds,continuous:true,
    disabled:()=>ctx.fixed||!ctx.activeFile||ctx.activeFile.exactFit,
    range:true
  })
  return messageAttribute(control,'title','blend.deltaHint')
}
