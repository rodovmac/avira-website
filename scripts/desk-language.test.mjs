import test from 'node:test'
import assert from 'node:assert/strict'
import {missingFields, translateFields, mergeTranslation, sourceLanguage} from '../app/desk-language.mjs'

test('switch editor language without replacing original, phone, or manual translation',async()=>{
  const doc={kind:'profile',src:'ru',v:{first:'Григорий',last:'Родов',bio:'Автор картин',age:'42',phone:'972500000000',city:'Явне'},tr:{he:{city:'יבנה'}}}
  assert.equal(sourceLanguage(doc.v.bio,'he'),'ru')
  const missing=missingFields(doc,'he')
  const translated=await translateFields(missing,'he',async(text,to)=>{
    assert.equal(text,'Автор картин')
    assert.equal(to,'he')
    return 'צייר'
  })
  const result=mergeTranslation(doc,'he',missing,translated)
  assert.deepEqual(result.tr.he,{first:'גריגורי',last:'רודוב',city:'יבנה',bio:'צייר'})
  assert.deepEqual(missingFields(result,'he'),{})
  assert.deepEqual(missingFields(result,'ru'),{})
  assert.equal(result.v.bio,'Автор картин')
  doc.v.bio='Новая биография'
  doc.tr.he.first='גרגורי'
  const late=mergeTranslation(doc,'he',missing,translated)
  assert.equal(late.tr.he.first,'גרגורי')
  assert.equal(late.tr.he.bio,undefined)
})

test('anonymous work excludes author and numbers from translation',()=>{
  const doc={kind:'art',src:'en',anon:true,v:{title:'Morning',author:'Painter',price:'400',pickup:true,caption:'Sunrise'},tr:{}}
  assert.deepEqual(missingFields(doc,'ar'),{title:'Morning',caption:'Sunrise'})
})