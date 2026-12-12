// The Worker injects the catalog. On a static host both views use one browser database.
async function start() {
  if (!document.getElementById('cafe-menu')) {
    const [{ openDemo }, response] = await Promise.all([import('./demo.js'), fetch('seed.json')])
    if (!response.ok) throw new Error('Не удалось загрузить меню')
    window.localCafe = await openDemo(await response.json())
    const menu = document.createElement('script')
    menu.type = 'application/json'
    menu.id = 'cafe-menu'
    menu.textContent = JSON.stringify(await window.localCafe('menu'))
    document.body.append(menu)
  }
  await new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'menu.js'
    script.onload = resolve
    script.onerror = reject
    document.body.append(script)
  })
  if (document.getElementById('board')) await import('./panel.js')
  else await Promise.all([import('./app.js'), import('./slider.js')])
}

start().catch(error => {
  console.error(error)
  const alert = document.createElement('p')
  alert.setAttribute('role','alert')
  alert.className = 'notice'
  alert.textContent = 'Не удалось загрузить меню. Проверьте соединение и доступ к хранилищу браузера, затем обновите страницу.'
  document.querySelector('main').prepend(alert)
})
