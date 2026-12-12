import catalog from './docs/index.html'
import admin from './docs/admin/index.html'
import { menuPage } from './cafe'
import { GET, POST } from './api'

export default {
  async fetch(request: Request) {
    const url = new URL(request.url)
    if (url.pathname === '/admin') {
      url.pathname = '/admin/'
      return Response.redirect(url.href, 308)
    }
    if (['/', '/index.html'].includes(url.pathname)) return menuPage(catalog)
    if (['/admin/', '/admin/index.html'].includes(url.pathname)) return menuPage(admin)
    if (url.pathname.startsWith('/api/')) {
      if (request.method === 'GET') return GET(request)
      if (request.method === 'POST') return POST(request)
      return new Response(null, {status:405})
    }
    return new Response('Не найдено', {status:404})
  }
}
