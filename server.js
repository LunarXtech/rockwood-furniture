import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC_DIR = path.join(__dirname, 'public')
const DATA_DIR = path.join(__dirname, 'data')
const SEED_FILE = path.join(DATA_DIR, 'products.json')
const LIVE_FILE = path.join(DATA_DIR, 'products.live.json')

const PORT = Number(process.env.PORT) || 5173

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
}

async function readProducts() {
  try {
    const raw = await fs.readFile(LIVE_FILE, 'utf-8')
    return JSON.parse(raw)
  } catch {
    const seed = await fs.readFile(SEED_FILE, 'utf-8')
    await fs.writeFile(LIVE_FILE, seed, 'utf-8')
    return JSON.parse(seed)
  }
}

async function writeProducts(products) {
  await fs.writeFile(LIVE_FILE, JSON.stringify(products, null, 2), 'utf-8')
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(payload))
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > 15 * 1024 * 1024) {
        reject(new Error('Payload too large'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf-8')
        resolve(text ? JSON.parse(text) : {})
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`)
    const pathname = url.pathname

    // API Routes
    if (pathname === '/api/login' && req.method === 'POST') {
      const body = await readBody(req)
      const user = String(body.username || '').trim().toLowerCase()
      const pass = String(body.password || '')
      const validUsers = ['admin', 'ireshsujan@gmail.com', 'rockwood']
      if (validUsers.includes(user) && pass === 'rockwood2026') {
        return sendJson(res, 200, { ok: true, user })
      }
      return sendJson(res, 401, {
        ok: false,
        error: 'Invalid credentials. Please check your username and password.',
      })
    }

    if (pathname === '/api/products' && req.method === 'GET') {
      const products = await readProducts()
      return sendJson(res, 200, products)
    }

    if (pathname === '/api/products' && req.method === 'POST') {
      const body = await readBody(req)
      const products = await readProducts()
      const created = {
        id: `rw-${Date.now().toString().slice(-5)}`,
        name: String(body.name || 'Untitled Piece').trim(),
        category: String(body.category || 'Dining'),
        price: Number(body.price) || 0,
        material: String(body.material || ''),
        dimensions: String(body.dimensions || ''),
        status: String(body.status || 'In Stock'),
        featured: Boolean(body.featured),
        image: String(body.image || '/images/dining-curved-blush.jpg'),
        imagePosition: String(body.imagePosition || 'object-center'),
        description: String(body.description || ''),
      }
      products.unshift(created)
      await writeProducts(products)
      return sendJson(res, 201, created)
    }

    if (pathname === '/api/products/reset' && req.method === 'POST') {
      const seed = await fs.readFile(SEED_FILE, 'utf-8')
      await fs.writeFile(LIVE_FILE, seed, 'utf-8')
      return sendJson(res, 200, JSON.parse(seed))
    }

    if (pathname.startsWith('/api/products/')) {
      const id = decodeURIComponent(pathname.replace('/api/products/', ''))
      const products = await readProducts()
      const idx = products.findIndex((p) => p.id === id)

      if (req.method === 'PUT') {
        if (idx === -1) return sendJson(res, 404, { error: 'Product not found' })
        const body = await readBody(req)
        products[idx] = {
          ...products[idx],
          ...body,
          id,
          price: body.price !== undefined ? Number(body.price) || 0 : products[idx].price,
        }
        await writeProducts(products)
        return sendJson(res, 200, products[idx])
      }

      if (req.method === 'DELETE') {
        if (idx === -1) return sendJson(res, 404, { error: 'Product not found' })
        const [removed] = products.splice(idx, 1)
        await writeProducts(products)
        return sendJson(res, 200, { ok: true, removed })
      }
    }

    // Static files
    const safePath = pathname === '/' ? '/index.html' : pathname
    const resolved = path.normalize(path.join(PUBLIC_DIR, safePath))
    if (!resolved.startsWith(PUBLIC_DIR)) {
      res.writeHead(403)
      res.end('Forbidden')
      return
    }

    try {
      const fileData = await fs.readFile(resolved)
      const ext = path.extname(resolved).toLowerCase()
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' })
      res.end(fileData)
    } catch {
      const fallback = await fs.readFile(path.join(PUBLIC_DIR, 'index.html'))
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(fallback)
    }
  } catch (err) {
    console.error(err)
    sendJson(res, 500, { error: 'Internal Server Error' })
  }
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Rockwood Furniture server running at http://localhost:${PORT}`)
})
