const CATEGORIES = ['All', 'Dining', 'Living', 'Bedroom', 'Storage & Cabinets', 'Decor & Shrines']
const WHATSAPP_NUM = '94777774881'
const AUTH_KEY = 'rockwood_admin_auth_v1'
const PRODUCTS_STORAGE_KEY = 'rockwood_products_static_v1'
let useRemoteApi = false

const state = {
  products: [],
  activeCategory: 'All',
  searchQuery: '',
  featuredOnly: false,
  adminCategory: 'All',
  adminSearch: '',
  isAdmin: sessionStorage.getItem(AUTH_KEY) === 'true',
  view: 'storefront',
  deleteTargetId: null,
  carouselIndex: 0,
}

const $ = (id) => document.getElementById(id)

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v))
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3)
}

function formatLKR(amount) {
  return `LKR ${Number(amount || 0).toLocaleString('en-LK')}`
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

let toastTimer = null
function showToast(message) {
  const el = $('toast')
  el.textContent = message
  el.classList.remove('hidden')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3000)
}

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons()
  }
}

// ==================== DATA LAYER (API + GITHUB PAGES STATIC FALLBACK) ====================
function saveLocalProducts() {
  try {
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(state.products))
  } catch {
    // ignore quota errors
  }
}

async function fetchSeedProducts() {
  const res = await fetch('./data/products.json')
  if (!res.ok) throw new Error('Failed to load seed products')
  return res.json()
}

async function fetchProducts() {
  // Try local Node.js API first; automatically fall back to static JSON + localStorage on GitHub Pages
  try {
    const res = await fetch('/api/products')
    const ct = res.headers.get('content-type') || ''
    if (res.ok && ct.includes('application/json')) {
      useRemoteApi = true
      state.products = await res.json()
      renderAll()
      return
    }
  } catch {
    // Static hosting mode (GitHub Pages)
  }

  useRemoteApi = false
  try {
    const saved = localStorage.getItem(PRODUCTS_STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed) && parsed.length > 0) {
        state.products = parsed
        renderAll()
        return
      }
    }
  } catch {
    // ignore storage errors
  }

  state.products = await fetchSeedProducts()
  saveLocalProducts()
  renderAll()
}

async function apiCreateProduct(payload) {
  if (useRemoteApi) {
    const res = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) throw new Error('Create failed')
    const created = await res.json()
    state.products.unshift(created)
    renderAll()
    return created
  }

  const created = {
    ...payload,
    id: `rw-${Date.now().toString().slice(-5)}`,
    price: Number(payload.price) || 0,
    imagePosition: payload.imagePosition || 'object-center',
  }
  state.products.unshift(created)
  saveLocalProducts()
  renderAll()
  return created
}

async function apiUpdateProduct(id, payload) {
  if (useRemoteApi) {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) throw new Error('Update failed')
    const updated = await res.json()
    state.products = state.products.map((p) => (p.id === id ? updated : p))
    renderAll()
    return updated
  }

  let updated = null
  state.products = state.products.map((p) => {
    if (p.id !== id) return p
    updated = {
      ...p,
      ...payload,
      id,
      price: payload.price !== undefined ? Number(payload.price) || 0 : p.price,
    }
    return updated
  })
  saveLocalProducts()
  renderAll()
  return updated
}

async function apiDeleteProduct(id) {
  if (useRemoteApi) {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (!res.ok) throw new Error('Delete failed')
  }
  state.products = state.products.filter((p) => p.id !== id)
  if (!useRemoteApi) saveLocalProducts()
  renderAll()
}

async function apiResetProducts() {
  if (useRemoteApi) {
    const res = await fetch('/api/products/reset', { method: 'POST' })
    if (!res.ok) throw new Error('Reset failed')
    state.products = await res.json()
    renderAll()
    return
  }
  state.products = await fetchSeedProducts()
  saveLocalProducts()
  renderAll()
}

// ==================== SHOWCASE CAROUSEL ====================
function getFeaturedSlides() {
  const featured = state.products.filter((p) => p.featured)
  return featured.length >= 3 ? featured : state.products.slice(0, 6)
}

function renderShowcaseCarousel() {
  const slides = getFeaturedSlides()
  if (slides.length === 0) return

  const len = slides.length
  const idx = ((state.carouselIndex % len) + len) % len
  const prevIdx = (idx - 1 + len) % len
  const nextIdx = (idx + 1) % len

  const current = slides[idx]
  const prev = slides[prevIdx]
  const next = slides[nextIdx]

  const centerImg = $('center-showcase-img')
  if (centerImg) {
    centerImg.src = current.image
    centerImg.alt = current.name
    centerImg.className = `carousel-img-fade w-full h-full object-cover ${
      current.imagePosition || 'object-center'
    } group-hover:scale-[1.03]`
  }

  const titleEl = $('stage-collection-title')
  if (titleEl) titleEl.textContent = current.name

  const catEl = $('center-showcase-cat')
  if (catEl) catEl.textContent = `${current.category} Â· ${current.status}`

  const priceEl = $('center-showcase-price')
  if (priceEl) priceEl.textContent = formatLKR(current.price)

  const wingLeft = $('wing-left-img')
  if (wingLeft) {
    wingLeft.src = prev.image
    wingLeft.alt = prev.name
  }

  const wingRight = $('wing-right-img')
  if (wingRight) {
    wingRight.src = next.image
    wingRight.alt = next.name
  }
}

// ==================== VIEW & NAV ====================
function updateNavAdminButton() {
  const btn = $('nav-admin-btn')
  const label = $('nav-admin-label')
  if (!btn || !label) return
  if (state.isAdmin) {
    btn.className =
      'inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#A88346] text-white text-xs font-medium hover:bg-[#1A1816] shadow-sm transition-all cursor-pointer'
    label.textContent = 'Dashboard'
  } else {
    btn.className =
      'inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1A1816] text-[#F8F5EF] text-xs font-medium hover:bg-[#A88346] shadow-sm transition-all cursor-pointer'
    label.textContent = 'Admin'
  }
}

function setView(viewName) {
  state.view = viewName
  if (viewName === 'admin' && state.isAdmin) {
    $('storefront-view').classList.add('hidden')
    $('admin-view').classList.remove('hidden')
    renderAdmin()
  } else {
    $('admin-view').classList.add('hidden')
    $('storefront-view').classList.remove('hidden')
    renderStorefront()
  }
  window.scrollTo({ top: 0, behavior: 'smooth' })
  updateNavAdminButton()
  refreshIcons()
}

function openAdminFlow() {
  if (state.isAdmin) {
    setView('admin')
  } else {
    $('login-error').classList.add('hidden')
    $('login-modal').classList.remove('hidden')
  }
}

// ==================== STOREFRONT MASONRY GALLERY ====================
function renderCategoryTabs() {
  const container = $('category-tabs')
  container.innerHTML = CATEGORIES.map((cat) => {
    const active = state.activeCategory === cat
    return `<button type="button" data-cat="${escapeHtml(cat)}" class="px-4 py-2 text-xs rounded-full transition-all duration-300 cursor-pointer ${
      active
        ? 'bg-[#1A1816] text-[#F8F5EF] font-medium shadow-sm'
        : 'bg-white text-[#574F47] border border-black/8 hover:border-[#A88346] hover:text-[#1A1816]'
    }">${escapeHtml(cat)}</button>`
  }).join('')

  container.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.cat
      renderStorefront()
    })
  })
}

function buildProductWhatsAppUrl(p) {
  const message = `Hello Rockwood Furniture, I am interested in "${p.name}" (${p.category} Â· ${formatLKR(
    p.price,
  )}). Dimensions: ${p.dimensions || 'Custom'}. Could you share availability and ordering details?`
  return `https://wa.me/${WHATSAPP_NUM}?text=${encodeURIComponent(message)}`
}

function openProductWhatsApp(p) {
  window.open(buildProductWhatsAppUrl(p), '_blank', 'noopener,noreferrer')
}

function renderStorefront() {
  renderShowcaseCarousel()
  renderCategoryTabs()

  const featBtn = $('featured-toggle-btn')
  if (state.featuredOnly) {
    featBtn.className =
      'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs uppercase tracking-[0.16em] border bg-[#C5A059] border-[#C5A059] text-[#0F0E0D] font-semibold transition-all cursor-pointer shrink-0'
  } else {
    featBtn.className =
      'inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs uppercase tracking-[0.16em] border bg-white/70 border-[#1C1917]/15 text-[#574F47] hover:border-[#9B7938] transition-all cursor-pointer shrink-0'
  }

  const q = state.searchQuery.trim().toLowerCase()
  const filtered = state.products.filter((item) => {
    const matchCat = state.activeCategory === 'All' || item.category === state.activeCategory
    const matchFeat = !state.featuredOnly || item.featured
    const matchQ =
      !q ||
      item.name.toLowerCase().includes(q) ||
      (item.material || '').toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    return matchCat && matchFeat && matchQ
  })

  const grid = $('products-grid')
  const empty = $('products-empty')

  if (filtered.length === 0) {
    grid.innerHTML = ''
    empty.classList.remove('hidden')
    return
  }

  empty.classList.add('hidden')

  grid.innerHTML = filtered
    .map((p, idx) => {
      const waUrl = buildProductWhatsAppUrl(p)
      return `
      <article
        data-product-id="${escapeHtml(p.id)}"
        style="animation-delay: ${Math.min(idx * 45, 270)}ms"
        class="masonry-card-anim group cursor-pointer flex flex-col bg-white rounded-2xl overflow-hidden border border-[#1C1917]/10 shadow-sm hover:shadow-xl hover:shadow-[#1C1917]/10 transition-all duration-500"
      >
        <div class="relative aspect-[4/3] overflow-hidden bg-[#EAE3D7]">
          <img
            src="${escapeHtml(p.image)}"
            alt="${escapeHtml(p.name)}"
            loading="lazy"
            class="w-full h-full object-cover ${escapeHtml(
              p.imagePosition || 'object-center',
            )} transition-transform duration-700 ease-out group-hover:scale-105"
          />
          <div class="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between pointer-events-none">
            <span class="px-3 py-1 rounded-full text-[10px] uppercase tracking-[0.2em] bg-[#0F0E0D]/80 text-[#F5F1EB] backdrop-blur-md">
              ${escapeHtml(p.category)}
            </span>
            ${
              p.featured
                ? '<span class="px-2.5 py-1 rounded-full text-[10px] uppercase tracking-[0.18em] bg-[#C5A059] text-[#0F0E0D] font-semibold">Signature</span>'
                : ''
            }
          </div>
          <div class="absolute inset-x-4 bottom-4 flex items-center justify-between gap-2 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
            <button
              type="button"
              data-details-id="${escapeHtml(p.id)}"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0F0E0D]/85 text-[#F5F1EB] hover:bg-[#0F0E0D] text-[10px] uppercase tracking-[0.18em] backdrop-blur-md cursor-pointer"
            >
              Details
            </button>
            <a
              href="${escapeHtml(waUrl)}"
              target="_blank"
              rel="noreferrer"
              data-wa-link="true"
              class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#25D366] text-white text-[10px] uppercase tracking-[0.16em] font-semibold shadow-lg hover:bg-[#1EBE5D]"
            >
              <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
              <span>WhatsApp</span>
            </a>
          </div>
        </div>

        <div class="p-6 flex flex-col flex-1 justify-between">
          <div>
            <div class="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.18em] text-[#8A7F73]">
              <span>${escapeHtml(p.status)}</span>
              <span class="text-[#9B7938] font-medium">${formatLKR(p.price)}</span>
            </div>
            <h3 class="font-display text-2xl text-[#1C1917] mt-2 leading-snug group-hover:text-[#9B7938] transition-colors">
              ${escapeHtml(p.name)}
            </h3>
            <p class="mt-2 text-xs text-[#6E655B] line-clamp-2 leading-relaxed">
              ${escapeHtml(p.material)}
            </p>
          </div>

          <div class="mt-5 pt-4 border-t border-[#1C1917]/10 flex items-center justify-between gap-2 text-xs">
            <span class="text-[#6E655B] truncate pr-2">${escapeHtml(p.dimensions)}</span>
            <a
              href="${escapeHtml(waUrl)}"
              target="_blank"
              rel="noreferrer"
              data-wa-link="true"
              class="inline-flex items-center gap-1.5 text-[#128C7E] hover:text-[#25D366] font-semibold shrink-0 transition-colors"
            >
              <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
              <span>Order on WhatsApp â†’</span>
            </a>
          </div>
        </div>
      </article>
    `
    })
    .join('')

  // Clicking any product card goes directly to WhatsApp with that product pre-filled
  grid.querySelectorAll('article').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-details-id]') || e.target.closest('[data-wa-link]')) return
      const prod = state.products.find((x) => x.id === card.dataset.productId)
      if (prod) openProductWhatsApp(prod)
    })
  })

  // Optional Details button opens Product Detail Modal
  grid.querySelectorAll('[data-details-id]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      const prod = state.products.find((x) => x.id === btn.dataset.detailsId)
      if (prod) openProductModal(prod)
    })
  })

  refreshIcons()
}

function openProductModal(p) {
  $('pm-image').src = p.image
  $('pm-image').alt = p.name
  $('pm-image').className = `w-full h-full object-cover ${p.imagePosition || 'object-center'}`
  $('pm-category').textContent = p.category
  $('pm-status').textContent = p.status
  $('pm-name').textContent = p.name
  $('pm-price').textContent = formatLKR(p.price)
  $('pm-desc').textContent = p.description || ''
  $('pm-material').textContent = p.material || 'Seasoned Solid Timber'
  $('pm-dimensions').textContent = p.dimensions || 'Custom Dimensions Available'
  $('pm-whatsapp').href = `https://wa.me/${WHATSAPP_NUM}?text=${encodeURIComponent(
    `Hello Rockwood Furniture, I am interested in "${p.name}" (${formatLKR(
      p.price,
    )}). Could you share availability and customization options?`,
  )}`
  $('product-modal').classList.remove('hidden')
  refreshIcons()
}

// ==================== ADMIN RENDER ====================
function renderAdmin() {
  const totalValue = state.products.reduce((s, p) => s + (Number(p.price) || 0), 0)
  const featuredCount = state.products.filter((p) => p.featured).length
  const inStockCount = state.products.filter((p) => p.status === 'In Stock').length

  $('stat-total').textContent = state.products.length
  $('stat-featured').textContent = featuredCount
  $('stat-instock').textContent = inStockCount
  $('stat-value').textContent = formatLKR(totalValue)

  const catWrap = $('admin-cat-tabs')
  catWrap.innerHTML = CATEGORIES.map((cat) => {
    const active = state.adminCategory === cat
    return `<button type="button" data-acat="${escapeHtml(cat)}" class="px-3.5 py-1.5 rounded-full text-xs uppercase tracking-[0.16em] transition-colors cursor-pointer ${
      active
        ? 'bg-[#C5A059] text-[#0F0E0D] font-semibold'
        : 'bg-[#171513] text-[#A8A095] border border-white/10 hover:text-[#F5F1EB]'
    }">${escapeHtml(cat)}</button>`
  }).join('')

  catWrap.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.adminCategory = btn.dataset.acat
      renderAdmin()
    })
  })

  const q = state.adminSearch.trim().toLowerCase()
  const filtered = state.products.filter((p) => {
    const matchCat = state.adminCategory === 'All' || p.category === state.adminCategory
    const matchQ =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      (p.material || '').toLowerCase().includes(q)
    return matchCat && matchQ
  })

  const tbody = $('admin-table-body')
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-14 text-center text-[#8E867C]">No products found. Click "Add Product" to create a new listing.</td></tr>`
    return
  }

  tbody.innerHTML = filtered
    .map((item) => {
      const badgeClass =
        item.status === 'In Stock'
          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
          : item.status === 'Made to Order'
          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
          : 'bg-red-500/15 text-red-300 border border-red-500/25'

      return `
      <tr class="hover:bg-white/[0.02] transition-colors">
        <td class="py-4 px-5">
          <div class="flex items-center gap-3.5">
            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="w-14 h-14 rounded-xl object-cover border border-white/10 bg-[#23201D] shrink-0" />
            <div class="min-w-0">
              <p class="font-display text-lg text-[#F5F1EB] leading-snug truncate max-w-xs">${escapeHtml(item.name)}</p>
              <p class="text-xs text-[#8E867C] truncate max-w-xs mt-0.5">${escapeHtml(item.dimensions || item.material)}</p>
            </div>
          </div>
        </td>
        <td class="py-4 px-4">
          <span class="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-[#D8D1C7]">${escapeHtml(item.category)}</span>
        </td>
        <td class="py-4 px-4 font-medium text-[#DFC285] whitespace-nowrap">${formatLKR(item.price)}</td>
        <td class="py-4 px-4">
          <span class="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium ${badgeClass}">${escapeHtml(item.status)}</span>
        </td>
        <td class="py-4 px-4 text-center">
          <button type="button" data-toggle-feat="${escapeHtml(item.id)}" class="p-2 rounded-full transition-colors cursor-pointer ${
        item.featured ? 'text-[#C5A059] bg-[#C5A059]/15' : 'text-[#5E574F] hover:text-[#A8A095]'
      }" title="Toggle Signature Featured">
            <i data-lucide="star" class="w-4 h-4 ${item.featured ? 'fill-current' : ''}"></i>
          </button>
        </td>
        <td class="py-4 px-5 text-right whitespace-nowrap">
          <div class="inline-flex items-center gap-2">
            <button type="button" data-edit-id="${escapeHtml(item.id)}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-[#C5A059] text-xs text-[#D8D1C7] hover:text-[#0F0E0D] transition-colors cursor-pointer">
              <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
              <span>Edit</span>
            </button>
            <button type="button" data-del-id="${escapeHtml(item.id)}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-red-500/25 text-xs text-[#A8A095] hover:text-red-300 transition-colors cursor-pointer">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              <span>Remove</span>
            </button>
          </div>
        </td>
      </tr>
    `
    })
    .join('')

  tbody.querySelectorAll('[data-toggle-feat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const prod = state.products.find((x) => x.id === btn.dataset.toggleFeat)
      if (!prod) return
      await apiUpdateProduct(prod.id, { featured: !prod.featured })
      showToast(prod.featured ? 'Removed from Signature' : 'Marked as Signature')
    })
  })

  tbody.querySelectorAll('[data-edit-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prod = state.products.find((x) => x.id === btn.dataset.editId)
      if (prod) openEditorModal(prod)
    })
  })

  tbody.querySelectorAll('[data-del-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prod = state.products.find((x) => x.id === btn.dataset.delId)
      if (!prod) return
      state.deleteTargetId = prod.id
      $('delete-product-name').textContent = `"${prod.name}"`
      $('delete-modal').classList.remove('hidden')
    })
  })

  refreshIcons()
}

function openEditorModal(product = null) {
  if (product) {
    $('editor-eyebrow').textContent = 'Edit Listing'
    $('editor-title').textContent = 'Update Product'
    $('save-editor-btn').textContent = 'Save Changes'
    $('ed-id').value = product.id
    $('ed-name').value = product.name
    $('ed-category').value = product.category
    $('ed-price').value = product.price
    $('ed-material').value = product.material || ''
    $('ed-dimensions').value = product.dimensions || ''
    $('ed-status').value = product.status || 'In Stock'
    $('ed-featured').checked = Boolean(product.featured)
    $('ed-image').value = product.image || './images/dining-curved-blush.jpg'
    $('ed-image-preview').src = product.image || './images/dining-curved-blush.jpg'
    $('ed-description').value = product.description || ''
  } else {
    $('editor-eyebrow').textContent = 'New Creation'
    $('editor-title').textContent = 'Add Product to Catalog'
    $('save-editor-btn').textContent = 'Publish Product'
    $('ed-id').value = ''
    $('editor-form').reset()
    $('ed-category').value = 'Dining'
    $('ed-status').value = 'In Stock'
    $('ed-image').value = './images/dining-curved-blush.jpg'
    $('ed-image-preview').src = './images/dining-curved-blush.jpg'
  }
  $('editor-modal').classList.remove('hidden')
  refreshIcons()
}

function renderAll() {
  if (state.view === 'admin' && state.isAdmin) {
    renderAdmin()
  } else {
    renderStorefront()
  }
}

// ==================== SCROLL CHOREOGRAPHY (Bento -> Carousel + Parallax) ====================
function initMotionEffects() {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      })
    },
    { threshold: 0.14 },
  )
  document.querySelectorAll('.reveal').forEach((el) => observer.observe(el))

  const progressBar = $('scroll-progress')
  const mainHeader = $('main-header')
  const heroSection = $('top')
  const heroBg = $('hero-parallax-bg')
  const heroContent = $('hero-content')
  const stage = $('showcase-stage')
  const heading = $('stage-heading')
  const centerCard = $('bento-center')
  const leftTop = $('bento-left-top')
  const leftBottom = $('bento-left-bottom')
  const rightTop = $('bento-right-top')
  const rightBottom = $('bento-right-bottom')
  const prevBtn = $('carousel-prev')
  const nextBtn = $('carousel-next')
  const substrip = $('stage-substrip')
  const parallaxImgs = Array.from(document.querySelectorAll('[data-parallax]'))

  let ticking = false
  const updateScroll = () => {
    if (ticking) return
    ticking = true
    requestAnimationFrame(() => {
      const scrollY = window.scrollY
      const docHeight = document.documentElement.scrollHeight - window.innerHeight
      const pct = docHeight > 0 ? clamp((scrollY / docHeight) * 100, 0, 100) : 0
      progressBar.style.width = `${pct}%`

      // Adaptive navbar theme (dark glass over Hero Part 1 -> frosted white pill over Cream Part 2+)
      if (mainHeader && heroSection) {
        const heroBottom = heroSection.offsetHeight - 80
        if (scrollY < heroBottom) {
          mainHeader.classList.add('header-dark')
        } else {
          mainHeader.classList.remove('header-dark')
        }
      }

      // Main Hero Part 1 parallax & gentle fade
      if (state.view === 'storefront' && heroBg && heroContent && scrollY < window.innerHeight * 1.25) {
        heroBg.style.transform = `translate3d(0, ${scrollY * 0.24}px, 0)`
        const fade = clamp(1 - scrollY / (window.innerHeight * 0.85), 0, 1)
        heroContent.style.opacity = String(fade)
        heroContent.style.transform = `translate3d(0, ${scrollY * 0.1}px, 0)`
      }

      // Scroll-choreographed Bento -> Carousel Morph on Desktop (>=1024px)
      if (state.view === 'storefront' && stage && window.innerWidth >= 1024) {
        const rect = stage.getBoundingClientRect()
        const runway = stage.offsetHeight - window.innerHeight
        const rawP = runway > 0 ? clamp(-rect.top / runway, 0, 1) : 0

        // Phase 1 (0 -> 0.58): Center expands into carousel, side cards glide outward & blur
        const morph = easeOutCubic(clamp(rawP / 0.58, 0, 1))
        // Phase 2 (0.42 -> 0.88): Substrip slides gracefully up below carousel
        const stripT = easeOutCubic(clamp((rawP - 0.38) / 0.45, 0, 1))

        // Center card widens from 36% -> 56% and scales slightly cleanly
        centerCard.style.width = `${lerp(36, 56, morph)}%`
        centerCard.style.transform = `translate3d(0, ${lerp(0, -6, morph)}px, 0)`

        // Left Top glides outward to become blurred carousel left wing
        leftTop.style.transform = `translate3d(${lerp(0, -14, morph)}%, ${lerp(0, 56, morph)}%, 0) scale(${lerp(
          1,
          0.92,
          morph,
        )})`
        leftTop.style.filter = `blur(${lerp(0, 2.5, morph).toFixed(2)}px)`
        leftTop.style.opacity = String(lerp(1, 0.65, morph))

        // Right Top glides outward to become blurred carousel right wing
        rightTop.style.transform = `translate3d(${lerp(0, 14, morph)}%, ${lerp(0, 56, morph)}%, 0) scale(${lerp(
          1,
          0.92,
          morph,
        )})`
        rightTop.style.filter = `blur(${lerp(0, 2.5, morph).toFixed(2)}px)`
        rightTop.style.opacity = String(lerp(1, 0.65, morph))

        // Bottom flank cards glide away & fade out
        const bottomFade = clamp(1 - morph * 1.45, 0, 1)
        leftBottom.style.opacity = String(bottomFade)
        leftBottom.style.transform = `translate3d(${lerp(0, -28, morph)}%, ${lerp(0, 22, morph)}%, 0) scale(${lerp(
          1,
          0.88,
          morph,
        )})`
        rightBottom.style.opacity = String(bottomFade)
        rightBottom.style.transform = `translate3d(${lerp(0, 28, morph)}%, ${lerp(0, 22, morph)}%, 0) scale(${lerp(
          1,
          0.88,
          morph,
        )})`

        // Heading & arrows reveal cleanly as morph settles
        heading.style.opacity = String(lerp(0.15, 1, morph))
        heading.style.transform = `translate3d(0, ${lerp(18, 0, morph)}px, 0)`

        const arrowOpacity = clamp((morph - 0.35) / 0.65, 0, 1)
        prevBtn.style.opacity = String(arrowOpacity)
        nextBtn.style.opacity = String(arrowOpacity)
        prevBtn.style.pointerEvents = arrowOpacity > 0.25 ? 'auto' : 'none'
        nextBtn.style.pointerEvents = arrowOpacity > 0.25 ? 'auto' : 'none'

        // 5-Card Substrip slides up
        substrip.style.opacity = String(stripT)
        substrip.style.transform = `translate3d(0, ${lerp(36, 0, stripT)}px, 0)`
      } else if (centerCard && window.innerWidth < 1024) {
        centerCard.style.width = ''
        centerCard.style.transform = ''
        heading.style.opacity = '1'
        heading.style.transform = ''
        prevBtn.style.opacity = '1'
        nextBtn.style.opacity = '1'
        prevBtn.style.pointerEvents = 'auto'
        nextBtn.style.pointerEvents = 'auto'
        substrip.style.opacity = '1'
        substrip.style.transform = ''
      }

      // Parallax on atmospheric banner
      const vh = window.innerHeight
      parallaxImgs.forEach((img) => {
        const rect = img.parentElement.getBoundingClientRect()
        if (rect.bottom > 0 && rect.top < vh) {
          const strength = Number(img.dataset.parallax) || 24
          const progress = (rect.top + rect.height / 2 - vh / 2) / vh
          img.style.transform = `translate3d(0, ${progress * strength}px, 0) scale(1.12)`
        }
      })

      ticking = false
    })
  }

  window.addEventListener('scroll', updateScroll, { passive: true })
  window.addEventListener('resize', updateScroll, { passive: true })
  updateScroll()
}

// ==================== HERO 3-IMAGE SLIDESHOW ====================
function initHeroSlideshow() {
  const slides = Array.from(document.querySelectorAll('.hero-slide'))
  const dots = Array.from(document.querySelectorAll('[data-hero-dot]'))
  if (slides.length <= 1) return

  let current = 0
  let timer = null

  const goTo = (index) => {
    current = (index + slides.length) % slides.length
    slides.forEach((s, i) => {
      s.classList.toggle('is-active', i === current)
    })
    dots.forEach((d, i) => {
      if (i === current) {
        d.className = 'w-7 h-1.5 rounded-full bg-[#C5A059] transition-all cursor-pointer'
      } else {
        d.className = 'w-2.5 h-1.5 rounded-full bg-white/35 hover:bg-white/65 transition-all cursor-pointer'
      }
    })
  }

  const startAuto = () => {
    clearInterval(timer)
    timer = setInterval(() => goTo(current + 1), 4800)
  }

  dots.forEach((dot) => {
    dot.addEventListener('click', () => {
      goTo(Number(dot.dataset.heroDot))
      startAuto()
    })
  })

  goTo(0)
  startAuto()
}

// ==================== EVENT WIRING ====================
function bindEvents() {
  $('nav-admin-btn').addEventListener('click', openAdminFlow)
  $('footer-admin-btn').addEventListener('click', openAdminFlow)

  // Carousel controls
  $('carousel-prev').addEventListener('click', (e) => {
    e.stopPropagation()
    state.carouselIndex -= 1
    renderShowcaseCarousel()
  })
  $('carousel-next').addEventListener('click', (e) => {
    e.stopPropagation()
    state.carouselIndex += 1
    renderShowcaseCarousel()
  })
  $('bento-left-top').addEventListener('click', () => {
    state.carouselIndex -= 1
    renderShowcaseCarousel()
  })
  $('bento-right-top').addEventListener('click', () => {
    state.carouselIndex += 1
    renderShowcaseCarousel()
  })
  $('bento-center').addEventListener('click', () => {
    const slides = getFeaturedSlides()
    if (slides.length === 0) return
    const idx = ((state.carouselIndex % slides.length) + slides.length) % slides.length
    openProductWhatsApp(slides[idx])
  })

  // Quick category thumbnails below carousel
  document.querySelectorAll('[data-quick-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.quickCat
      state.featuredOnly = false
      renderStorefront()
      $('collection')?.scrollIntoView({ behavior: 'smooth' })
    })
  })

  $('featured-toggle-btn').addEventListener('click', () => {
    state.featuredOnly = !state.featuredOnly
    renderStorefront()
  })

  $('store-search-input').addEventListener('input', (e) => {
    state.searchQuery = e.target.value
    renderStorefront()
  })

  $('clear-filters-btn').addEventListener('click', () => {
    state.activeCategory = 'All'
    state.searchQuery = ''
    state.featuredOnly = false
    $('store-search-input').value = ''
    renderStorefront()
  })

  // Quote Form -> WhatsApp
  $('quote-form').addEventListener('submit', (e) => {
    e.preventDefault()
    const name = $('q-name').value.trim() || 'Guest'
    const phone = $('q-phone').value.trim() || 'Not provided'
    const interest = $('q-interest').value
    const message = $('q-message').value.trim() || 'I would like to schedule a showroom visit.'
    const text = `Hello Rockwood Furniture!\nName: ${name}\nPhone: ${phone}\nInterest: ${interest}\nMessage: ${message}`
    window.open(
      `https://wa.me/${WHATSAPP_NUM}?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer',
    )
  })

  // Product modal close
  $('close-product-modal').addEventListener('click', () => $('product-modal').classList.add('hidden'))
  $('product-modal').addEventListener('click', (e) => {
    if (e.target === $('product-modal')) $('product-modal').classList.add('hidden')
  })

  // Login modal
  $('close-login-modal').addEventListener('click', () => $('login-modal').classList.add('hidden'))
  $('login-modal').addEventListener('click', (e) => {
    if (e.target === $('login-modal')) $('login-modal').classList.add('hidden')
  })
  $('autofill-login-btn').addEventListener('click', () => {
    $('login-username').value = 'admin'
    $('login-password').value = 'rockwood2026'
    $('login-error').classList.add('hidden')
  })

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const username = $('login-username').value.trim().toLowerCase()
    const password = $('login-password').value
    const validUsers = ['admin', 'ireshsujan@gmail.com', 'rockwood']

    let ok = false
    let errorMsg = 'Invalid credentials. Please check your username and password.'

    if (useRemoteApi) {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json()
      ok = res.ok && data.ok
      if (data.error) errorMsg = data.error
    } else {
      ok = validUsers.includes(username) && password === 'rockwood2026'
    }

    if (ok) {
      state.isAdmin = true
      sessionStorage.setItem(AUTH_KEY, 'true')
      $('login-modal').classList.add('hidden')
      $('login-form').reset()
      setView('admin')
      showToast('Welcome to Rockwood Admin Studio')
    } else {
      $('login-error').textContent = errorMsg
      $('login-error').classList.remove('hidden')
    }
  })

  // Admin dashboard controls
  $('admin-back-btn').addEventListener('click', () => setView('storefront'))
  $('admin-add-btn').addEventListener('click', () => openEditorModal(null))
  $('admin-signout-btn').addEventListener('click', () => {
    state.isAdmin = false
    sessionStorage.removeItem(AUTH_KEY)
    setView('storefront')
    showToast('Signed out of Admin Studio')
  })
  $('admin-reset-btn').addEventListener('click', async () => {
    await apiResetProducts()
    showToast('Restored default Rockwood catalog')
  })
  $('admin-search-input').addEventListener('input', (e) => {
    state.adminSearch = e.target.value
    renderAdmin()
  })

  // Editor modal
  $('close-editor-modal').addEventListener('click', () => $('editor-modal').classList.add('hidden'))
  $('cancel-editor-btn').addEventListener('click', () => $('editor-modal').classList.add('hidden'))
  $('editor-modal').addEventListener('click', (e) => {
    if (e.target === $('editor-modal')) $('editor-modal').classList.add('hidden')
  })

  $('ed-image').addEventListener('input', (e) => {
    $('ed-image-preview').src = e.target.value || './images/dining-curved-blush.jpg'
  })

  $('ed-file-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        $('ed-image').value = reader.result
        $('ed-image-preview').src = reader.result
      }
    }
    reader.readAsDataURL(file)
  })

  $('editor-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const id = $('ed-id').value
    const payload = {
      name: $('ed-name').value.trim(),
      category: $('ed-category').value,
      price: Number($('ed-price').value) || 0,
      material: $('ed-material').value.trim(),
      dimensions: $('ed-dimensions').value.trim(),
      status: $('ed-status').value,
      featured: $('ed-featured').checked,
      image: $('ed-image').value.trim() || './images/dining-curved-blush.jpg',
      description: $('ed-description').value.trim(),
    }

    if (id) {
      await apiUpdateProduct(id, payload)
      showToast(`Updated "${payload.name}"`)
    } else {
      await apiCreateProduct(payload)
      showToast(`Added "${payload.name}" to catalog`)
    }
    $('editor-modal').classList.add('hidden')
  })

  // Delete modal
  $('cancel-delete-btn').addEventListener('click', () => $('delete-modal').classList.add('hidden'))
  $('delete-modal').addEventListener('click', (e) => {
    if (e.target === $('delete-modal')) $('delete-modal').classList.add('hidden')
  })
  $('confirm-delete-btn').addEventListener('click', async () => {
    if (!state.deleteTargetId) return
    const target = state.products.find((p) => p.id === state.deleteTargetId)
    await apiDeleteProduct(state.deleteTargetId)
    state.deleteTargetId = null
    $('delete-modal').classList.add('hidden')
    showToast(`Removed "${target?.name || 'product'}"`)
  })

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      $('product-modal').classList.add('hidden')
      $('login-modal').classList.add('hidden')
      $('editor-modal').classList.add('hidden')
      $('delete-modal').classList.add('hidden')
    }
  })
}

// ==================== BOOT ====================
document.addEventListener('DOMContentLoaded', async () => {
  bindEvents()
  initMotionEffects()
  initHeroSlideshow()
  updateNavAdminButton()
  refreshIcons()
  await fetchProducts()
})

