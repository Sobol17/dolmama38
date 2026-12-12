import {env} from 'cloudflare:workers'
import {z} from 'zod'
import {db,readMenu,type Catalog} from './cafe'
import seed from './docs/seed.json'

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const error=(message:string,status=400)=>json({error:message},status)
const changed=()=>error('Меню изменилось. Обновите страницу и проверьте данные.',409)
const states=['new','cooking','ready','issued'] as const
const id=z.string().regex(/^[a-z][a-z0-9-]{0,40}$/)
const photo=/^\/api\/photos\/[a-f0-9-]{36}$/
const name=z.string().trim().min(1)
const category=z.object({id:id.optional(),name:name.max(40),icon:z.enum(['cloche','flame','bread','soup','leaf','cake','glass','grid'])})
const dish=z.object({id:id.optional(),name:name.max(90),cat:id,weight:z.string().trim().max(40),desc:z.string().trim().max(800),
  price:z.number().int().min(1).max(99999),veg:z.number().int().min(0).max(1),spicy:z.number().int().min(0).max(1),
  hidden:z.boolean().optional(),image:z.string().refine(src=>photo.test(src)||src==='assets/placeholder.svg'||seed.dishes.some(d=>d.image===src))})
const order=z.object({token:z.string().uuid(),name:name.max(50),pay:z.enum(['card','cash']),comment:z.string().trim().max(400),
  items:z.record(id,z.number().int().min(1).max(99)),revision:z.number().int()})
const normalize=(s:string)=>s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ')
async function editMenu(action:string,body:Record<string,unknown>){
  const {revision,categories,dishes}=await readMenu()
  if(revision!==body.revision)return changed()
  let target=''
  if(action==='category'){
    const c=category.parse(body)
    if(c.id==='all')return error('Выберите категорию.')
    if(categories.some(([key,title])=>key!==c.id&&normalize(title)===normalize(c.name)))return error('Категория с таким названием уже есть.')
    target=c.id||'c-'+crypto.randomUUID()
    const value=[target,c.name,c.icon]
    const i=categories.findIndex(([key])=>key===target)
    if(c.id&&i<1)return changed()
    if(i>0)categories[i]=value
    else categories.push(value)
  }else if(action==='dish'){
    const d=dish.parse(body)
    if(!categories.some(([key])=>key===d.cat&&key!=='all'))return error('Выберите категорию.')
    target=d.id||'d-'+crypto.randomUUID()
    const i=dishes.findIndex(item=>item.id===target)
    if(d.id&&i<0)return changed()
    if(i>=0)dishes[i]={...dishes[i],...d,id:target}
    else dishes.unshift({...d,id:target})
  }else{
    target=id.parse(body.id)
    const item=dishes.find(d=>d.id===target)
    if(!item)return changed()
    item.hidden=z.boolean().parse(body.hidden)
  }
  const data=JSON.stringify({categories,dishes})
  const result=revision===0
    ?await db().prepare('INSERT OR IGNORE INTO menu(id,revision,data) VALUES(1,1,?)').bind(data).run()
    :await db().prepare('UPDATE menu SET data=?,revision=revision+1 WHERE id=1 AND revision=?').bind(data,revision).run()
  return result.meta.changes?json({target,revision:revision+1,categories,dishes}):changed()
}

type Items = Record<string,number>
function pricedItems(menu:Catalog,items:Items){
  return Object.entries(items).map(([id,qty])=>{
    const d=menu.dishes.find(item=>item.id===id&&!item.hidden)
    if(!d)return null
    return {id,name:d.name,price:d.price,image:d.image,qty}
  })
}
type Row={id:number,created:number,changed:number,state:string,details:string}
const ticket=(row:Row)=>({number:1000+row.id,time:row.created,changed:row.changed,state:row.state,...JSON.parse(row.details)})
const columns='id,created,changed,state,details'
const insert='INSERT OR IGNORE INTO orders(token,created,changed,state,details) VALUES(?,?,?,?,?)'
const presets:[string,Items,string,string,number][]=[
 ['Михаил',{kebab:2,vegetables:1},'','ready',28],
 ['Анна',{khinkali:5,kharcho:1},'Без кинзы, пожалуйста','cooking',19],
 ['Сергей',{shashlik:1,eggplant:1,mors:2},'','cooking',13],
 ['Елена',{adjara:1,tan:1},'','new',6],
 ['Артём',{dolma:2,salad:1,mors:2},'Соус отдельно','new',2]
]
async function initialQueue(){
  if(await db().prepare("SELECT id FROM orders WHERE token='demo-0'").first())return
  const now=Date.now()
  await db().batch(presets.map(([name,items,comment,state,minutes],i)=>{
    const created=now-minutes*60000
    const details={name,pay:i%2?'cash':'card',comment,lines:pricedItems(seed,items)}
    return db().prepare(insert).bind('demo-'+i,created,created,state,JSON.stringify(details))
  }))
}

async function newOrder(data:unknown){
  const {token,items,name,pay,comment,revision}=order.parse(data)
  const lookup=()=>db().prepare('SELECT '+columns+' FROM orders WHERE token=?').bind(token).first<Row>()
  const existing=await lookup()
  if(existing)return json(ticket(existing))
  const menu=await readMenu()
  const lines=pricedItems(menu,items)
  if(menu.revision!==revision||lines.some(l=>!l))return changed()
  if(!lines.length)return error('Корзина пуста.')
  const now=Date.now()
  const result=await db().prepare(insert+' RETURNING '+columns).bind(token,now,now,'new',JSON.stringify({name,pay,comment,lines})).first<Row>()
  const saved=result??await lookup()
  return saved?json(ticket(saved)):error("Заказ не подтверждён.",503)
}

export async function GET(req:Request){
  const url=new URL(req.url)
  const path=url.pathname.replace(/\/$/,'')
  if(path==='/api/menu'){
    const menu=await readMenu()
    return json(String(menu.revision)===url.searchParams.get('after')?{revision:menu.revision}:menu)
  }
  if(path==='/api/orders'){
    await initialQueue()
    const rows=await db().prepare("SELECT "+columns+" FROM orders WHERE state!='issued' OR id IN (SELECT id FROM orders WHERE state='issued' ORDER BY changed DESC LIMIT 50) ORDER BY created DESC,id DESC").all<Row>()
    return json(rows.results.map(ticket))
  }
  if(photo.test(path)){
    const object=await env.BUCKET!.get(path.slice(1))
    if(object)return new Response(object.body,{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=31536000, immutable'}})
  }
  return error('Не найдено.',404)
}
export async function POST(req:Request){
  const action=new URL(req.url).pathname.replace(/\/$/,'').split('/').pop()!
  const type=req.headers.get('content-type')
  if(req.headers.get('x-cafe')!=='demo'||req.headers.get('sec-fetch-site')==='cross-site')return error('Ошибка запроса.',403)
  try{
    if(action==='photos'){
      if(type!=='image/jpeg'||Number(req.headers.get('content-length'))>2000000)return error('Выберите фотографию меньшего размера.')
      const bytes=new Uint8Array(await req.arrayBuffer())
      if(bytes.length>2000000||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)return error('Не удалось прочитать фото.')
      const path='/api/photos/'+crypto.randomUUID()
      await env.BUCKET!.put(path.slice(1),bytes,{httpMetadata:{contentType:'image/jpeg'}})
      return json({path})
    }
    if(type!=='application/json'||Number(req.headers.get('content-length'))>50000)return error('Проверьте данные.')
    const body=await req.json() as Record<string,unknown>
    if(['category','dish','availability'].includes(action))return await editMenu(action,body)
    if(action==='orders')return await newOrder(body)
    if(action==='status'){
      const tokens=z.array(z.string().uuid()).min(1).max(10).parse(body.tokens)
      const rows=await db().prepare('SELECT token,state FROM orders WHERE token IN ('+tokens.map(()=>'?').join(',')+')').bind(...tokens).all()
      return json(rows.results)
    }
    if(action==='state'){
      const {number,from,to}=z.object({number:z.number().int().gt(1000),from:z.enum(states),to:z.enum(states)}).parse(body)
      if(Math.abs(states.indexOf(from)-states.indexOf(to))!==1)return error('Проверьте статус.')
      const updated=await db().prepare('UPDATE orders SET state=?,changed=? WHERE id=? AND state=? RETURNING '+columns).bind(to,Date.now(),number-1000,from).first<Row>()
      return updated?json(ticket(updated)):error('Статус уже изменился. Проверьте заказ.',409)
    }
    return error('Не найдено.',404)
  }catch(e){
    if(e instanceof z.ZodError||e instanceof SyntaxError)return error('Проверьте заполнение полей.')
    return error('Не удалось сохранить. Попробуйте ещё раз.',503)
  }
}
