import {message,messageAttribute,messageButton,setMessage} from '../../i18n/dom.js'
import {packagesPage} from './packages.js'
import {attr,button,choose,div,fmt,h,info,pressed,select,span,titleRow,toggle} from '../ui.js'
import {captureSizes,textureSizes,units} from '../preferences.js'
import {companionPage} from './companion.js'
import {mcpPage} from './mcp.js'
import {web} from '../../platform/host.js'
import {cameraPanel} from '../camera-panel.js'
import {bindColors} from '../nixie/color.js'
import {routines} from '../../motion/routines.js'
import {defaultTint} from '../../studio/base-layer.js'

function option(label,control,help){
  return div('setting-row',div('',h('h3','',label),help&&info(help)),control)
}
function check(label,value,change,help){
  return div('setting-check',toggle(label,value,change),info(help))
}
function editor(ctx,draft,change){
  const height=ctx.stage.figure.geometry.boundingBox.max.y*100
  const readout=h('output')
  const sample=div('settings-ruler',div('split',span('',message('settings.height')),readout),div('settings-ticks'))
  const buttons=choose('Measurement units',units,draft.units,value=>{
    change('units',value)
    refresh()
  })
  messageAttribute(buttons,'aria-label','settings.units')
  function refresh(){
    for(const b of buttons.children)pressed(b,b.dataset.id===draft.units)
    const factor={mm:10,cm:1,in:1/2.54}[draft.units]
    readout.textContent=fmt(height*factor,draft.units==='mm'?0:1)+' '+draft.units
  }
  refresh()
  const reset=messageButton('settings.resetWidths',()=>{
    change('toolsleftWidth',0)
    change('propertiesrightWidth',0)
    reset.disabled=true
    setMessage(reset.lastChild,'settings.defaultWidths')
  },'RotateCcw','secondary')
  reset.disabled=!draft.toolsleftWidth&&!draft.propertiesrightWidth
  return div('settings-editor',h('h3','',message('settings.units')),buttons,sample,
    check(message('settings.showLimits'),draft.showEnds,v=>change('showEnds',v),
      message('settings.showLimitsHelp')),
    option(message('settings.workspace'),reset,message('settings.workspaceHelp')),
    check(message('settings.collapse'),draft.toolsCollapsed,v=>change('toolsCollapsed',v),
      message('settings.collapseHelp')))
}

function bodyRanges(draft,change){
  const write=(key,value)=>change('ranges',{...draft.ranges,[key]:value})
  const slider=attr(h('input'),{type:'range',min:1,max:5,step:.1,'aria-label':'Range multiplier'})
  messageAttribute(slider,'aria-label','settings.rangeMultiplier')
  const output=h('output')
  slider.value=draft.ranges.multiplier
  const update=()=>output.textContent=fmt(slider.valueAsNumber,1)+'×'
  slider.oninput=()=>{write('multiplier',slider.valueAsNumber);update()}
  update()
  const multiplier=div('settings-multiplier',div('split',span('',message('settings.rangeMultiplier')),slider,output),
    info(message('settings.rangeHint')))
  multiplier.hidden=!draft.ranges.unlock
  return div('',
    check(message('settings.measurements'),draft.ranges.showMeasurements,v=>write('showMeasurements',v),message('settings.measurementsHint')),
    check(message('settings.scaleRanges'),draft.ranges.scaleByHeight,v=>write('scaleByHeight',v),message('settings.scaleRangesHint')),
    check(message('settings.unlockRanges'),draft.ranges.unlock,v=>{write('unlock',v);multiplier.hidden=!v},message('settings.unlockRangesHint')),
    multiplier)
}

function fabric(ctx,draft,change,studio){
  const name=studio?'Studio one-piece':'Base layer'
  const color=attr(h('input'),{type:'color','aria-label':name+' color'})
  const hex=attr(h('input','base-hex'),{type:'text','aria-label':name+' hex color',maxlength:7,spellcheck:false})
  const opacity=attr(h('input'),{type:'range',min:0,max:100,step:1,'aria-label':'Tint opacity'})
  const percent=h('output')
  function refresh(){
    color.value=studio?draft.studioOnePiece.color:draft.baseLayerColor??ctx.s.look.skin
    hex.value=color.value.toUpperCase()
    if(studio){
      opacity.value=draft.studioOnePiece.opacity
      percent.textContent=opacity.value+'%'
      opacity.setAttribute('aria-valuetext',percent.textContent)
    }
  }
  function apply(value){
    if(studio)change('studioOnePiece',value===null?defaultTint:{color:value,opacity:opacity.valueAsNumber})
    else change('baseLayerColor',value)
    refresh()
  }
  color.oninput=opacity.oninput=()=>apply(color.value)
  hex.oninput=()=>{
    const value=hex.value.trim().replace(/^#/,'')
    if(/^[0-9a-f]{6}$/i.test(value))apply('#'+value.toLowerCase())
  }
  hex.onchange=refresh
  hex.onkeydown=e=>{if(e.key==='Enter')hex.blur()}
  refresh()
  const panel=div('base-layer-settings',titleRow(studio?'Fabric tint':'Export base layer',
    button(studio?'Reset tint':'Reset color',()=>apply(null),'RotateCcw','link')),
    div('split',span('',studio?'Tint color':'Top and shorts'),div('swatches',h('label','add-color',color),hex)),
    studio&&div('split tint-opacity',span('','Tint opacity'),opacity,percent),
    info(studio?'Turn off Show clothing in Studio to see the tint over the opaque fabric.':
      'Applies to the fitted layer in texture exports. Reset to follow each character’s skin color.'))
  bindColors(panel)
  return panel
}

// Both the viewport inspector and the application dialog use these fields.
export function viewportPages(ctx,draft,change){
  const epic=ctx.s.engine==='epic'
  const flag=(key,label,description)=>check(label,draft[key],v=>change(key,v),description)
  const routine=select('',routines,draft.routine,v=>change('routine',v))
  messageAttribute(routine.querySelector('select'),'aria-label','settings.previewRoutine')
  return [
      {id:'overlays',title:'Overlays',fields:['ruler','allBones'],aliases:'guides pose skeleton bones',
        content:div('',flag('ruler',message('settings.heightRuler'),message('settings.heightRulerHint')),
          flag('allBones',message('settings.allJoints'),message('settings.allJointsHint')))},
      {id:'camera',title:'Camera',fields:['camera'],project:true,aliases:'lens fov clipping projection zoom orbit',
        content:cameraPanel(ctx,draft,change)},
      {id:'studio',title:'Studio one-piece',fields:['studioOnePiece'],aliases:'clothing suit colour',
        content:fabric(ctx,draft,change,true)},
      epic&&{id:'playback',title:'Playback',fields:['routine','sitting.fullBake'],aliases:'animation motion dynamic preview cache',
        content:div('',option(message('settings.previewRoutine'),routine,message('settings.previewRoutineHint')),
          flag('sitting.fullBake',message('settings.fullBake'),message('settings.fullBakeHint')))}
  ].filter(Boolean)
}

// Pages own their controls and searchable aliases. The dialog retains the
// mounted controls across navigation, including partially typed values.
export function settingsPages(ctx,session,integrations,changed){
  const {draft}=session
  function change(key,value){session.change(key,value);changed()}
  const epic=ctx.s.engine==='epic'
  const flag=(key,label,description)=>check(label,draft[key],v=>change(key,v),description)
  const size=(key,label,choices)=>{
    const control=select('',choices,draft[key],v=>change(key,+v))
    messageAttribute(control.querySelector('select'),'aria-label',label)
    return control
  }
  return [
    {title:'General',icon:'SlidersHorizontal',pages:[
      {id:'editor',title:'Editor',fields:['units','showEnds','toolsCollapsed','toolsleftWidth','propertiesrightWidth'],aliases:'measurements cm mm in inches centimeters millimeters range limits',
        content:editor(ctx,draft,change)},
      epic&&{id:'ranges',title:'Body ranges',fields:['ranges'],project:true,aliases:'pins bounds',
        content:bodyRanges(draft,change)}
    ]},
    {title:'Viewport',icon:'Monitor',pages:viewportPages(ctx,draft,change)},
    {title:'Export',icon:'Download',pages:[
      {id:'capture',title:'Image capture',fields:['captureSize','transparentPNG'],aliases:'screenshot snapshot',
        content:div('',option(message('settings.pngResolution'),size('captureSize','settings.pngResolution',captureSizes),message('settings.pngResolutionHint')),
          flag('transparentPNG',message('settings.transparent'),message('settings.transparentHint')))},
      {id:'textures',title:'Textures',fields:['textureSize','baseLayerColor'],aliases:'resolution maps glb colour',
        content:div('',option(message('export.textureSize'),size('textureSize','settings.textureSize',textureSizes)),fabric(ctx,draft,change,false))}
    ]},
    {title:'Integrations',icon:'LockKeyhole',pages:[packagesPage(),web&&companionPage(session,change),mcpPage(ctx.assistant),...integrations.pages]}
  ].map(group=>({...group,pages:group.pages.filter(Boolean)}))
}
