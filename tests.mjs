// Проверка прикладной логики на имитации DOM и Telegram WebApp.
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'

const dist = new URL('./docs/',import.meta.url)
const read = f=>readFileSync(new URL(f,dist),'utf8')
const dom=new Map(), listeners={}, storage=new Map()
function node(s){
  if(!dom.has(s))dom.set(s,{
    href:'assets/fruit.svg#gold',setAttribute(k,v){this[k]=v},
    value:'',dataset:{},innerHTML:'',hidden:false,scrollTop:0,scrollLeft:0,scrollWidth:910,clientWidth:390,open:false,
    classList:{toggle(){}},addEventListener(key,fn){listeners[s+':'+key]=fn},
    showModal(){this.open=true},close(){this.open=false},scrollIntoView(){},scrollTo(){},focus(){}
  })
  return dom.get(s)
}
node('html').dataset.offline='true'
const context=vm.createContext({
  window:{addEventListener(){}},
  document:{getElementById:()=>({textContent:read('seed.json')}),documentElement:node("html"),querySelector:node,querySelectorAll:()=>[],addEventListener(key,fn){listeners[key]=fn}},
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  matchMedia:()=>({matches:true}),
  getComputedStyle:()=>({top:'0px',getPropertyValue:()=>node("html").dataset.theme==="dark"?"#121212":"#fffcf7"}),
  FormData:class {constructor(form){return new Map(Object.entries(form.fields))}}
})
const run=s=>vm.runInContext(s,context)
const initTheme=read('index.html').match(/<script>([\s\S]*?)<\/script>/)[1]
const initialTheme=read('index.html').match(/<html .*?data-theme="(.*?)"/)[1]
function bootTheme(){
  node('html').dataset.theme=initialTheme
  run('{'+initTheme+'}')
  return node('html').dataset.theme
}
assert.equal(bootTheme(),'dark')
storage.set('dolmama-theme','unexpected')
assert.equal(bootTheme(),'dark')
storage.set('dolmama-theme','light')
assert.equal(bootTheme(),'light')
storage.clear()
node('html').dataset.theme=initialTheme
run(initTheme)
for(const name of ["menu.js","ui.js","app.js"])run(read(name))
const click=(act,id)=>listeners.click({target:{closest:()=>({dataset:{act,id}})}})
const submit=(id,fields={})=>listeners['#sheet:submit']({preventDefault(){},target:{id,fields,querySelectorAll:()=>[]}})
const body=()=>node('#sheet').innerHTML
const html=read('index.html')
const tabs=html.match(/<nav class="tabs"[\s\S]*?<\/nav>/)[0]
assert.deepEqual([...tabs.matchAll(/data-act="([^"]+)"/g)].map(m=>m[1]),['menu','search','cart','favs','history'])
assert.match(html,/<footer[\s\S]*?>О кафе<[\s\S]*?href="tel:[\s\S]*?<\/footer>/)
const banners=html.match(/<section class="hero"[\s\S]*?<\/section>/)[0]
const bannerIds=[...banners.matchAll(/data-act="dish" data-id="([^"]+)"/g)].map(m=>m[1])
assert.deepEqual(bannerIds,['dolma','adjara','shashlik'])
for(const id of bannerIds) assert.ok(run('byId')[id])
for(const [,file] of banners.matchAll(/src="([^"]+)"/g))assert.ok(readFileSync(new URL(file,dist)).length>2000)
assert.equal(run('dishes.length'),18)
assert.equal(run('Object.keys(byId).length'),18)
assert.equal(run("categories.every(([id])=>id==='all'||dishes.some(d=>d.cat===id))"),true)
assert.equal((node('#grid').innerHTML.match(/<article/g)||[]).length,18)
for (const name of run("dishes.map(d=>d.image)"))assert.ok(readFileSync(new URL(name,dist)).length>2000)
for (const m of read("index.html").matchAll(/data-icon="([^"]+)"/g))assert.ok(run(`icons["${m[1]}"]`))
node('#query').value="мацун";listeners['#query:input']()
assert.deepEqual([...run("results().map(d=>d.id)")],["dolma","tan"])
click("erase")
click('filters');submit('filtersForm',{sort:'asc',veg:'on'})
assert.equal(run("results().every(d=>d.veg)"),true)
assert.equal(run("results()[0].id"),'tan')
click('clearFilters')
click('favorite','dolma')
click('favs')
assert.equal(run('results().length'),1)
click('search')
assert.equal(run('results().length'),18)
click('menu')
click('dish','dolma')
assert.match(body(),/Долма по-армянски/)
click('plus','portion');click('buy')
assert.equal(run('cart.dolma'),2)
const themeLabel=()=>node('.theme-toggle')['aria-label']
assert.equal(themeLabel(),'Включить светлую тему')
click('theme')
assert.equal(storage.get('dolmama-theme'),'light')
assert.equal(themeLabel(),'Включить тёмную тему')
assert.equal(node('meta[name="theme-color"]').content,'#fffcf7')
assert.equal(run('cart.dolma'),2)
assert.ok(run('favs.has("dolma")'))
click('theme')
assert.equal(storage.get('dolmama-theme'),'dark')
assert.equal(themeLabel(),'Включить светлую тему')
assert.equal(node('meta[name="theme-color"]').content,'#121212')
assert.equal(run('cart.dolma'),2)
assert.equal(run('totals().total'),920)
click('plus','adjara');click('plus','mors');click('cart')
assert.equal(run('totals().total'),1630)
assert.match(body(),/Самовывоз из кафе/)
assert.match(body(),/К оформлению · 1\s630\s₽/)
assert.doesNotMatch(body(),/достав|Укажите адрес|switch/i)
assert.doesNotMatch(read('index.html'),/достав|Укажите адрес|handoff/i)
assert.match(read('index.html'),/class="cafe-loc" href="https:\/\/yandex.ru\/maps[^"]+"[^>]*>[^<]*<span data-icon="pin"><\/span>Мы на картах/)
click('plus','gata')
assert.equal(run('totals().total'),1810)
click("remove","gata")
assert.equal(run('totals().total'),1630)
click('checkout')
assert.doesNotMatch(body(),/достав|name="street"|Укажите адрес/i)
assert.match(body(),/Дальневосточная, 126/)
node('#orderForm').fields={comment:'Без лука',phone:'+7 000 000-00-00'}
click('cart')
click('checkout')
assert.match(body(),/Без лука/)
submit('orderForm')
assert.equal(run("page"),'done')
assert.equal(run('totals().count'),0)
assert.equal(run('historicTotal(orders[0])'),1630)
run('byId.dolma.price+=100')
assert.equal(run('historicTotal(orders[0])'),1630)
run('byId.dolma.price-=100;byId.dolma.hidden=true')
assert.ok(!run('results().some(d=>d.id==="dolma")'))
assert.equal(run('cleanBag(orders[0].items).dolma'),undefined)
assert.equal(run('historicTotal(orders[0])'),1630)
run('byId.dolma.hidden=false')
assert.match(run('card({...byId.dolma,name:"<Гость>"},0)'),/&lt;Гость&gt;/)
assert.ok(!storage.get("dolmama-demo-v1").includes("Без лука"))
click('history');assert.doesNotMatch(body(),/достав/i);click('repeat','0')
assert.equal(run('totals().total'),1630)
click('minus','dolma')
assert.equal(run('cart.dolma'),1)
click('history');click('repeat','0')
assert.equal(run('cart.dolma'),3)
click('close')
run(`change("dolma",1000)`)
assert.equal(run('cart.dolma'),99)
click('dish','dolma')
assert.match(node('#dishBuy').innerHTML,/99 шт/)
click('close')
for(const [name,value,valid] of [['phone','+7 000 000-00-00',true],['phone','123',false],['name','   ',false]]){
  assert.equal(run("validateInput")({name,value,setCustomValidity(s){this.error=s},reportValidity(){return !this.error}}),valid)
}
run('let ready=false, expanded=false, visible=false, header=""; window.Telegram={WebApp:{platform:"android",ready(){ready=true},expand(){expanded=true},isVersionAtLeast(){return true},setHeaderColor(c){header=c},BackButton:{onClick(){},show(){visible=true},hide(){visible=false}}}};telegram()')
assert.equal(run('ready && expanded && !visible'),true)
click('cart');assert.equal(run('visible'),true)
run('back()');assert.equal(run('visible'),false)
assert.equal(run('header'),'#121212')
click('theme')
assert.equal(run('header'),'#fffcf7')
run('localStorage={getItem(){throw Error()},setItem(){throw Error()}}')
click('theme')
assert.equal(bootTheme(),'dark')
assert.equal(run('header'),'#121212')
console.log("OK — смена и восстановление темы, каталог, фильтры, избранное, корзина, самовывоз, форма, повтор и вызовы тестового Telegram WebApp")

