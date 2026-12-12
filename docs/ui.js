"use strict"
const $ = selector => document.querySelector(selector)
const $$ = selector => [...document.querySelectorAll(selector)]
const icons = {
  ticket:'M4 3l2 1.5L9 3l3 1.5L15 3l3 1.5L20 3v18l-2-1.5-3 1.5-3-1.5L9 21l-3-1.5L4 21ZM8 9h8M8 13h8M8 17h4',
  book:'M12 6Q8 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15M6 9h2M6 13h2M16 9h2M16 13h2',
  shop:'M4 3h16l2 6q0 6-5 3l-1-2q-4 6-8 0l-1 2q-5 3-5-3ZM4 13v8h16v-8M10 21v-5h4v5',
  clock:'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  message:'M6 19l-3 3V6q0-3 3-3h12q3 0 3 3v10q0 3-3 3H6ZM7 9h10M7 13h6',
  check:'m4 12 5 5L20 6',
  edit:'M15 5l4 4m-16 12 1-5L17 3q2-2 4 0 2 2 0 4L8 20Z',
  photo:'M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  chef:'M6 16v-3A4.5 4.5 0 1 1 8 4a5 5 0 0 1 8 0 4.5 4.5 0 1 1 2 9v8H6v-5h12M10 12l1 4m3-4-1 4',
  phone:'M21.5 16v3a2 2 0 0 1-2.2 2C10.7 20 4 13.3 3 4.7A2 2 0 0 1 5 2.5h3a2 2 0 0 1 2 1.7l.6 2.6a2 2 0 0 1-.5 2L8.7 10a15 15 0 0 0 5.3 5.3l1.2-1.4a2 2 0 0 1 2-.5l2.6.6a2 2 0 0 1 1.7 2Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 1.5V4m0 16v2.5M1.5 12H4m16 0h2.5M4.6 4.6l1.8 1.8m11.2 11.2 1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8',
  moon:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  heart:'M20.8 5.9C18.6 3.2 14.5 3.5 12 6.5 9.5 3.5 5.4 3.2 3.2 5.9.4 9.4 2.3 13 5 15.7L12 22l7-6.3c2.7-2.7 4.6-6.3 1.8-9.8Z',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',
  search:'M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 0 1 15 0Zm-2.1 5.4L21 21',
  x:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  tune:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  bag:'M6 7h12q2 0 2 2l1 10q0 2-2 2H5q-2 0-2-2L4 9q0-2 2-2ZM8.5 10V6a3.5 3.5 0 0 1 7 0v4',
  grid:'M4 3h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1V4q0-1 1-1Zm11 0h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1V4q0-1 1-1ZM4 14h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1v-5q0-1 1-1Zm11 0h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1v-5q0-1 1-1Z',
  cloche:'M1.5 17h21M4 17v-2a8 8 0 1 1 16 0v2M12 7V4M10 4h4M7.5 13.8q.4-1.9 2.2-2.7M4 20h16',
  history:'M3 4v5h5M3 9a9.3 9.3 0 1 1 .5 7M12 7v5l3 2',
  flame:'M13 2q2 6-2 9Q9 9 8 7c-.7 3-4 4.1-4 8a8 8 0 0 0 16 0c0-6-4-10-7-13Zm-1 20q-6-1 0-8 6 7 0 8Z',
  bread:'M3.3 13C6.5 7.2 12.4 2.3 16.8 2.9c3.3.4 5.2 3.5 4 6.8-1.1 3.3-7.9 10.2-12.1 11.2C3.9 22.1.7 17.6 3.3 13ZM13 4l3 3M8.5 7.5l3 3M5 11.6l3 3',
  soup:'M2 11h20q-1 7-8 9h-4q-7-2-8-9Zm6 10h8M8 8C5 5 10 5 7 2m6 6c-3-3 2-3-1-6m6 6c-3-3 2-3-1-6',
  leaf:'M5 19C-2 3 14 6 21 3c1 10-3 21-16 16ZM3 22 15 10',
  cake:'M4 10 16 4q6 1 6 6v10H4Zm0 0h18m-18 4q2 2 4.5 0t4.5 0 4.5 0 4.5 0',
  glass:'M5 7h14l-2 14H7Zm2 5h11m-7 0L14 3l5-1'
}
function icon(key){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`}
$$('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon))
const rub = n=> n.toLocaleString("ru-RU") + " ₽"
const esc = s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const normalize = s=> s.toLowerCase().replace(/ё/g,"е").replace(/[-,]/g," ").trim()
