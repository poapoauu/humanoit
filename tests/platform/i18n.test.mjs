import assert from 'node:assert/strict'
import {test} from 'node:test'
import {languages,resolveLanguage,translate} from '../../src/i18n/index.js'

test('selects a supported locale from browser preferences',()=>{
  assert.equal(resolveLanguage(['fr-FR','zh-Hans-CN','en-US']),'zh-CN')
  assert.equal(resolveLanguage(['zh-TW','en-GB']),'en')
  assert.equal(resolveLanguage(['ja']),'en')
  assert.equal(resolveLanguage(),'en')
})

test('falls back to English and preserves named values',()=>{
  const name='Face {name} · 身体'
  assert.equal(translate('zh-CN','export.for',{name}),'导出 '+name)
  assert.equal(translate('ja','project.save'),'Save project')
})

test('translation catalogs use known keys and preserve placeholders',()=>{
  const english=languages.find(({id})=>id==='en').messages
  const names=pattern=>[...new Set(pattern.match(/\{[a-zA-Z][\w]*\}/g)||[])].sort()
  for(const {id,messages} of languages){
    for(const [key,value] of Object.entries(messages)){
      assert.ok(Object.hasOwn(english,key),id+' '+key)
      assert.ok(value.trim(),id+' '+key)
      assert.deepEqual(names(value),names(english[key]),id+' '+key)
    }
  }
})
