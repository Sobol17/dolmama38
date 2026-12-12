import { env } from 'cloudflare:workers'
import seed from './docs/seed.json'

export type Dish = typeof seed.dishes[number] & {hidden?:boolean}
export type Catalog = {categories:string[][], dishes:Dish[]}
export const db=()=>env.DB!
export async function readMenu(){
  const row=await db().prepare('SELECT data, revision FROM menu WHERE id=1').first<{data:string,revision:number}>()
  const data:Catalog=row ? JSON.parse(row.data) : seed
  return {revision:row?.revision||0,...data}
}
export async function menuPage(html:string){
  const menu=await readMenu()
  const data=JSON.stringify(menu).replaceAll('<','\\u003c')
  return new Response(html.replace('<!--menu-data-->',()=>'<script type="application/json" id="cafe-menu">'+data+'</script>'),{
    headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}
  })
}
