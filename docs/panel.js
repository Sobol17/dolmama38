"use strict"
const modal=$('#modal'),sheet=$('#sheet'),find=$('#find'),toast=$('#toast')
const stages=['new','cooking','ready','issued']
const labels=['Новые','В работе','Готовы','Выданы']
const actions=['В готовку','Готово','Выдать']
const glyphs=['chef','check','bag']
const pages={orders:'Заказы',menu:'Меню',archive:'Архив'}
const placeholder='assets/placeholder.svg'
let view,stage='new',group='all',ordersList=[],loaded=false,busy=false,polling=false,version=0,toastTimer,undo
let upload=null,previewUrl,editingRevision
const words=()=>normalize(find.value.replace(/№/g,'')).split(/\s+/)
const matches=s=>words().every(w=>normalize(s).includes(w))
function theme(){
  const dark=document.documentElement.dataset.theme==='dark'
  $('.theme-toggle').setAttribute('aria-label',dark?'Включить светлую тему':'Включить тёмную тему')
  $('link[rel=icon]').href='assets/fruit.svg'+(dark?'#gold':'')
  $('meta[name=theme-color]').content=dark?'#121212':'#fffcf7'
}
function notify(text,reverse){
  clearTimeout(toastTimer)
  toast.hidden=false
  undo=reverse
  toast.innerHTML=esc(text)+(reverse?'<button data-do="undo">Отменить</button>':'')
  toastTimer=setTimeout(()=>toast.hidden=true,reverse?6500:3000)
}
function warn(msg){
  $('#warning').hidden=!msg
  $('#warning').innerHTML=msg?esc(msg)+' <button data-do="reload">Обновить</button>':''
}
function blank(title,key='ticket'){
  return `<div class="blank">${icon(key)}<span>${title}</span></div>`
}
function show(title,html){
  sheet.innerHTML=`<div class="sheet-head"><h2 id="sheetTitle">${title}</h2><button class="circle" data-do="close" aria-label="Закрыть">${icon('x')}</button></div><div class="alert" role="alert" hidden></div>${html}`
  modal.showModal()
  modal.scrollTop=0
}
function hide(){
  modal.close()
  sheet.innerHTML=''
  if(previewUrl)URL.revokeObjectURL(previewUrl)
  previewUrl=upload=null
}
function problem(message){
  if(!modal.open)return notify(message)
  $('.alert').textContent=message
  $('.alert').hidden=false
  modal.scrollTop=0
}
async function run(button,task){
  if(busy)return
  busy=true
  version++
  if(button)button.disabled=true
  try{await task();warn('')}
  catch(e){
    problem(e.status?e.message:'Не удалось сохранить. Проверьте соединение и повторите.')
    if(e.status===409)warn(e.message)
  }finally{if(button)button.disabled=false;busy=false}
}
function displayTime(time,full=false){
  const opts={timeZone:'Asia/Irkutsk',hour:'2-digit',minute:'2-digit'}
  const day=d=>new Date(d).toLocaleDateString('ru-RU',{timeZone:opts.timeZone})
  if(full||day(time)!==day(Date.now()))Object.assign(opts,{day:'numeric',month:'short'})
  return new Date(time).toLocaleString('ru-RU',opts)
}
function orderSum(o){return rub(o.lines.reduce((a,l)=>a+l.qty*l.price,0))}
function itemLines(o,details=false){
  return `<div class="lines">${o.lines.map(l=>`<div class="item-row">
    <img alt="" src="${esc(l.image)}"><span>${esc(l.name)}${details?`<small class="muted"> · ${rub(l.price)}</small>`:''}</span>
    <em>× ${l.qty}</em><b>${rub(l.price*l.qty)}</b></div>`).join('')}</div>
    ${o.comment?`<div class="note">${icon('message')}${esc(o.comment)}</div>`:''}`
}
function summaryLine(o){
  const s=stages.indexOf(o.state)
  return `<div class="ticket-bottom"><strong>${orderSum(o)}</strong>${s<3?`<button class="primary ${['','finish','issue'][s]}" data-do="advance" data-id="${o.number}" data-state="${o.state}" aria-label="${actions[s]} · № ${o.number}">${icon(glyphs[s])}${actions[s]}</button>`:''}</div>`
}
function meta(o){
  return `<div class="meta"><span>${esc(o.name)}</span><span>${o.pay==='cash'?'Наличными':'Картой'}</span></div>`
}
function ticket(o){
  return `<article class="ticket"><button class="ticket-top" data-do="details" data-id="${o.number}" aria-label="Открыть заказ № ${o.number}">
    <strong>№ ${o.number}</strong><span class="time">${icon('clock')}${displayTime(o.time)}</span>${icon('right')}</button>
    ${meta(o)}${itemLines(o)}${summaryLine(o)}</article>`
}
function details(o){
  const s=stages.indexOf(o.state)
  show('Заказ № '+o.number,`<div class="sheet-body"><div class="movement">
    <span class="stamp" data-stage="${o.state}">${orderStates[o.state]}</span>
    <span class="time">${displayTime(o.time,true)}</span></div>
    <div>${meta(o)}<span class="muted">Самовывоз · ${pickupAddress}</span></div>
    ${itemLines(o,true)}${summaryLine(o)}
    ${s?`<button class="clear-link" data-do="back" data-state="${o.state}" data-id="${o.number}">${icon('history')}Вернуть в «${labels[s-1]}»</button>`:''}
    </div>`)
}
function drawOrders(selectMatch=false){
  const list=ordersList.filter(o=>matches([o.number,o.name,...o.lines.map(l=>l.name)].join(' ')))
  const archive=view==='archive'
  $('#stages').hidden=archive
  const area=$('#board')
  area.className=archive?'archive':''
  if(!loaded){
    $('#stages').hidden=true
    area.innerHTML=blank('Загружаем заказы…')
    return
  }
  if(archive){
    const done=list.filter(o=>o.state==='issued').sort((a,b)=>b.changed-a.changed)
    area.innerHTML=done.length?`<div class="archive-list">${done.map(o=>`<button class="archive-item" data-do="details" data-id="${o.number}"><span><strong>№ ${o.number}</strong> · ${esc(o.name)}<small>Выдан · ${displayTime(o.changed,true)}</small></span><strong>${orderSum(o)}</strong>${icon('right')}</button>`).join('')}</div>`:blank(find.value?'Заказ не найден':'Выданных заказов пока нет','history')
    return
  }
  const lanes=stages.slice(0,3).map((id,i)=>({id,label:labels[i],items:list.filter(o=>o.state===id)}))
  if(selectMatch&&find.value&&!lanes.find(l=>l.id===stage).items.length)stage=lanes.find(l=>l.items.length)?.id||stage
  const label=l=>`${l.label} <b>${l.items.length}</b>`
  $('#stages').innerHTML=lanes.map(l=>`<button class="stage" data-stage="${l.id}" data-do="stage" aria-pressed="${stage===l.id}">${label(l)}</button>`).join('')
  area.innerHTML=lanes.map((l,i)=>`<section class="lane ${l.id===stage?'selected':''}" data-stage="${l.id}">
    <h2 class="stage">${label(l)}</h2><div class="tickets">${l.items.map(ticket).join('')||blank(find.value?'Заказ не найден':['Новых заказов нет','На кухне пока нет заказов','Нет заказов к выдаче'][i],glyphs[i])}</div></section>`).join('')
}
async function move(number,from,to,offer=true){
  const o=await api('state',{number,from,to})
  if(modal.open)hide()
  const i=ordersList.findIndex(item=>item.number===number)
  if(i>=0)ordersList[i]=o
  drawOrders()
  notify(`№ ${number} · ${orderStates[o.state]}`,offer?{number,from:to,to:from}:null)
}
async function sample(){
  assignMenu(await api('menu?after='+revision))
  const visible=dishes.filter(d=>!d.hidden)
  if(!visible.length)return notify('Сначала сделайте блюдо доступным в меню.')
  const items={[visible[Math.floor(Math.random()*visible.length)].id]:1}
  if(visible.length>1)items[visible[0].id]=2
  const o=await api('orders',{token:crypto.randomUUID(),items,name:'Тестовый заказ',pay:'card',comment:'',revision})
  ordersList.unshift(o)
  loaded=true
  stage='new'
  clearSearch()
  notify('Добавлен заказ № '+o.number)
}
function assignMenu(data){
  if(!data.dishes)return
  ;({categories,dishes,revision}=data)
  byId=Object.fromEntries(dishes.map(d=>[d.id,d]))
}
const categoryStrip=$('#categories')
function updateCategoryEdges(){
  const {scrollLeft,scrollWidth,clientWidth}=categoryStrip
  const remaining=scrollWidth-clientWidth-scrollLeft
  categoryStrip.style.setProperty('--fade-left',Math.min(20,Math.max(0,scrollLeft))+'px')
  categoryStrip.style.setProperty('--fade-right',Math.min(42,Math.max(0,remaining))+'px')
}
categoryStrip.addEventListener('scroll',updateCategoryEdges,{passive:true})
new ResizeObserver(updateCategoryEdges).observe(categoryStrip)
function drawMenu(scroll=false){
  const el=categoryStrip
  el.innerHTML=categories.map(([id,name,pic])=>`<div class="category-row ${id===group?'active':''}"><button data-do="group" data-id="${id}" aria-pressed="${id===group}">${icon(pic)}${esc(name)}<small>${id==='all'?dishes.length:dishes.filter(d=>d.cat===id).length}</small></button>${id==='all'?'':`<button class="edit" aria-label="Изменить категорию ${esc(name)}" data-do="category" data-id="${id}">${icon('edit')}</button>`}</div>`).join('')
  if(scroll){
    const active=el.querySelector('.active')
    el.scrollLeft+=active.getBoundingClientRect().left-el.getBoundingClientRect().left-(el.clientWidth-active.offsetWidth)/2
  }
  updateCategoryEdges()
  const items=dishes.filter(d=>(group==='all'||group===d.cat)&&matches(d.name+' '+d.desc))
  const names=Object.fromEntries(categories)
  $('#list').innerHTML=items.map(d=>`<article class="dish-row ${d.hidden?'off':''}">
    <button class="dish-main" data-do="dish" data-id="${d.id}" aria-label="Изменить блюдо ${esc(d.name)}">
      <img src="${esc(d.image)}" alt="" loading="lazy"><span><strong>${esc(d.name)}</strong>
      <small><span class="cost">${rub(d.price)}</span>${d.hidden?'Скрыто · ':''}${esc([names[d.cat],d.weight].filter(Boolean).join(' · '))}</small></span>${icon('edit')}</button>
    <button class="switch" role="switch" aria-label="В меню · ${esc(d.name)}" aria-checked="${!d.hidden}" data-do="toggle" data-id="${d.id}"></button>
    </article>`).join('')||blank(find.value?'Ничего не найдено':'В этой категории пока нет блюд','book')
}
const submit=text=>`<div class="actions stuck"><button class="primary" type="submit">${text}</button></div>`
function editCategory(id){
  const [,name,chosen]=categories.find(c=>c[0]===id)||['','','cloche']
  const choices={cloche:'Блюдо',flame:'Мангал',bread:'Выпечка',soup:'Суп',leaf:'Лист',cake:'Десерт',glass:'Напиток',grid:'Другое'}
  editingRevision=revision
  show(id?'Изменить категорию':'Новая категория',`<form id="category" class="sheet-body" data-id="${id||''}">
    <label class="field">Название категории<input required name="name" maxlength="40" value="${esc(name)}" placeholder="Например, Завтраки"></label>
    <fieldset class="pick-icon"><legend>Значок</legend>${Object.entries(choices).map(([key,title])=>`<label title="${title}"><input type="radio" name="icon" value="${key}" aria-label="${title}" ${key===chosen?'checked':''}>${icon(key)}</label>`).join('')}</fieldset>
    ${submit(id?'Сохранить':'Добавить категорию')}</form>`)
}
function editDish(id){
  const d=byId[id]||{image:placeholder,cat:group==='all'?categories[1][0]:group}
  editingRevision=revision
  show(id?'Изменить блюдо':'Новое блюдо',`<form id="dish" class="sheet-body" data-id="${id||''}">
    <div class="photo-field"><img id="preview" alt="Фото блюда" src="${esc(d.image)}"><div class="photo-actions">
    <input id="photo" type="file" accept="image/*" hidden aria-label="Фото блюда">
    <button type="button" data-do="photo">${icon('photo')}<span>${d.image===placeholder?'Добавить фото':'Заменить фото'}</span></button>
    <button type="button" data-do="unphoto" ${d.image===placeholder?'hidden':''}>Убрать фото</button>
    <small ${d.image!==placeholder?'hidden':''}>С камеры или из галереи</small></div></div>
    <label class="field">Название блюда<input name="name" required maxlength="90" value="${esc(d.name||'')}" placeholder="Например, Шакшука"></label>
    <label class="field">Категория<span class="selectbox"><select name="cat">${categories.slice(1).map(([key,name])=>`<option value="${key}" ${key===d.cat?'selected':''}>${esc(name)}</option>`).join('')}</select>${icon('down')}</span></label>
    <div class="paired">
      <label class="field">Цена, ₽<input type="number" inputmode="numeric" name="price" required min="1" max="99999" step="1" placeholder="500" value="${d.price||''}"></label>
      <label class="field">Вес или объём<input name="weight" maxlength="40" placeholder="250 г" value="${esc(d.weight||'')}"></label>
    </div>
    <label class="field">Описание<textarea name="desc" maxlength="800" placeholder="Состав и подача">${esc(d.desc||'')}</textarea></label>
    <div class="toggles"><label><input type="checkbox" name="veg" ${d.veg?'checked':''}>Без мяса</label><label><input type="checkbox" name="spicy" ${d.spicy?'checked':''}>Острое</label></div>
    <div class="toggles"><label><input type="checkbox" name="available" ${d.hidden?'':'checked'}>Показывать на витрине</label></div>
    ${submit(id?'Сохранить':'Добавить блюдо')}</form>`)
}
function preview(file){
  if(previewUrl)URL.revokeObjectURL(previewUrl)
  upload=file
  previewUrl=file?URL.createObjectURL(file):null
  $('#preview').src=previewUrl||placeholder
  $('[data-do=photo] span').textContent=file?'Заменить фото':'Добавить фото'
  $('[data-do=unphoto]').hidden=!file
  $('.photo-actions small').hidden=!!file
  $('#photo').value=''
}
async function uploadPhoto(){
  const img=new Image()
  img.src=previewUrl
  try{await img.decode()}catch{throw Object.assign(new Error('Не удалось открыть фото. Выберите JPEG, PNG или WebP.'),{status:400})}
  const scale=Math.min(1,1280/Math.max(img.naturalWidth,img.naturalHeight))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale))
  canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fffcf7'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  const jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88))
  if(!jpeg)throw Error()
  return (await api('photos',jpeg)).path
}
sheet.addEventListener('change',e=>{
  if(e.target.id!=='photo')return
  const file=e.target.files[0]
  if(!file)return
  if(file.size>25000000||!file.type.startsWith('image/')||file.type==='image/svg+xml')return problem('Выберите фото размером до 25 МБ.')
  $('.alert').hidden=true
  preview(file)
})
sheet.addEventListener('submit',e=>{
  e.preventDefault()
  const form=e.target
  const fields=new FormData(form)
  const id=form.dataset.id||undefined,name=fields.get('name').trim()
  if(!name)return problem('Введите название.')
  const button=form.querySelector('button[type=submit]')
  run(button,async()=>{
    const original=button.textContent
    button.textContent='Сохранение…'
    try{
      const data={name,id,revision:editingRevision}
      if(form.id==='category')data.icon=fields.get('icon')
      else Object.assign(data,{cat:fields.get('cat'),price:Number(fields.get('price')),weight:fields.get('weight').trim(),desc:fields.get('desc').trim(),veg:+fields.has('veg'),spicy:+fields.has('spicy'),hidden:!fields.has('available'),image:upload?await uploadPhoto():$('#preview').getAttribute('src')})
      const saved=await api(form.id,data)
      assignMenu(saved)
      if(form.id==='category')group=saved.target
      else if(group!=='all')group=data.cat
      hide()
      clearSearch()
      drawMenu(true)
      notify(id?'Изменения сохранены':form.id==='category'?'Категория добавлена':'Блюдо добавлено')
    }finally{button.textContent=original}
  })
})
function clearSearch(){
  find.value=''
  $('.title-row').classList.remove('searching')
  $('[data-do=clear]').hidden=true
  if(view==='menu')drawMenu()
  else drawOrders()
}
find.addEventListener('input',()=>{
  $('[data-do=clear]').hidden=!find.value&&!$('.title-row').classList.contains('searching')
  if(view==='menu')drawMenu()
  else drawOrders(true)
})
document.addEventListener('click',e=>{
  if(e.target===modal&&!busy)return hide()
  const b=e.target.closest('button[data-do]')
  if(!b||busy)return
  const {do:act,id,state}=b.dataset
  switch(act){
    case 'theme':
      const root=document.documentElement
      root.dataset.theme=root.dataset.theme==='dark'?'light':'dark'
      try{localStorage.setItem('dolmama-theme',root.dataset.theme)}catch{}
      theme();break
    case 'close':hide();break
    case 'reload':location.reload();break
    case 'clear':clearSearch();break
    case 'search':
      $('.title-row').classList.add('searching')
      $('[data-do=clear]').hidden=false
      find.focus();break
    case 'stage':stage=b.dataset.stage;drawOrders();break
    case 'details':details(ordersList.find(o=>o.number===Number(id)));break
    case 'advance':
    case 'back':run(b,()=>move(Number(id),state,stages[stages.indexOf(state)+(act==='back'?-1:1)]));break
    case 'undo':{
      const {number,from,to}=undo
      toast.hidden=true
      run(b,()=>move(number,from,to,false));break
    }
    case 'sample':run(b,sample);break
    case 'group':group=id;clearSearch();drawMenu(true);break
    case 'category':editCategory(id);break
    case 'dish':
    case 'add':editDish(id);break
    case 'photo':$('#photo').click();break
    case 'unphoto':preview(null);break
    case 'toggle':
      run(b,async()=>{
        const hidden=!byId[id].hidden
        assignMenu(await api('availability',{revision,id,hidden}))
        drawMenu()
        notify(hidden?'Блюдо скрыто с витрины':'Блюдо снова в меню')
      })
  }
})
modal.addEventListener('cancel',e=>{e.preventDefault();if(!busy)hide()})
async function refresh(){
  if(polling||busy||document.hidden||modal.open)return
  polling=true
  const current=version,requestedView=view
  try{
    if(view==='menu'){
      const data=await api('menu?after='+revision)
      if(current===version&&!busy&&!modal.open&&data.dishes){assignMenu(data);drawMenu()}
    }else{
      const data=await api('orders')
      if(current===version&&!busy&&!modal.open&&(!loaded||JSON.stringify(data)!==JSON.stringify(ordersList))){
        ordersList=data;loaded=true;drawOrders()
      }
    }
    if(current===version)warn('')
  }catch{
    warn('Не удалось обновить данные.')
    if(!loaded&&view!=='menu')$('#board').innerHTML=blank('Проверьте соединение')
  }finally{polling=false;if(view!==requestedView)refresh()}
}
function navigate(){
  const hash=location.hash.slice(1)
  view=Object.hasOwn(pages,hash)?hash:'orders'
  version++
  if(modal.open)hide()
  $('h1').textContent=pages[view]
  document.title=pages[view]+' · Долмама 38'
  $$('nav a').forEach(el=>{if(el.dataset.view===view)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')})
  $('#queue').hidden=view==='menu'
  $('#editor').hidden=view!=='menu'
  $('[data-do=sample]').hidden=view!=='orders'
  $('[data-do=add]').hidden=view!=='menu'
  find.placeholder=view==='menu'?'Найти блюдо':'Номер или имя'
  clearSearch()
  window.scrollTo(0,0)
  refresh()
}
window.addEventListener('hashchange',navigate)
window.addEventListener('focus',refresh)
document.addEventListener('visibilitychange',refresh)
setInterval(refresh,5000)
theme()
navigate()
