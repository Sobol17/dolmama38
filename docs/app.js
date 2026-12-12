
"use strict"
const key = "dolmama-demo-v1"
let saved = {}
try{saved = JSON.parse(localStorage.getItem(key)) || {}}catch{}
const cleanBag = (o,history=false)=>Object.fromEntries(Object.entries(o||{}).filter(([id,n])=>Object.hasOwn(byId,id)&&(history||!byId[id].hidden)&&Number.isInteger(n)&&n>0&&n<=99))
let cart = cleanBag(saved.cart)
let favs = new Set(dishes.filter(d=>saved.favs?.includes?.(d.id)).map(d=>d.id))
let orders = (Array.isArray(saved.orders)?saved.orders:[]).filter(o=>o&&Object.keys(cleanBag(o.items,true)).length && Number.isFinite(o.time)).slice(0,10)
let category = "all", sort = "default", veg = false, mild = false, favoritesOnly = false
let page = "", product = null, quantity = 1, tg = null
const modal = $("#modal"), sheet = $("#sheet"), query = $("#query"), cats = $("#cats")
let draft = {name:"Гость",phone:"+7 000 000-00-00",comment:"",pay:"card"}
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const motion = reduced?"instant":"smooth"
function persist(){
  try{localStorage.setItem(key,JSON.stringify({cart,favs:[...favs],orders}))}catch{}
}
// Don't retain a keyboard focus ring after tapping a control in a WebView.
document.addEventListener('pointerdown',()=>{document.documentElement.dataset.pointer=''},true)
document.addEventListener('keydown',()=>{delete document.documentElement.dataset.pointer},true)
function syncTheme(){
  const dark=document.documentElement.dataset.theme==='dark'
  const toggle=$('.theme-toggle')
  toggle.title=dark?'Включить светлую тему':'Включить тёмную тему'
  toggle.setAttribute('aria-label',toggle.title)
  const color=getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()
  $('meta[name="theme-color"]').content=color
  const favicon=$('link[rel="icon"]')
  favicon.href=favicon.href.split('#')[0]+(dark?'#gold':'')
  try {
    if(tg?.isVersionAtLeast('6.9')) tg.setHeaderColor(color)
    if(tg?.isVersionAtLeast('6.1')) tg.setBackgroundColor?.(color)
    if(tg?.isVersionAtLeast('7.10')) tg.setBottomBarColor?.(color)
  } catch {}
}
function toggleTheme(){
  const root=document.documentElement
  root.dataset.theme=root.dataset.theme==='dark'?'light':'dark'
  try{localStorage.setItem(themeKey,root.dataset.theme)}catch{}
  syncTheme()
}
function telegram(){
  const api=window.Telegram?.WebApp
  if(!api||tg||api.platform==='unknown')return
  tg=api
  try{
    api.ready()
    api.expand()
    if(api.isVersionAtLeast('6.1')) api.BackButton.onClick(back)
    syncTheme()
    syncBack()
  }catch{}
}
function syncBack(){
  if(!tg?.isVersionAtLeast?.("6.1"))return
  if(page||favoritesOnly)tg.BackButton.show()
  else tg.BackButton.hide()
}
function haptic(){try{if(tg?.isVersionAtLeast('6.1'))tg.HapticFeedback.impactOccurred('light')}catch{}}
window.addEventListener("telegram-ready",telegram)
function totals(items=cart){
  const count=Object.values(items).reduce((a,b)=>a+b,0)
  const total=Object.entries(items).reduce((n,[id,qty])=>n+byId[id].price*qty,0)
  return {count,total}
}
function nav(){
  const {count,total}=totals()
  $("#badge").hidden=!count
  $("#badge").textContent=count>99?'99+':count
  $('#cartText').textContent=count?rub(total):'Корзина'
  $('.cart-button').classList.toggle("full",!!count)
  $('.fav-nav').classList.toggle('has-fav',!!favs.size)
  $('.cart-button').setAttribute('aria-label',count?'Корзина, '+rub(total):'Корзина')
  const active = ['checkout','cart'].includes(page)?'cart':['history','done'].includes(page)?'history':
    document.activeElement===query?'search':favoritesOnly?'favs':query.value?'search':'menu'
  $$('.tabs button').forEach(n=>{
    n.classList.toggle('active',n.dataset.act===active)
    if(n.dataset.act===active)n.setAttribute('aria-current','page')
    else n.removeAttribute('aria-current')
  })
  syncBack()
}
function step(id,n,min=0,max=99){
  const label=byId[id]?.name||product?.name||'порция'
  return `<div class="step"><button type="button" data-act="minus" data-id="${id}" aria-label="Уменьшить — ${esc(label)}" ${n<=min?'disabled':''}>${icon('minus')}</button><b aria-live="polite">${n}</b><button type="button" data-act="plus" data-id="${id}" aria-label="Увеличить — ${esc(label)}" ${n>=max?'disabled':''}>${icon('plus')}</button></div>`
}
function addControl(d){
  return cart[d.id]?step(d.id,cart[d.id]):`<button class="more" data-act="plus" data-id="${d.id}" aria-label="Добавить в корзину — ${esc(d.name)}">${icon('plus')}</button>`
}
function favButton(d){
  return `<button class="circle fave ${favs.has(d.id)?'on':''}" data-act="favorite" data-id="${d.id}" aria-pressed="${favs.has(d.id)}" aria-label="В избранное — ${esc(d.name)}">${icon('heart')}</button>`
}
function card(d,i){
  return `<article class="card">
   <button class="card-main" data-act="dish" data-id="${d.id}">
     <span class="picture"><img alt="" ${i>=4?'loading="lazy"':''} src="${esc(d.image)}" width="504" height="504"></span>
     <span class="card-name">${esc(d.name)}</span><span class="weight">${esc(d.weight)}</span>
   </button>
   ${favButton(d)}
   <div class="card-end"><span class="price">${rub(d.price)}</span><div id="add-${d.id}">${addControl(d)}</div></div>
  </article>`
}
function empty(mark,title,desc,action='menu',label='В меню'){
  return `<div class="empty">${icon(mark)}<h3>${title}</h3><p>${desc}</p><button class="secondary" data-act="${action}">${esc(label)}</button></div>`
}
const sorts={default:"Как в меню",asc:"Сначала дешевле",desc:"Сначала дороже"}
function results(){
  const words = normalize(query.value).split(/\s+/)
  const list=dishes.filter(d=>!d.hidden&&(!favoritesOnly||favs.has(d.id))&&(category==='all'||category===d.cat)&&(!veg||d.veg)&&(!mild||!d.spicy)&&words.every(w=>normalize(d.name+" "+d.desc).includes(w)))
  if(sort!=="default")list.sort((a,b)=>sort==='asc'?a.price-b.price:b.price-a.price)
  return list
}
function draw(){
  const list=results()
  $('.erase').hidden=!query.value
  $('#menuTitle').textContent=favoritesOnly?'Избранное':'Меню'
  $('.menu-top').classList.toggle('favorites',favoritesOnly)
  $$('#cats button').forEach(b=>b.setAttribute("aria-pressed",b.dataset.id===category))
  const chips=[veg&&["veg","Без мяса"],mild&&["mild","Без острого"],sort!=='default'&&['sort',sorts[sort]]].filter(Boolean)
  $('.filters').classList.toggle("on",!!chips.length)
  $('#chips').innerHTML=chips.map(([id,text])=>`<button data-act="chip" data-id="${id}">${text}${icon('x')}</button>`).join('')
  $('#grid').innerHTML=list.length?list.map(card).join(''):favoritesOnly&&!favs.size?empty('heart','Здесь будут любимые блюда','Нажмите на сердечко у блюда, чтобы сохранить его.') :empty("search","Блюд не нашлось","Попробуйте другой запрос или снимите фильтры.","reset","Сбросить фильтры")
  nav()
}
function edge(){
  $('.prev').hidden=cats.scrollLeft<=3
  $('.next').hidden=cats.scrollLeft+cats.clientWidth>=cats.scrollWidth-3
}
function reset(favsMode=false,scroll=true){
  favoritesOnly=favsMode
  category="all";veg=mild=false;sort="default";query.value=""
  cats.scrollLeft=0
  draw()
  edge()
  if(scroll)$('#menu').scrollIntoView({behavior:motion})
}
function change(id,by){
  if(!byId[id]||byId[id].hidden)return
  const n=Math.max(0,Math.min(99,(cart[id]||0)+by))
  if(n) cart[id]=n
  else delete cart[id]
  const el=$('#add-'+id)
  if(el)el.innerHTML=addControl(byId[id])
  persist();nav();haptic()
  $('#live').textContent=`${byId[id].name}, в корзине ${n}`
  if(page==="cart")showCart(true)
}
function drawCategories(){
  cats.innerHTML=categories.map(([id,name,pic])=>`<button data-act="cat" data-id="${id}">${icon(pic)}${esc(name)}</button>`).join('')
}
drawCategories()
cats.addEventListener('scroll',edge,{passive:true})
window.addEventListener("resize",edge)
query.addEventListener('input',draw)
query.addEventListener('focus',nav)
query.addEventListener('blur',nav)
query.addEventListener('keydown',e=>{if(e.key==='Enter'){query.blur();$('#menu').scrollIntoView({behavior:motion})}})


const closeBtn=`<button type="button" class="circle" data-act="close" aria-label="Закрыть">${icon("x")}</button>`
function openSheet(type,title,content,keepScroll=false){
  const pos=keepScroll?modal.scrollTop:0
  page=type
  sheet.innerHTML=(title?`<div class="sheet-head"><h2 id="sheetTitle">${title}</h2>${closeBtn}</div>`:"")+content
  if(!modal.open)modal.showModal()
  modal.scrollTop=pos
  nav()
}
function closeSheet(){
  page=""
  modal.close()
  sheet.innerHTML=""
  nav()
}
function back(){
  if(sending)return
  if(page==='checkout'){rememberForm();showCart()}
  else if(page)closeSheet()
  else if(favoritesOnly)reset()
}
modal.addEventListener("cancel",e=>{e.preventDefault();if(!sending)back()})
modal.addEventListener('click',e=>{if(e.target===modal&&!sending)closeSheet()})
function dish(id){
  if(!byId[id]||byId[id].hidden)return
  product=byId[id]
  quantity=1
  const d=product
  openSheet('dish','',`<div class="cover"><img alt="${esc(d.name)}" src="${esc(d.image)}">${favButton(d)}${closeBtn}</div>
    <div class="sheet-body">
      <div><h2 id="sheetTitle">${esc(d.name)}</h2><p class="weight">${esc(d.weight)}${d.veg?' · Без мяса':''}${d.spicy?' · Острое':''}</p></div>
      <p>${esc(d.desc)}</p>
      <div class="actions" id="dishBuy"></div>
    </div>`)
  buyControls()
}
function buyControls(){
  const max=99-(cart[product.id]||0)
  $('#dishBuy').innerHTML=max===0?`<button class="primary" data-act="cart">В корзине 99 шт.</button>`:`${step('portion',quantity,1,max)}<button class="primary" data-act="buy">Добавить за ${rub(quantity*product.price)}</button>`
}
function showFilters(){
  openSheet('filters','Фильтры',`<form id="filtersForm">
    <fieldset class="choice-box"><legend>Показать блюда</legend>
     <label><input type="checkbox" name="veg" ${veg?'checked':''}>Без мяса</label>
     <label><input type="checkbox" name="mild" ${mild?'checked':''}>Без острого</label>
    </fieldset>
    <fieldset class="choice-box"><legend>Сортировка</legend>
      ${Object.entries(sorts).map(([v,s])=>`<label><input type="radio" name="sort" value="${v}" ${sort===v?'checked':''}>${s}</label>`).join('')}
    </fieldset>
    <div class="actions"><button type="button" data-act="clearFilters" class="secondary">Сбросить</button><button class="primary" type="submit">Применить</button></div>
  </form>`)
}
const mapLink = `<a class="link-action" target="_blank" rel="noopener noreferrer" href="${$('.cafe-loc').href}">${icon('pin')}Открыть на карте</a>`
const pickupInfo=`<div class="info"><strong>Самовывоз из кафе</strong><p>Иркутск, ${pickupAddress}, 1 этаж</p>${mapLink}</div>`
function summary(){
  return `<div class="total"><span>Итого</span><span>${rub(totals().total)}</span></div>`
}
function showCart(keep=false){
  const {count,total}=totals()
  if(!count){
    openSheet("cart","Корзина",empty("bag","В корзине пока пусто","Добавьте блюда из меню или выберите что-нибудь из избранного.")+(orders.length?'<button class="link-action" data-act="history">Повторить прошлый заказ</button>':''))
    return
  }
  openSheet("cart","Корзина",`<div class="sheet-body">
    <div>${Object.entries(cart).map(([id,n])=>{
      const d=byId[id]
      return `<div class="cart-line">
        <img src="${esc(d.image)}" alt=""><div class="detail">
          <div class="row"><h3>${esc(d.name)}</h3><button class="delete" data-act="remove" data-id="${id}" aria-label="Убрать из корзины — ${esc(d.name)}">${icon("x")}</button></div>
          <div class="line">${step(id,n)}<strong>${rub(d.price*n)}</strong></div>
        </div></div>`
    }).join('')}</div>
    <button class="link-action" data-act="continue">${icon('plus')}Добавить блюда</button>
    ${pickupInfo}
    ${summary()}
    <p class="muted">Демо. Цены и условия приведены для примера.</p>
    <div class="actions stuck"><button class="primary" data-act="checkout">К оформлению · ${rub(total)}</button></div>
  </div>`,keep)
}
function rememberForm(){
  const form=$('#orderForm')
  if(form)Object.assign(draft,Object.fromEntries(new FormData(form)))
}
function checkout(){
  openSheet("checkout","Оформление",`<form class="sheet-body" id="orderForm" autocomplete="off">
    <p class="notice">${window.localCafe?'Демо. Заказ будет виден только в этом браузере. В кафе он не отправится.':online?'Демо. Используйте тестовые данные. Имя и комментарий видны в панели заказов. Кафе ничего не получит.':'Автономное демо. Заказ останется на устройстве.'}</p>
    ${pickupInfo}
    <label class="field">Имя<input name="name" required maxlength="50" value="${esc(draft.name)}"></label>
    <label class="field">Телефон<input name="phone" type="tel" inputmode="tel" required maxlength="22" value="${esc(draft.phone)}"></label>
    <label class="field">Оплата при получении<span class="selectbox"><select name="pay"><option value="card">Картой</option><option value="cash" ${draft.pay==='cash'?'selected':''}>Наличными</option></select>${icon('down')}</span></label>
    <label class="field">Комментарий к заказу<textarea name="comment" maxlength="400" placeholder="Например, соус отдельно">${esc(draft.comment)}</textarea></label>
    ${summary()}
    <button type="button" class="secondary" data-act="cart">Изменить корзину</button>
    <p class="notice" role="alert" id="orderError" hidden></p><div class="actions stuck"><button type="submit" class="primary">Оформить пробный заказ</button></div>
  </form>`)
}

const online=document.documentElement.dataset.offline!=='true'
let sending=false,attempt=null,updating=false
function receiptLines(o){
  return o.lines||Object.entries(cleanBag(o.items,true)).map(([id,qty])=>({...byId[id],qty}))
}
function historicTotal(o){return receiptLines(o).reduce((sum,d)=>sum+d.qty*d.price,0)}
function receipt(o){
  return `<div class="receipt">${receiptLines(o).map(d=>`<div class="line"><span>${esc(d.name)} × ${d.qty}</span><span>${rub(d.price*d.qty)}</span></div>`).join('')}</div>`
}
function progress(o){
  return o.number?`<div class="order-progress" aria-live="polite" data-order="${Number(o.number)}"><strong>№ ${Number(o.number)}</strong> <span>${esc(orderStates[o.state]||'Новый')}</span></div>`:''
}
async function complete(){
  if(!totals().count||sending)return
  rememberForm()
  const items={...cart}, {name,comment,pay}=draft
  const lines=Object.entries(items).map(([id,qty])=>({id,qty,name:byId[id].name,price:byId[id].price}))
  const order={items,time:Date.now(),lines}
  if(online){
    const signature=JSON.stringify({name,comment,pay,items,revision})
    if(attempt?.signature!==signature)attempt={signature,token:crypto.randomUUID()}
    const button=$('#orderForm button[type=submit]')
    sending=true
    button.disabled=true
    button.textContent='Оформляем…'
    try{
      const data=await api('orders',{token:attempt.token,name,comment,pay,items,revision})
      Object.assign(order,{number:data.number,token:attempt.token,state:data.state,time:data.time,lines:data.lines})
      attempt=null
    }catch(e){
      const error=$('#orderError')
      error.hidden=false
      error.textContent=e.status?e.message:'Заказ не подтверждён. Проверьте соединение и повторите.'
      error.scrollIntoView({block:'center'})
      if(e.status===409){
        rememberForm()
        closeSheet()
        await refreshMenu()
        showCart()
        sheet.insertAdjacentHTML('afterbegin','<div class="notice">Меню изменилось. Проверьте состав корзины и сумму.</div>')
      }
      return
    }finally{
      button.disabled=false
      button.textContent='Оформить пробный заказ'
      sending=false
    }
  }
  orders=[order,...orders].slice(0,10)
  cart={}
  draft={name:"Гость",phone:"+7 000 000-00-00",comment:"",pay:"card"}
  persist();draw()
  openSheet('done','',`<div class="sheet-body">
    <div class="thanks"><img src="assets/fruit.svg" alt=""><h2 id="sheetTitle">Пробный заказ оформлен</h2><p>Заказ сохранён в разделе «Заказы» на этом устройстве. В кафе он не отправлен.</p></div>
    ${progress(order)}${receipt(order)}<div class="total"><span>Итого</span><span>${rub(historicTotal(order))}</span></div>
    <button class="primary" data-act="menu">Вернуться в меню</button>
    <button class="secondary" data-act="history">Мои заказы</button></div>`)
}
async function refreshStates(){
  if(!online||document.hidden||!['done','history'].includes(page))return
  const tokens=orders.map(o=>o.token).filter(Boolean)
  if(!tokens.length)return
  try{
    const rows=await api('status',{tokens})
    for(const {token,state} of rows){
      const order=orders.find(o=>o.token===token)
      if(!order)continue
      order.state=state
      const el=$('[data-order="'+Number(order.number)+'"] span')
      if(el)el.textContent=orderStates[state]
    }
  }catch{}
}
async function refreshMenu(){
  if(!online||document.hidden||modal.open||updating)return
  updating=true
  try{
    const data=await api('menu?after='+revision)
    if(!data.dishes||modal.open)return
    const next=Object.fromEntries(data.dishes.map(d=>[d.id,d]))
    if(['dolma','adjara','shashlik'].some(id=>!!byId[id]?.hidden!==!!next[id]?.hidden)){
      location.reload()
      return
    }
    byId=next
    ;({dishes,categories,revision}=data)
    cart=cleanBag(cart)
    drawCategories();draw();edge()
  }catch{}finally{updating=false}
}
function updateCafe(){
  if(modal.open)refreshStates()
  else refreshMenu()
}
if(online){
  window.addEventListener('focus',updateCafe)
  window.addEventListener('pageshow',updateCafe)
  document.addEventListener('visibilitychange',updateCafe)
  setInterval(updateCafe,6000)
}
function historySheet(){
  openSheet('history','Мои заказы',orders.length?`<div class="sheet-body"><p class="muted">До 10 последних пробных заказов на этом устройстве.</p>`+orders.map((order,i)=>`<article class="repeat">
    <div class="line"><strong>${new Date(order.time).toLocaleString('ru-RU',{timeZone:'Asia/Irkutsk',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})}</strong><strong>${rub(historicTotal(order))}</strong></div>
    ${progress(order)}${receipt(order)}
    ${Object.keys(cleanBag(order.items)).length!==Object.keys(order.items).length?'<p class="muted">Некоторые блюда сейчас недоступны.</p>':''}
    <button class="secondary" ${Object.keys(cleanBag(order.items)).length?'':'disabled'} data-act="repeat"  data-id="${i}">${totals().count?"Добавить к текущей корзине":"Повторить заказ"}</button>
    </article>`).join("")+'</div>':empty("history","Заказов пока нет","Здесь можно будет повторить заказ в одно касание."))
  refreshStates()
}


function validateInput(input){
  input.setCustomValidity("")
  const trimmed=input.value.trim()
  if(input.name==='name'&&!trimmed)input.setCustomValidity("Укажите имя.")
  if(input.name==='phone'&&(!/^[\d ()+-]+$/.test(trimmed)||!/^[78]\d{10}$/.test(trimmed.replace(/\D/g,''))))input.setCustomValidity("Укажите 11 цифр номера, начиная с +7 или 8.")
  return input.reportValidity()
}
sheet.addEventListener("input",e=>e.target.setCustomValidity?.(""))
sheet.addEventListener('submit',e=>{
  e.preventDefault()
  const form=e.target
  if(form.id==="filtersForm"){
    const values=new FormData(form)
    veg=values.has("veg");mild=values.has("mild");sort=values.get("sort")
    closeSheet();draw()
    return
  }
  for(const field of form.querySelectorAll('input[required]'))if(!validateInput(field))return
  if(form.id==="orderForm") complete()
})
document.addEventListener("click",e=>{
  const button=e.target.closest('button[data-act]')
  if(!button||button.disabled||sending)return
  const {act,id}=button.dataset
  switch(act){
    case "theme":toggleTheme();break
    case "menu": if(page)closeSheet();reset();break
    case "favs":reset(true);break
    case "reset":reset(favoritesOnly);break
    case "continue":closeSheet();break
    case "search":
      if(favoritesOnly || category!=='all' || mild || veg)reset(false,false)
      query.focus({preventScroll:true})
      $('#menu').scrollIntoView({behavior:motion})
      break
    case "history":historySheet();break
    case "close":closeSheet();break
    case "erase":query.value='';draw();query.focus();break
    case "filters":showFilters();break
    case "clearFilters":
      veg=mild=false;sort='default';draw();closeSheet();break
    case "chip":
      if(id==="veg")veg=false
      if(id==="mild")mild=false
      if(id==="sort")sort="default"
      draw();break
    case "slide":cats.scrollBy({left:Number(id)*cats.clientWidth*.68,behavior:motion});break
    case "cat":{
      category=id
      const position=$('.cat-wrap').getBoundingClientRect().top
      draw()
      cats.scrollTo({left:button.offsetLeft-cats.clientWidth/2+button.offsetWidth/2,behavior:motion})
      if(position<=parseInt(getComputedStyle($('.cat-wrap')).top||'0',10)+4) $('#menu').scrollIntoView({behavior:motion})
      break
    }
    case "dish":dish(id);break
    case "favorite":{
      if(favs.has(id))favs.delete(id)
      else favs.add(id)
      persist();haptic()
      if(favoritesOnly)draw()
      $$(`[data-act="favorite"][data-id="${id}"]`).forEach(el=>{
        el.setAttribute('aria-pressed',String(favs.has(id)))
        el.classList.toggle('on',favs.has(id))
      })
      nav()
      break
    }
    case "plus":
    case "minus":{
      const by=act==='plus'?1:-1
      if(id==="portion"){quantity=Math.max(1,Math.min(99-(cart[product.id]||0),quantity+by));buyControls()}
      else change(id,by)
      break
    }
    case "buy":change(product.id,quantity);closeSheet();break
    case "remove":change(id,-cart[id]);break
    case "cart":
      if(page==="checkout"){rememberForm()}
      showCart();break
    case "checkout":checkout();break
    case "repeat":{
      for(const [item,n] of Object.entries(cleanBag(orders[id].items)))cart[item]=Math.min(99,(cart[item]||0)+n)
      persist();draw();showCart()
      break
    }
  }
})
syncTheme()
draw()
edge()
telegram()

