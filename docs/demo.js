// Browser-only API for GitHub Pages. Each change runs in a single IndexedDB transaction.
const stages = ['new','cooking','ready','issued']
const presets = [
  ['Михаил',{kebab:2,vegetables:1},'','ready',28],
  ['Анна',{khinkali:5,kharcho:1},'Без кинзы, пожалуйста','cooking',19],
  ['Сергей',{shashlik:1,eggplant:1,mors:2},'','cooking',13],
  ['Елена',{adjara:1,tan:1},'','new',6],
  ['Артём',{dolma:2,salad:1,mors:2},'Соус отдельно','new',2]
]
function fail(message,status=400) {
  throw Object.assign(new Error(message), {status})
}
function changed() {
  fail('Меню изменилось. Обновите страницу и проверьте данные.',409)
}
function lines(menu,items) {
  const result = Object.entries(items).map(([id,qty]) => {
    const item = menu.dishes.find(d => d.id===id && !d.hidden)
    if (!item) changed()
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) fail('Проверьте количество.')
    return {id,qty,name:item.name,image:item.image,price:item.price}
  })
  if (!result.length) fail('Корзина пуста.')
  return result
}
export function initialState(seed) {
  const menu = {...structuredClone(seed),revision:0}
  const orders = presets.map(([name,items,comment,state,minutes],i) => {
    const time = Date.now()-minutes*60000
    return {number:1001+i,token:'demo-'+i,time,changed:time,state,name,comment,pay:i%2?'cash':'card',lines:lines(menu,items)}
  }).reverse()
  return {menu,orders}
}
const normalize = s => s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim()
function edit(menu,action,body) {
  if (body.revision!==menu.revision) changed()
  let target=body.id
  if (action==='category') {
    target ||= 'c-'+crypto.randomUUID()
    const {name,icon}=body
    const index=menu.categories.findIndex(([id])=>id===target)
    if (body.id && index<1) changed()
    if (!name.trim() || name.length>40) fail('Укажите название категории.')
    if (menu.categories.some(([id,title])=>id!==target && normalize(title)===normalize(name))) {
      fail('Категория с таким названием уже есть.')
    }
    const value=[target,name.trim(),icon]
    if (index>0) menu.categories[index]=value
    else menu.categories.push(value)
  } else {
    const index=menu.dishes.findIndex(item=>item.id===target)
    if (body.id && index<0) changed()
    if (action==='availability') {
      if (index<0) changed()
      menu.dishes[index].hidden=!!body.hidden
    } else {
      target ||= 'd-'+crypto.randomUUID()
      const {cat,name,price,image,desc,weight,veg,spicy,hidden}=body
      if (!menu.categories.some(([id])=>id===cat && id!=='all')) fail('Выберите категорию.')
      if (!name.trim() || !Number.isInteger(price) || price<1 || price>99999) fail('Проверьте название и цену.')
      if (!/^assets\/[\w-]+\.(webp|svg)$/.test(image) && !/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(image)) fail('Проверьте фотографию.')
      const item={id:target,cat,name,price,image,desc,weight,veg,spicy,hidden}
      if (index>=0) menu.dishes[index]=item
      else menu.dishes.unshift(item)
    }
  }
  menu.revision++
  return {...menu,target}
}

export function handle({menu,orders},path,body) {
  const [action,query]=path.split('?')
  if (action==='menu') {
    return new URLSearchParams(query).get('after')===String(menu.revision) ? {revision:menu.revision} : menu
  }
  if (['dish','availability','category'].includes(action)) return edit(menu,action,body)
  if (action==='orders') {
    if (!body) {
      const issued=orders.filter(o=>o.state==='issued').sort((a,b)=>b.changed-a.changed).slice(0,50)
      return orders.filter(o=>o.state!=='issued'||issued.includes(o))
    }
    const {token,items,name,pay,comment,revision}=body
    let ticket=orders.find(o=>o.token===token)
    if (!ticket) {
      if (revision!==menu.revision) changed()
      const time=Date.now()
      ticket={number:(orders[0]?.number??1000)+1,time,changed:time,token,state:'new',name,pay,comment,lines:lines(menu,items)}
      orders.unshift(ticket)
    }
    // Do not duplicate uploaded photos in the storefront's localStorage receipts.
    return {...ticket,lines:ticket.lines.map(({image,...line})=>({...line,image:image.startsWith('data:')?'assets/placeholder.svg':image}))}
  }
  if (action==='status') return orders.filter(o=>body.tokens.includes(o.token)).map(({token,state})=>({token,state}))
  if (action==='state') {
    const ticket=orders.find(o=>o.number===body.number)
    if (!ticket || ticket.state!==body.from) fail('Статус уже изменился. Проверьте заказ.',409)
    if (!stages.includes(body.to) || Math.abs(stages.indexOf(body.to)-stages.indexOf(body.from))!==1) fail('Проверьте статус.')
    ticket.state=body.to
    ticket.changed=Date.now()
    return ticket
  }
  fail('Не найдено.',404)
}

function photo(file) {
  if (file.type!=='image/jpeg' || file.size>2000000) fail('Выберите фотографию меньшего размера.')
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve({path:reader.result})
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export async function openDemo(seed) {
  const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('dolmama38-pages-v1',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('cafe')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>resolve(request.result)
  })
  async function api(path,body) {
    if (path==='photos') return photo(body)
    const write=path==='init'||(body!==undefined && path!=='status')
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('cafe',write?'readwrite':'readonly')
      const store=tx.objectStore('cafe')
      const request=store.get('state')
      let result
      tx.oncomplete=()=>resolve(result)
      tx.onabort=()=>reject(tx.error || new Error('Не удалось сохранить данные.'))
      request.onsuccess=()=>{
        try {
          if (path==='init') {
            if (!request.result) store.put(initialState(seed),'state')
            return
          }
          result=handle(request.result,path,body)
          if (write) store.put(request.result,'state')
        } catch (error) {
          reject(error)
          tx.abort()
        }
      }
    })
  }
  await api('init')
  return api
}
