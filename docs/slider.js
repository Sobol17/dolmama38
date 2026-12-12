"use strict";
(() => {
  const hero = document.querySelector('.hero')
  const dots = [...hero.querySelectorAll('.banner-dots button')]
  const slides = [...hero.querySelectorAll('.banner')]
  for(let i=slides.length-1;i>=0;i--){
    if(byId[slides[i].querySelector('button').dataset.id]?.hidden){
      slides.splice(i,1)[0].remove()
      dots.splice(i,1)[0].remove()
    }
  }
  if(!slides.length){hero.hidden=true;return}
  slides.forEach((s,i)=>s.setAttribute('aria-label',(i+1)+' из '+slides.length))
  slides[0].classList.add('current')
  slides[0].inert=false
  slides[0].removeAttribute('aria-hidden')
  dots[0].setAttribute('aria-current','true')
  if(slides.length===1){
    hero.querySelector('.banner-dots').hidden=true
    hero.querySelector('.banner-arrows').hidden=true
    return
  }
  const [previous, next] = hero.querySelectorAll('.banner-arrows button')
  const modal = document.querySelector('#modal')
  const status = hero.querySelector('[role=status]')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let index = 0, visible = true, hovering = false
  let timer, gesture, dragged = false

  function schedule(){
    clearTimeout(timer)
    if(reduce.matches || hovering || gesture || !visible || document.hidden || modal.open) return
    if(hero.contains(document.activeElement) &&
      (document.activeElement.closest('.banner') || document.activeElement.matches(':focus-visible'))) return
    timer = setTimeout(()=>show(index+1,false), 5000)
  }
  function show(to, announce=true){
    const target = (to + slides.length) % slides.length
    if(target !== index){
      const followFocus = slides[index].contains(document.activeElement)
      const direction = (target-index+slides.length)%slides.length===1 ? 1 : -1
      slides[index].style.setProperty('--offset',(-direction*22)+'px')
      slides[target].style.setProperty('--offset',(direction*22)+'px')
      index = target
      slides.forEach((slide,i)=>{
        const current = i === index
        slide.classList.toggle('current',current)
        slide.inert = !current
        slide.setAttribute('aria-hidden',String(!current))
        if(current) dots[i].setAttribute('aria-current','true')
        else dots[i].removeAttribute('aria-current')
      })
      if(followFocus) slides[index].querySelector('button').focus({preventScroll:true})
      if(announce) status.textContent = dots[index].getAttribute('aria-label')+', '+slides[index].getAttribute('aria-label')
    }
    schedule()
  }
  dots.forEach((button,i)=>button.addEventListener('click',()=>show(i)))
  previous.addEventListener('click',()=>show(index-1))
  next.addEventListener('click',()=>show(index+1))
  hero.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault()
    show(index+(e.key==='ArrowRight'?1:-1))
    if(e.target.closest('.banner-dots')) dots[index].focus({preventScroll:true})
  })

  hero.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0)return
    dragged = false
    gesture = {x:e.clientX,y:e.clientY,id:e.pointerId}
    const target = e.target.closest('button') || hero
    target.setPointerCapture(e.pointerId)
    schedule()
  })
  hero.addEventListener('pointerup',e=>{
    if(gesture?.id!==e.pointerId)return
    const dx = e.clientX-gesture.x, dy = e.clientY-gesture.y
    gesture = null
    dragged = Math.abs(dx)>32 && Math.abs(dx)>1.3*Math.abs(dy)
    if(dragged) show(index+(dx<0?1:-1))
    else schedule()
  })
  hero.addEventListener('pointercancel',()=>{gesture=null;schedule()})
  hero.addEventListener('click',e=>{
    if(dragged && e.detail){e.preventDefault();e.stopImmediatePropagation()}
    dragged=false
  },true)
  hero.addEventListener('pointerenter',e=>{
    if(e.pointerType==='mouse'){hovering=true;schedule()}
  })
  hero.addEventListener('pointerleave',()=>{hovering=false;schedule()})
  hero.addEventListener('focusin',schedule)
  hero.addEventListener('focusout',()=>queueMicrotask(schedule))
  document.addEventListener('visibilitychange',schedule)
  new MutationObserver(schedule).observe(modal,{attributes:true,attributeFilter:['open']})
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{
      visible=entry.intersectionRatio>=.4
      schedule()
    },{threshold:[0,.4]}).observe(hero)
  }
  reduce.addEventListener?.('change',schedule)
  schedule()
})()
