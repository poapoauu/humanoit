import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {createCompanion} from '../../companion/server.mjs'

const origin=new URL(process.argv[2]||'http://127.0.0.1:5850/').origin
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const width of [1200,420]){
    const page=await browser.newPage({locale:'en-US',viewport:{width,height:850}})
    const errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
    await page.goto(origin)
    const launcher=page.getByRole('dialog',{name:'Project launcher'})
    await launcher.getByRole('button',{name:'New Project',exact:true}).waitFor()
    await launcher.getByRole('combobox',{name:'Interface language'}).selectOption('zh-CN')
    await page.getByRole('button',{name:'新建工程',exact:true}).waitFor()
    assert.equal(await page.locator('html').getAttribute('lang'),'zh-CN')
    await page.reload()
    await page.getByRole('button',{name:'新建工程',exact:true}).waitFor()
    await page.getByRole('combobox',{name:'界面语言'}).selectOption('en')
    await launcher.getByRole('button',{name:'New Project',exact:true}).waitFor()
    await page.goto(origin+'/editor.html')
    const companion=page.getByRole('dialog',{name:'Humanoit Companion',exact:true})
    await companion.waitFor()
    assert.equal(await page.locator('#loading button:not([hidden])').count(),0)
    assert.deepEqual(errors,[])
    await page.close()
  }

  const bundle=await build({stdin:{contents:`
    export {initializeLanguage} from './src/i18n/dom.js'
    export {setLanguage} from './src/i18n/index.js'
    export {saveAs,unsavedChanges} from './src/app/nixie/project-dialogs.js'
    export {commandPanel} from './src/app/companion-dialog.js'
    export {accessNotice} from './src/app/companion-access.js'
    export {companionPage} from './src/app/settings/companion.js'
    export {installCompanion} from './src/platform/companion.js'
    export {projectStore} from './src/app/project-catalog.js'
    export {packagesPage} from './src/app/settings/packages.js'
    export {integrationPages} from './src/app/api-keys.js'
    export {mcpPage} from './src/app/settings/mcp.js'
    export {showAbout} from './src/app/about.js'
    export {cameraPanel} from './src/app/camera-panel.js'
    export {gazePad} from './src/app/gaze.js'
    export {eyePanel} from './src/app/eye-panel.js'
    export {featurePanel} from './src/app/dental-panel.js'
    export {fitDialog} from './src/precision/solve/panel.js'
    export {faceBalance} from './src/precision/balance/panel.js'
    export {teethControls} from './src/head/catalog.js'
    export {rangeDialog} from './src/app/range-report.js'
    export {defaultEyes} from './src/portrait/creator-eyes.js'
    export {cameraMatch} from './src/app/reference-camera.js'
    export {referenceOutline} from './src/app/reference-outline.js'
    export {cropReference,referenceImage} from './src/app/reference-images.js'
    export {cameraDefaults} from './src/app/reference-data.js'
    export {previewToolbar} from './src/app/preview-toolbar.js'
    export {creatorCamera,standardLens} from './src/studio/optics.js'
    export {propertyInspector,propertyNumber} from './src/app/inspector.js'
  `,resolveDir:process.cwd()},format:'iife',globalName:'i18nTest',bundle:true,write:false,
  loader:{'.css':'empty'},define:{'import.meta.env.MODE':'"test"','import.meta.env.BASE_URL':'"/"',
    'import.meta.url':'document.baseURI'},
  plugins:[{name:'viewport-fixture',setup(build){
    build.onResolve({filter:/(face-panel|tables|eye-atlas)\.js$/},args=>
      (args.importer.endsWith('eye-panel.js')&&['./face-panel.js','../portrait/eye-atlas.js'].includes(args.path)||
       args.importer.endsWith('creator-eyes.js')&&args.path==='../epic/tables.js')?
        {path:args.path,namespace:'eye-fixture'}:undefined)
    build.onLoad({filter:/.*/,namespace:'eye-fixture'},args=>{
      if(args.path==='./face-panel.js')return {contents:"export function headPanel(){throw Error('Unexpected eye shape panel')}"}
      if(args.path==='../portrait/eye-atlas.js')return {contents:"export const hasEyeMaps=()=>!globalThis.failEyeMaps; export function prepareEyeMaps(){throw Error('Synthetic texture failure')}"}
      return {contents:`
      const rgba=[.2,.3,.4,1]
      const ranges={
        Iris:Object.fromEntries(['IrisRotation','ColorBlend','ColorBlendSoftness','ShadowDetails','LimbalRingSize',
          'LimbalRingSoftness','GlobalSaturation','PrimaryColorU','PrimaryColorV','SecondaryColorU','SecondaryColorV'].map(key=>[key,[0,1]])),
        Pupil:{Dilation:[0,1],Feather:[0,1]},
        Cornea:{Size:[0,1],LimbusSoftness:[0,1]},
        Sclera:{Rotation:[0,1],TransmissionSpread:[0,1],VascularityIntensity:[0,1],VascularityCoverage:[0,1]}
      }
      const reset=Object.fromEntries(Object.entries(ranges).map(([group,fields])=>
        [group,Object.fromEntries(Object.keys(fields).map(key=>[key,.5]))]))
      Object.assign(reset.Iris,{IrisPattern:'Iris001',BlendMethod:'Radial',LimbalRingColor:rgba,GlobalTint:rgba})
      Object.assign(reset.Cornea,{LimbusColor:rgba})
      Object.assign(reset.Sclera,{bUseCustomTint:false,Tint:rgba,TransmissionColor:rgba})
      const initial={EyeLeft:reset,EyeRight:structuredClone(reset)}
      const stock=[structuredClone(initial)]
      stock[0].EyeLeft.Pupil.Dilation=.75
      export default {'portrait/creator-eye-data.json':{ranges,reset,initial,stock}}
      `}
    })
    build.onResolve({filter:/\/epic\/tables\.js$/},args=>
      args.importer.endsWith('motion/clip.js')||args.importer.endsWith('motion\\clip.js')?
        {path:'motion-tables',namespace:'feature-fixture'}:undefined)
    build.onLoad({filter:/.*/,namespace:'feature-fixture'},()=>({
      contents:"export default {'motion/catalog.json':{clips:{}}}"
    }))
    const modules={
      './reference-board.js':'export const referenceBoard=()=>({active:false,sync(){},openOrClose(){}})',
      './control-finder.js':"export const controlFinder=()=>({dot:document.createElement('span'),menu:document.createElement('span'),toggle:document.createElement('button'),close(){}})",
      '../motion/routines.js':"export const routines={standard:{label:'Standard'}}"
    }
    const outlineModules={
      './auto-align/outline.js':'export const outlineRows=()=>[]; export const edgeSamples=()=>[]',
      './auto-align/fit-profile.js':'export const survey={}; export const fitProfile=()=>{}; export const profileControls=()=>{}',
      './auto-align/contact.js':'export const supportFeet=()=>{}',
      '../epic/glutes.js':'export const gluteControls=[]',
      '../epic/breasts.js':'export const breastControls=[]',
      '../rig/schema.js':'export const isRigged=()=>false'
    }
    build.onResolve({filter:/(reference-board|control-finder|routines)\.js$/},args=>
      args.importer.endsWith('preview-toolbar.js')&&Object.hasOwn(modules,args.path)?
        {path:args.path,namespace:'viewport-fixture'}:undefined)
    build.onLoad({filter:/.*/,namespace:'viewport-fixture'},args=>({contents:modules[args.path]}))
    build.onResolve({filter:/auto-align\/|epic\/(glutes|breasts)\.js$|rig\/schema\.js$/},args=>
      args.importer.endsWith('reference-outline.js')&&Object.hasOwn(outlineModules,args.path)?
        {path:args.path,namespace:'outline-fixture'}:undefined)
    build.onLoad({filter:/.*/,namespace:'outline-fixture'},args=>({contents:outlineModules[args.path]}))
    build.onResolve({filter:/^\.\/storage\.js$/},args=>
      args.importer.endsWith('reference-images.js')?{path:args.path,namespace:'reference-image-fixture'}:undefined)
    build.onLoad({filter:/.*/,namespace:'reference-image-fixture'},()=>({
      contents:"export const getAsset=()=>{throw Error('Unexpected asset read')}; export const saveAsset=()=>{throw Error('Unexpected asset write')}"
    }))
  }}]})
  const page=await browser.newPage({locale:'en-US'})
  page.on('pageerror',error=>console.error(error.message))
  const fixture=origin+'/i18n-test-fixture'
  await page.route(fixture,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}))
  await page.goto(fixture)
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  await page.evaluate(()=>{
    i18nTest.initializeLanguage()
    document.body.append(i18nTest.commandPanel({terminal:'PowerShell',command:'echo example',size:1000}))
    i18nTest.saveAs('Sample',()=>{})
  })
  const dialog=page.getByRole('dialog')
  const name='Save project · 示例'
  await dialog.getByRole('textbox',{name:'File name'}).fill(name)
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  assert.equal(await dialog.getByRole('textbox',{name:'文件名'}).inputValue(),name)
  await dialog.getByRole('button',{name:'取消',exact:true}).click()
  await page.getByText('显示命令',{exact:true}).click()
  assert.equal(await page.getByRole('textbox',{name:'安装命令'}).inputValue(),'echo example')
  await page.evaluate(name=>{i18nTest.unsavedChanges(name)},name)
  await dialog.getByText('继续之前要保存对“'+name+'”的更改吗？',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('en'))
  await dialog.getByText('Save changes to “'+name+'” before continuing?',{exact:true}).waitFor()
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
  await page.evaluate(()=>{
    const access={needed:true,denied:false,watch(){},async request(){this.denied=true}}
    document.body.append(i18nTest.accessNotice(access,new AbortController().signal))
  })
  await page.getByRole('button',{name:'Request access',exact:true}).click()
  await page.getByText('Access to Companion is blocked',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  await page.getByText('Companion 访问被阻止',{exact:true}).waitFor()
  await page.getByRole('button',{name:'重新检查',exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('en'))
  await page.getByRole('button',{name:'Check again',exact:true}).waitFor()
  const folder='Projects · 角色'
  await page.evaluate(folder=>{
    i18nTest.installCompanion({
      connected:true,remember:true,
      services:{cloth:{available:true,backend:'metal'},garment:{available:false}},
      disconnect(){
        this.connected=false
        window.dispatchEvent(new Event('humanoit-companion-changed'))
      }
    })
    Object.assign(i18nTest.projectStore,{projectsName:folder,connected:false})
    const {content}=i18nTest.companionPage({draft:{rememberCompanion:true},dirty:()=>false},()=>{})
    document.body.append(content)
  },folder)
  const companion=page.locator('.mcp-page')
  await companion.getByText(folder+' · Access required',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  await companion.getByText(folder+' · 需要访问权限',{exact:true}).waitFor()
  await companion.getByText('已连接到此计算机',{exact:true}).waitFor()
  await companion.getByText('Metal + CPU',{exact:true}).waitFor()
  await companion.getByText('不可用',{exact:true}).waitFor()
  assert.ok(await companion.getByRole('checkbox',{name:'记住此连接'}).isChecked())
  await companion.getByRole('button',{name:'断开连接',exact:true}).click()
  await companion.getByText('已断开连接',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('en'))
  await companion.getByRole('button',{name:'Connect',exact:true}).waitFor()
  await page.route(origin+'/api/**',route=>{
    const {pathname}=new URL(route.request().url())
    const json=pathname==='/api/humanoit/packages'?{present:[],installed:[]}:
      pathname==='/api/humanoit/keys'?{gemini:false,tripo:false}:
      pathname==='/api/forma-hair/status'?{safeHair:true,safeHairSetup:{backend:'cpu'}}:{installed:false}
    return route.fulfill({json})
  })
  await page.evaluate(async()=>{
    const {content,load}=i18nTest.packagesPage()
    document.body.append(content)
    await load()
  })
  const packages=page.locator('.package-list')
  const firstRow=packages.locator('.package-inventory > li').first()
  const packageName=await firstRow.locator('span').first().textContent()
  await packages.getByRole('heading',{name:'External packages',exact:true}).waitFor()
  await firstRow.getByText('Missing',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  await packages.getByRole('heading',{name:'外部资源包',exact:true}).waitFor()
  await packages.getByRole('heading',{name:'Humanoit 内容库',exact:true}).waitFor()
  await firstRow.getByText('缺失',{exact:true}).waitFor()
  assert.equal(await firstRow.locator('span').first().textContent(),packageName)
  const accessories=packages.locator('.accessory-packages')
  const accessoryName=await accessories.locator('.content-package .library-heading > span').first().textContent()
  await accessories.getByRole('button',{name:'隐藏',exact:true}).click()
  await accessories.getByText('已隐藏',{exact:true}).waitFor()
  const hair=packages.locator('.hair-setup')
  await hair.getByRole('heading',{name:'生成 3D 发型',exact:true}).waitFor()
  await hair.getByText('已就绪 · CPU',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('en'))
  await firstRow.getByText('Missing',{exact:true}).waitFor()
  await accessories.getByText('Hidden',{exact:true}).waitFor()
  assert.equal(await accessories.locator('.content-package .library-heading > span').first().textContent(),accessoryName)
  await accessories.getByRole('button',{name:'Show',exact:true}).click()
  await accessories.getByText('Included',{exact:true}).waitFor()
  await hair.getByText('Ready · CPU',{exact:true}).waitFor()
  await page.evaluate(()=>{
    const inspector=i18nTest.propertyInspector()
    inspector.bind({dom:{root:document.body,editor:document.createElement('div'),update(){}}})
    document.body.append(inspector.root)
    window.selectProperty=()=>inspector.select({
      key:'sample-property',title:'Sample object',
      render:watch=>i18nTest.propertyNumber(watch,'Sample value',()=>2,()=>{},()=>({min:0,max:10}))
    },{reveal:false})
  })
  const inspector=page.getByRole('complementary',{name:'Properties',exact:true})
  await inspector.getByText('No selection',{exact:true}).waitFor()
  await page.evaluate(()=>window.selectProperty())
  await inspector.getByRole('spinbutton',{name:'Sample value'}).fill('3.25')
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  const localizedInspector=page.getByRole('complementary',{name:'属性',exact:true})
  await localizedInspector.getByRole('heading',{name:'Sample object',exact:true}).waitFor()
  assert.equal(await localizedInspector.getByRole('spinbutton',{name:'Sample value'}).inputValue(),'3.25')
  await localizedInspector.getByRole('button',{name:'清除选择',exact:true}).click()
  await localizedInspector.getByText('未选择对象',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.showAbout())
  const about=page.getByRole('dialog',{name:'关于 Humanoit',exact:true})
  const credits=about.getByRole('link',{name:'许可证与致谢',exact:true})
  assert.equal(await credits.getAttribute('href'),'./licenses/index.html')
  await about.getByRole('button',{name:'关闭对话框',exact:true}).click()
  await page.evaluate(async()=>{
    const {pages}=i18nTest.integrationPages(()=>{})
    document.body.append(pages[0].content)
    await pages[0].load()
    const changes=new EventTarget()
    const session={changes,enabled:false,statusKey:'mcp.state.Off',
      enable(){this.enabled=true;this.port=5867;this.statusKey='mcp.state.ready';changes.dispatchEvent(new Event('change'))}}
    const {content}=i18nTest.mcpPage(session)
    document.body.append(content)
  })
  const keyInput=page.getByLabel('Gemini API 密钥',{exact:true})
  await keyInput.fill('synthetic-unsaved-value')
  await page.getByRole('button',{name:'启用 MCP',exact:true}).click()
  await page.getByText('准备配对 · 请复制下方指令',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('en'))
  assert.equal(await page.getByLabel('Gemini API key',{exact:true}).inputValue(),'synthetic-unsaved-value')
  await page.getByText('Update on save',{exact:true}).waitFor()
  await page.getByText('Ready to pair · Copy instructions below',{exact:true}).waitFor()
  await page.evaluate(()=>{
    const draft={camera:i18nTest.creatorCamera(i18nTest.standardLens)}
    const ctx={body:{},stage:{camera:{aspect:1.5}}}
    document.body.append(i18nTest.cameraPanel(ctx,draft,(key,value)=>{draft[key]=value}))
  })
  const camera=page.locator('.camera-settings')
  await camera.getByRole('button',{name:'50 mm',exact:true}).click()
  const focal=await camera.getByRole('spinbutton',{name:'Focal length',exact:true}).inputValue()
  assert.equal(Number(focal),50)
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  assert.equal(await camera.getByRole('spinbutton',{name:'焦距',exact:true}).inputValue(),focal)
  await camera.getByRole('checkbox',{name:'正交投影',exact:true}).check()
  await page.evaluate(()=>i18nTest.setLanguage('en'))
  assert.ok(await camera.getByRole('checkbox',{name:'Orthographic',exact:true}).isChecked())
  await camera.getByRole('button',{name:'Reset camera defaults',exact:true}).click()
  assert.equal(await camera.getByRole('checkbox',{name:'Orthographic',exact:true}).isChecked(),false)
  await page.evaluate(()=>{
    const stage=document.createElement('section'),viewport=document.createElement('div')
    const rack=document.createElement('div')
    stage.className='toolbar-test'
    stage.append(rack,viewport)
    document.body.append(stage)
    const ctx={tab:'Body',crop:'full',s:{engine:'epic',look:{shade:'studio'}},
      stage:{baseDistance:1,orbit:{getDistance:()=>1}},eyes:{quick:{}},
      view:{name:()=> 'Left'},motion:{dynamic:true,loading:true,clothStats:{device:'CPU',cached:true}}}
    const toolbar=i18nTest.previewToolbar(ctx,stage,viewport,viewport,rack)
    ctx.shade=mode=>{ctx.s.look.shade=mode;toolbar.sync()}
    ctx.focus=id=>{ctx.crop=id;toolbar.update()}
    toolbar.update()
    toolbar.sync()
  })
  const toolbar=page.locator('.toolbar-test')
  await toolbar.getByRole('combobox',{name:'Focus area',exact:true}).selectOption('head')
  await toolbar.getByRole('button',{name:'Wire',exact:true}).click()
  assert.match(await toolbar.locator('.dynamic-toggle').getAttribute('title'),/Loading… Click to cancel.*NeDO · CPU · Cached/)
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  assert.equal(await toolbar.getByRole('combobox',{name:'相机角度',exact:true}).inputValue(),'left')
  assert.equal(await toolbar.getByRole('combobox',{name:'聚焦范围',exact:true}).inputValue(),'head')
  await toolbar.getByRole('option',{name:'头部',exact:true}).waitFor({state:'attached'})
  assert.equal(await toolbar.getByRole('button',{name:'线框',exact:true}).getAttribute('aria-pressed'),'true')
  await toolbar.getByText('正在准备…',{exact:true}).waitFor()
  assert.match(await toolbar.locator('.dynamic-toggle').getAttribute('title'),/正在加载… 点击取消.*NeDO · CPU · 已缓存/)
  await page.evaluate(()=>{
    const defaults={...i18nTest.cameraDefaults,pivot:0,frame:1}
    let state={...defaults}
    const match=i18nTest.cameraMatch(()=>state,patch=>{
      state=patch?{...state,...patch}:{...defaults}
      match.sync(true)
    },()=>match.sync(false))
    document.body.append(match.panel)
    match.sync(true)
  })
  const referenceCamera=page.locator('.ref-camera')
  await referenceCamera.getByRole('button',{name:'透视',exact:true}).click()
  const lens=referenceCamera.getByRole('spinbutton',{name:'相机焦距数值',exact:true})
  await lens.fill('85')
  await lens.press('Enter')
  await page.evaluate(()=>i18nTest.setLanguage('en'))
  assert.equal(await referenceCamera.getByRole('button',{name:'Perspective',exact:true}).getAttribute('aria-pressed'),'true')
  assert.equal(await referenceCamera.getByRole('spinbutton',{name:'Camera lens value',exact:true}).inputValue(),'85')
  await referenceCamera.getByRole('button',{name:'Decrease Camera lens',exact:true}).click()
  assert.equal(await referenceCamera.getByRole('spinbutton',{name:'Camera lens value',exact:true}).inputValue(),'84.5')
  await referenceCamera.getByRole('button',{name:'Reset reference camera',exact:true}).click()
  await referenceCamera.getByText('Parallel projection',{exact:true}).waitFor()
  await page.evaluate(()=>{
    const ctx={s:{detail:{},targets:{},custom:true},body:{controls:[]},model:{},stage:{render(){}}}
    const outline=i18nTest.referenceOutline(ctx,[],()=>{})
    const fixture=document.createElement('section')
    fixture.className='outline-test'
    fixture.append(outline.toggle,outline.panel)
    document.body.append(fixture)
    outline.show([{angle:'Front',score:()=>.854,rejected:[{}]}],[{before:[.812]}])
  })
  const outline=page.locator('.outline-test')
  await outline.getByText('Front 81.2% → 85.4%',{exact:true}).waitFor()
  await outline.getByText('Fit details (3)',{exact:true}).click()
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  await outline.getByText('正面 81.2% → 85.4%',{exact:true}).waitFor()
  await outline.getByText('拟合详情（3）',{exact:true}).waitFor()
  await outline.getByText('已排除 1 个与其他身体部位交叠的手臂截面。',{exact:true}).waitFor()
  await outline.getByRole('button',{name:'轮廓',exact:true}).click()
  await outline.locator('.outline-panel').waitFor({state:'hidden'})
  await page.evaluate(()=>i18nTest.setLanguage('en'))
  await outline.getByRole('button',{name:'Outline',exact:true}).waitFor()
  await page.evaluate(async()=>{
    const canvas=document.createElement('canvas')
    canvas.width=40
    canvas.height=20
    const context=canvas.getContext('2d')
    context.fillStyle='blue'
    context.fillRect(0,0,40,20)
    const image=new Image()
    image.src=canvas.toDataURL()
    await image.decode()
    i18nTest.cropReference(image,'Front',async file=>{
      const crop=await createImageBitmap(file)
      window.cropResult={width:crop.width,height:crop.height,name:file.name}
      crop.close()
    })
  })
  const crop=page.locator('.ref-crop')
  await crop.getByRole('button',{name:'Right half',exact:true}).click()
  const cropWidth=crop.getByRole('spinbutton',{name:'Width',exact:true})
  await cropWidth.fill('21')
  await crop.getByText('Keep the crop inside the image.',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  await crop.getByRole('heading',{name:'裁剪正面参考图',exact:true}).waitFor()
  await crop.getByText('裁剪范围必须位于图像内。',{exact:true}).waitFor()
  assert.equal(await crop.getByRole('spinbutton',{name:'左边距',exact:true}).inputValue(),'20')
  assert.equal(await crop.getByRole('spinbutton',{name:'宽度',exact:true}).inputValue(),'21')
  assert.ok(await crop.getByRole('button',{name:'应用裁剪',exact:true}).isDisabled())
  await crop.getByRole('button',{name:'右半部分',exact:true}).click()
  await crop.getByRole('button',{name:'应用裁剪',exact:true}).click()
  await page.waitForFunction(()=>window.cropResult)
  assert.deepEqual(await page.evaluate(()=>window.cropResult),{width:20,height:20,name:'Front.png'})
  const importError=await page.evaluate(async()=>{
    let notice
    const ctx={s:{attachments:{}},notify:(message,error)=>{notice={message,error}}}
    const reference=i18nTest.referenceImage(ctx,'Front',[],()=>{})
    await reference.add(new File(['test'],'sample.txt'))
    return notice
  })
  assert.deepEqual(importError,{message:'请选择 PNG、JPEG 或 WebP 格式的参考图。',error:true})
  await page.evaluate(()=>{
    i18nTest.setLanguage('en')
    const expression={lookX:0,lookY:0}
    const gaze=i18nTest.gazePad(()=>expression,(lookX,lookY)=>Object.assign(expression,{lookX,lookY}))
    document.body.append(gaze.root)
  })
  const gaze=page.locator('.gaze-control')
  await gaze.getByRole('group',{name:/Gaze target/}).press('ArrowUp')
  await gaze.getByText('0 / 4',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  await gaze.getByRole('button',{name:'视线回中',exact:true}).waitFor()
  await gaze.getByText('0 / 4',{exact:true}).waitFor()
  await gaze.getByRole('group',{name:/视线目标/}).press('Home')
  await gaze.getByText('0 / 0',{exact:true}).waitFor()
  await page.evaluate(()=>{
    i18nTest.setLanguage('en')
    const s={name:'Test',look:{shade:'studio',eyeSource:'creator',creatorEyes:structuredClone(i18nTest.defaultEyes)},
      head:{expression:{blink:0,lookX:0,lookY:0}}}
    const ctx={tab:'Eyes',s,origin:{state:structuredClone(s)},open:new Map(),watch:fn=>fn(),resetLabel:'last save',
      eyes:{control:document.createElement('div')},
      body:{head:{expressions:[{id:'blink',group:'Eyes',label:'Blink',min:0,max:100,step:1}]}},
      edit:fn=>fn(s),
      task:async(_,fn)=>{try{await fn()}catch(error){document.querySelector('#eye-error').textContent=error.message}}}
    const error=document.createElement('div')
    error.id='eye-error'
    document.body.append(error)
    for(const sub of ['Iris','Optics','Presets','Motion']){
      const panel=i18nTest.eyePanel({...ctx,sub})
      panel.dataset.eyeView=sub
      document.body.append(panel)
    }
  })
  const iris=page.locator('[data-eye-view="Iris"]')
  const optics=page.locator('[data-eye-view="Optics"]')
  const eyes=page.locator('[data-eye-view="Presets"]')
  const motion=page.locator('[data-eye-view="Motion"]')
  await iris.getByRole('combobox',{name:'Blend method'}).waitFor()
  await eyes.getByText('Double-click a preset',{exact:true}).waitFor()
  await eyes.getByRole('button',{name:'Creator eye pair 01',exact:true}).dispatchEvent('click',{detail:1})
  await eyes.getByText('Creator eye pair 01',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  const blend=iris.getByRole('combobox',{name:'混合方式'})
  await blend.getByRole('option',{name:'径向',exact:true}).waitFor({state:'attached'})
  assert.equal(await blend.inputValue(),'Radial')
  await iris.getByRole('group',{name:'主色选择区'}).waitFor({state:'attached'})
  await optics.getByRole('slider',{name:'角膜大小',exact:true}).waitFor()
  await motion.getByText('眼睛姿态',{exact:true}).waitFor()
  const blink=motion.locator('[data-control="blink"]')
  await blink.locator('input[type="range"]').press('ArrowRight')
  assert.match(await blink.locator('.reset-value').getAttribute('title'),/^将.+恢复到上次保存 · 0/)
  assert.match(await blink.locator('.param-label').getAttribute('title'),/^双击将.+恢复到上次保存 · 0/)
  await eyes.getByRole('textbox',{name:'眼睛预设名称'}).waitFor()
  await eyes.getByText('Creator 双眼预设 01',{exact:true}).waitFor()
  assert.ok(await eyes.getByRole('button',{name:'应用到双眼'}).isEnabled())
  await page.evaluate(()=>{globalThis.failEyeMaps=true})
  await eyes.getByRole('button',{name:'应用到双眼'}).click()
  await page.getByText('无法加载 Creator 眼睛贴图，请检查已安装的角色资源。',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('en'))
  await eyes.getByText('Creator eye pair 01',{exact:true}).waitFor()
  await page.evaluate(()=>{
    const limits=[{min:140,max:210}]
    i18nTest.rangeDialog({
      body:{native:{ranges:()=>limits},controls:[{id:0,label:'Height',group:'Global',metric:true}],
        contours:[{minInputValue:140,maxInputValue:210}]},
      model:{values:[168]},s:{name:'Test',targets:{},ranges:{scaleByHeight:true}}
    })
  })
  const rangeDialog=page.getByRole('dialog',{name:'Body target ranges'})
  await rangeDialog.getByRole('rowheader',{name:'Height'}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  const localizedRanges=page.getByRole('dialog',{name:'身体目标范围'})
  await localizedRanges.getByRole('rowheader',{name:'身高'}).waitFor()
  await localizedRanges.getByText('140.00 – 210.00').first().waitFor()
  await localizedRanges.getByRole('button',{name:'完成',exact:true}).click()
  await localizedRanges.waitFor({state:'hidden'})
  await page.evaluate(()=>{
    i18nTest.setLanguage('en')
    const s={head:{teeth:{},lashes:'default'},look:{}}
    const root=document.createElement('div')
    root.id='feature-fixture'
    const ctx={tab:'Face',sub:'Features',s,origin:{state:structuredClone(s)},resetLabel:'starting point',
      body:{head:{teethControls:i18nTest.teethControls}},open:new Map(),watch:fn=>fn(),
      refreshDental(){},repaint(){},focus(){},featureCrop(){return 'eyes'},
      panel(){root.replaceChildren(i18nTest.featurePanel(ctx))}}
    ctx.panel()
    document.body.append(root)
  })
  const features=page.locator('#feature-fixture')
  await features.getByRole('slider',{name:'Dental plaque amount',exact:true}).waitFor({state:'attached'})
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  await features.getByRole('slider',{name:'牙菌斑量',exact:true}).waitFor({state:'attached'})
  await features.getByRole('slider',{name:'示意图 · 覆𬌗',exact:true}).waitFor({state:'attached'})
  await features.getByRole('button',{name:'睫毛',exact:true}).click()
  const melanin=features.getByRole('spinbutton',{name:'黑色素数值',exact:true})
  await melanin.waitFor()
  assert.equal(await melanin.inputValue(),'0.300')
  await page.evaluate(()=>i18nTest.setLanguage('en'))
  assert.equal(await features.getByRole('spinbutton',{name:'Eyelash melanin value',exact:true}).inputValue(),'0.300')
  await page.evaluate(()=>{
    const BrowserWorker=window.Worker
    window.Worker=class{
      constructor(){window.fitWorker=this}
      postMessage(){}
      terminate(){}
    }
    try{i18nTest.fitDialog(new File(['synthetic mesh'],'test.obj'),{},false,()=>{})}
    finally{window.Worker=BrowserWorker}
    window.fitWorker.onmessage({data:{messageKey:'surfaceFit.reading'}})
  })
  const fit=page.getByRole('dialog',{name:'Fit to 3D surface'})
  await fit.getByText('Reading triangles…',{exact:true}).waitFor()
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  const fitZH=page.getByRole('dialog',{name:'拟合到三维表面'})
  await fitZH.getByText('正在读取三角面…',{exact:true}).waitFor()
  await page.evaluate(()=>window.fitWorker.onmessage({data:{rgba:new Uint8ClampedArray(900*900*4)}}))
  await fitZH.getByText('标记第 1 个点，共 7 个 · 屏幕最左侧外眼角',{exact:true}).waitFor()
  assert.equal(await fitZH.getByRole('button',{name:'拟合滑块参数'}).isEnabled(),false)
  const fitCanvas=fitZH.locator('canvas')
  assert.equal(await fitCanvas.getAttribute('aria-label'),'在网格上标记面部标志点')
  await fitCanvas.click({position:{x:40,y:40}})
  await fitZH.getByText('标记第 2 个点，共 7 个 · 同一只眼的内眼角',{exact:true}).waitFor()
  await fitZH.getByRole('button',{name:'撤销标记'}).click()
  await fitZH.getByText('标记第 1 个点，共 7 个 · 屏幕最左侧外眼角',{exact:true}).waitFor()
  await page.evaluate(()=>window.fitWorker.onmessage({data:{entry:{iteration:3,validation:{All:{mean:1.23}}}}}))
  await fitZH.getByText('第 3 步，共 12 步 · 验证点平均误差 1.23 mm',{exact:true}).waitFor()
  await page.evaluate(()=>window.fitWorker.onmessage({data:{rms:.4,fit:{head:{},report:{
    controls:2,samples:50,limits:['left.globeOut','noseWidth'],history:[
      {validation:{All:{mean:2.5,n:10},Eyes:{mean:2.5}}},
      {validation:{All:{mean:1.23,n:10},Eyes:{mean:1.23}},normalWarnings:0}
    ]
  }}}}))
  await fitZH.getByText('2.50 → 1.23 mm · 10 个验证点',{exact:true}).waitFor()
  assert.match(await fitZH.locator('.metric').innerText(),/^眼睛\s*2\.50 → 1\.23 mm$/)
  await fitZH.getByText('达到参数边界 · 眼球间距 · 左, 鼻孔宽度',{exact:true}).waitFor({timeout:5000})
  assert.equal(await fitZH.getByRole('button',{name:'应用拟合'}).isEnabled(),true)
  await page.evaluate(()=>window.fitWorker.onmessage({data:{errorKey:'surfaceFit.offSurface',anchor:825}}))
  await fitZH.getByText('标记落在表面之外 · 屏幕最左侧外眼角',{exact:true}).waitFor()
  await fitZH.getByRole('button',{name:'取消',exact:true}).click()
  await fitZH.waitFor({state:'hidden'})
  await page.evaluate(()=>{
    i18nTest.setLanguage('en')
    const positions=new Float32Array(12000*3)
    const mirrors=new Map()
    for(const [id,x,y] of [[9921,.08,.03],[3896,.035,.06],[4009,.015,.06],[11424,.02,.03],[6135,.028,.005],[5339,.07,-.02]]){
      positions.set([x,y,0],id*3)
      positions.set([-x,y,0],(id+1)*3)
      mirrors.set(id,id+1)
    }
    positions[2977*3+1]=-.05
    const rig={mirrorVertex:id=>mirrors.get(id)??id,apply:()=>({head:{anchor:positions}})}
    const balance=i18nTest.faceBalance({rig,data:{anchor:positions},current:()=>({preset:'neutral'}),
      paint(){},apply(){},preview(){},front(){}})
    document.body.append(balance.root)
    balance.open()
  })
  const balance=page.locator('.face-balance')
  const guides=balance.getByRole('button',{name:'Guides',exact:true})
  assert.equal(await guides.getAttribute('aria-pressed'),'true')
  const target=balance.getByRole('spinbutton',{name:'Eye spacing target percent',exact:true})
  const originalTarget=await target.inputValue()
  await page.evaluate(()=>i18nTest.setLanguage('zh-CN'))
  assert.equal(await balance.getByRole('button',{name:'指南',exact:true}).getAttribute('aria-pressed'),'true')
  assert.equal(await balance.getByRole('spinbutton',{name:'眼间距目标百分比',exact:true}).inputValue(),originalTarget)
  await balance.getByRole('button',{name:'自动',exact:true}).click()
  assert.equal(await balance.getByRole('button',{name:'自动',exact:true}).getAttribute('aria-pressed'),'true')
  await balance.getByRole('combobox',{name:'比例参考'}).selectOption('library')
  await balance.getByRole('option',{name:'工作室均值',exact:true}).waitFor({state:'attached'})
  await page.evaluate(()=>i18nTest.setLanguage('en'))
  assert.equal(await balance.getByRole('combobox',{name:'Balance reference'}).inputValue(),'library')
  const service=createCompanion({origins:[origin],port:0,services:(_,res)=>res.writeHead(404).end()})
  service.listen(0,'127.0.0.1')
  try{
    await once(service,'listening')
    const local='http://127.0.0.1:'+service.address().port
    const connect=lang=>local+'/connect?'+new URLSearchParams({origin,nonce:randomUUID()})+'#lang='+lang
    await page.goto(connect('zh-CN'))
    await page.getByRole('heading',{name:'允许此编辑器连接吗？',exact:true}).waitFor()
    assert.equal(await page.locator('code').textContent(),origin)
    assert.equal(await page.locator('html').getAttribute('lang'),'zh-CN')
    const allow=page.getByRole('button',{name:'允许连接',exact:true})
    assert.ok(await allow.isDisabled())
    await page.getByRole('status').getByText('请返回编辑器，再次选择连接。',{exact:true}).waitFor()
    await page.goto(connect('unsupported'))
    await page.getByRole('heading',{name:'Allow this editor to connect?',exact:true}).waitFor()
    assert.equal(await page.locator('html').getAttribute('lang'),'en')
  }finally{
    service.close()
    service.closeAllConnections()
  }
  console.log('Localization smoke checks passed.')
}finally{
  await browser.close()
}
