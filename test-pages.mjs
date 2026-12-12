import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { initialState,handle } from './docs/demo.js'
import seed from './docs/seed.json' with {type:'json'}

const data=initialState(seed)
const run=(path,body)=>structuredClone(handle(data,path,body))
assert.equal(run('orders').length,5)
const body={name:'Гость',items:{dolma:2},comment:'',pay:'card',token:crypto.randomUUID(),revision:0}
const o=run('orders',body)
assert.equal(o.number,1006)
assert.equal(run('orders',body).number,o.number)
assert.equal(run('orders').length,6)
assert.equal(run('orders')[0].name,body.name)
for (const [from,to] of [['new','cooking'],['cooking','ready'],['ready','issued'],['issued','ready']]) {
  const change={number:o.number,from,to}
  run('state',change)
  assert.throws(()=>run('state',change),{status:409})
  assert.equal(run('status',{tokens:[body.token]})[0].state,to)
}
const group=run('category',{name:'Завтраки',icon:'grid',revision:0})
assert.throws(()=>run('category',{name:'Каши',icon:'grid',revision:0}),{status:409})
const dish=run('dish',{name:'Каша',cat:group.target,price:200,weight:'200 г',desc:'Рис',veg:1,spicy:0,image:'data:image/jpeg;base64,/9j/',revision:1})
assert.equal(run('menu?after=1').dishes[0].id,dish.target)
assert.deepEqual(run('menu?after=2'),{revision:2})
run('availability',{id:dish.target,hidden:true,revision:2})
assert.throws(()=>run('orders',{...body,token:crypto.randomUUID(),items:{[dish.target]:1},revision:3}),{status:409})
for(const file of ['index.html','admin/index.html']) {
  const html=readFileSync('docs/'+file,'utf8')
  const root='https://sobol17.github.io/dolmama38/'
  const base=new URL(html.match(/<base href="([^"]+)"/)?.[1]||'.',root+file)
  assert.equal(base.href,root)
  for(const [,value] of html.replace(/<base [^>]+>/g,'').matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(https:|tel:|#)/.test(value)) continue
    const url=new URL(value,base)
    assert.ok(url.href.startsWith(root))
    assert.ok(existsSync('docs/'+url.pathname.slice('/dolmama38/'.length)),value)
  }
}
console.log('OK — Pages, пути, категории, фотографии, пробный заказ, статусы и защита от повторов')
