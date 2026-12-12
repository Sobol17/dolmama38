// Изолированная проверка API с настоящей схемой SQLite и локальным хранилищем в памяти.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import assert from 'node:assert/strict'
import vm from 'node:vm'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const sql=new DatabaseSync(':memory:')
sql.exec(read('schema.sql'))
const photos=new Map()
const env={
  DB:{
    prepare(text){
      const statement=sql.prepare(text)
      let params=[]
      return {
        bind(...args){params=args;return this},
        first(){return statement.get(...params)},
        run(){return {meta:statement.run(...params)}},
        all(){return {results:statement.all(...params)}}
      }
    },
    batch:list=>list.map(q=>q.run())
  },
  BUCKET:{put:(path,body)=>photos.set(path,{body}),get:path=>photos.get(path)}
}
const modules={'cloudflare:workers':{env},'./docs/seed.json':JSON.parse(read('docs/seed.json'))}
const require=createRequire(import.meta.url)
function load(path){
  const code=ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
  const exports={}
  vm.compileFunction(code,['exports','require'])(exports,n=>modules[n]||require(n))
  return exports
}
modules['./cafe']=load('cafe.ts')
const {GET,POST}=load('api.ts')
const get=path=>GET(new Request('https://cafe.test/api/'+path))
const post=async(path,body,status=200)=>{
  const photo=body instanceof Uint8Array
  const res=await POST(new Request('https://cafe.test/api/'+path,{method:'POST',
    headers:{'content-type':photo?'image/jpeg':'application/json','x-cafe':'demo'},
    body:photo?body:JSON.stringify(body)}))
  assert.equal(res.status,status,path)
  return res.json()
}
assert.equal((await (await get('orders')).json()).length,5)
assert.equal((await (await get('orders')).json()).length,5)
const cat=await post('category',{name:'Завтраки',icon:'cloche',revision:0})
await post('category',{name:'завтраки',icon:'leaf',revision:1},400)
await post('category',{name:'Пироги',icon:'bread',revision:0},409)
const {path}=await post('photos',new Uint8Array([255,216,255,1,2]))
assert.equal((await get(path.slice(5))).headers.get('Content-Type'),'image/jpeg')
const product={name:'Завтрак',desc:'Описание <тест>',weight:'200 г',cat:cat.target,price:370,veg:1,spicy:0,image:path}
const dish=await post('dish',{...product,revision:1})
const customer={revision:2,items:{[dish.target]:2},token:crypto.randomUUID(),name:'Демо',comment:'Без соли',phone:'000',pay:'card'}
const order=await post('orders',customer)
assert.equal(order.number,(await post('orders',customer)).number)
assert.equal(order.lines[0].price,370)
assert.equal(order.phone,undefined)
assert.equal(order.comment,'Без соли')
const transition=(from,to,status=200)=>post('state',{number:order.number,from,to},status)
await transition('new','ready',400)
await transition('new','cooking')
await transition('new','cooking',409)
await transition('cooking','ready')
assert.equal((await post('status',{tokens:[customer.token]}))[0].state,'ready')
await transition('ready','issued')
await transition('issued','ready')
await post('dish',{...product,id:dish.target,price:440,revision:2})
await post('availability',{id:dish.target,hidden:true,revision:3})
await post('orders',{...customer,revision:4,token:crypto.randomUUID()},409)
const list=await (await get('orders')).json()
assert.equal(list.length,6)
assert.equal(list.find(o=>o.number===order.number).lines[0].price,370)
assert.equal((await (await get('menu')).json()).dishes[0].hidden,true)
const page=await modules['./cafe'].menuPage('<!--menu-data-->')
assert.doesNotMatch(await page.text(),/<тест>/)
sql.close()
console.log('OK — категории, цены, фото, стоп-лист, статус, повтор запроса, архив и конфликт изменений')
