let {categories,dishes,revision} = JSON.parse(document.getElementById('cafe-menu').textContent)
let byId = Object.fromEntries(dishes.map(d=>[d.id,d]))
const pickupAddress = "Дальневосточная, 126"
const orderStates = {new:'Новый',cooking:'Готовится',ready:'Готов к выдаче',issued:'Выдан'}
async function api(path,body){
  if(window.localCafe)return window.localCafe(path,body)
  const options = {cache:'no-store'}
  if(body!==undefined){
    const photo=body instanceof Blob
    options.method='POST'
    options.headers={'Content-Type':photo?body.type:'application/json','X-Cafe':'demo'}
    options.body=photo?body:JSON.stringify(body)
  }
  const res=await fetch('/api/'+path,options)
  const data=await res.json()
  if(!res.ok)throw Object.assign(new Error(data.error||'Не удалось сохранить изменения.'),{status:res.status})
  return data
}
