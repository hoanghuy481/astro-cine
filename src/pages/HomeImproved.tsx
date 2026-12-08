import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import PosterCard from '../components/PosterCard'
import { useAddons, useAsync } from '../lib/store'
import { fetchCatalog, fetchMeta, isBrowsable, isSearchable, type Addon, type Catalog } from '../lib/stremio'
import { ChevronUp, Sliders, Grid3x3, List, Play, Search, X } from 'lucide-react'

type ViewMode = 'grid' | 'list'

function Featured({ addon, catalog, addons }: { addon: Addon; catalog: Catalog; addons: Addon[] }) {
  const { data } = useAsync(async () => {
    const items = await fetchCatalog(addon, catalog)
    const item = items.find((entry) => entry.poster)
    return item ? { item, meta: await fetchMeta(addons, item.type, item.id) } : undefined
  }, [addon, catalog, addons])

  if (!data) return null
  const { item, meta } = data
  const backdrop = meta.background || item.poster
  return (
    <section className="featured-hero relative mb-10 flex min-h-[360px] items-end overflow-hidden rounded-2xl bg-[#1a1b26] sm:min-h-[480px]">
      {backdrop && <img src={backdrop} alt="" className="absolute inset-0 h-full w-full object-cover object-center" />}
      <div className="featured-shade absolute inset-0" />
      <div className="relative max-w-2xl p-6 sm:p-10 lg:p-14">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-purple-300">Khám phá trên Astro Cine</p>
        <h1 className="text-3xl font-bold leading-tight text-white sm:text-5xl">{meta.name || item.name}</h1>
        <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-100">
          {(meta.releaseInfo || item.releaseInfo) && <span className="rounded-full border border-white/30 px-3 py-1">{meta.releaseInfo || item.releaseInfo}</span>}
          {meta.runtime && <span className="rounded-full border border-white/30 px-3 py-1">{meta.runtime}</span>}
          {meta.genres?.slice(0, 3).map((genre) => <span key={genre} className="rounded-full bg-white/10 px-3 py-1">{genre}</span>)}
        </div>
        {meta.description && <p className="mt-4 line-clamp-3 max-w-xl text-sm leading-6 text-slate-200">{meta.description}</p>}
        <Link to={`/title/${item.type}/${encodeURIComponent(item.id)}`} className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 px-6 py-3 text-sm font-bold text-white transition-colors hover:from-purple-700 hover:to-pink-700">
          <Play size={17} fill="currentColor" /> Xem chi tiết
        </Link>
      </div>
    </section>
  )
}

function CategorySection({ addon, catalog, search, viewMode }: {
  addon: Addon
  catalog: Catalog
  search: string
  viewMode: ViewMode
}) {
  const { data, loading, error } = useAsync(() => fetchCatalog(addon, catalog, search || undefined), [addon, catalog, search])

  if (!loading && !error && !data?.length) return null
  return (
    <section className="mb-12">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 className="border-l-4 border-purple-400 pl-3 text-xl font-bold text-white sm:text-2xl">{catalog.name ?? catalog.id}</h2>
          <p className="mt-1 pl-4 text-xs text-slate-400">từ {addon.manifest.name}</p>
        </div>
      </div>
      {loading && <p role="status" className="py-8 text-sm text-slate-400">Đang tải danh mục…</p>}
      {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">Không thể tải danh mục này. Vui lòng kiểm tra kết nối.</p>}
      {!loading && data && data.length > 0 && viewMode === 'grid' && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {data.map((item) => <PosterCard key={item.id} item={item} />)}
        </div>
      )}
      {!loading && data && data.length > 0 && viewMode === 'list' && (
        <div className="space-y-3">
          {data.map((item) => (
            <Link key={item.id} to={`/title/${item.type}/${encodeURIComponent(item.id)}`} className="group flex gap-4 rounded-xl border border-white/5 bg-white/[0.03] p-3 transition-colors hover:border-purple-400/30 hover:bg-white/[0.06]">
              {item.poster && <img src={item.poster} alt="" loading="lazy" className="h-32 w-24 shrink-0 rounded-lg object-cover" />}
              <div className="py-2">
                <h3 className="font-semibold text-white group-hover:text-purple-300">{item.name}</h3>
                {item.releaseInfo && <p className="mt-2 text-sm text-slate-400">{item.releaseInfo}</p>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}

export default function Home() {
  const { addons } = useAddons()
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  const [showScrollTop, setShowScrollTop] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [showCategoryFilter, setShowCategoryFilter] = useState(false)
  const topRef = useRef<HTMLDivElement>(null)

  const categories = addons.flatMap((addon) =>
    (addon.manifest.catalogs ?? [])
      .filter((catalog) => (search ? isSearchable(catalog) : isBrowsable(catalog)))
      .map((catalog) => ({ id: catalog.id, name: catalog.name ?? catalog.id })),
  )
  const uniqueCategories = Array.from(new Map(categories.map((category) => [category.id, category])).values())
  const rows = addons.flatMap((addon) =>
    (addon.manifest.catalogs ?? [])
      .filter((catalog) => (search ? isSearchable(catalog) : isBrowsable(catalog)) && (!selectedCategory || catalog.id === selectedCategory))
      .map((catalog) => ({ addon, catalog })),
  )

  useEffect(() => {
    if (search) {
      topRef.current?.scrollIntoView({ behavior: 'smooth' })
      setSelectedCategory(null)
    }
  }, [search])

  useEffect(() => {
    const handleScroll = () => setShowScrollTop(window.scrollY > 300)
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const handleClearSearch = () => {
    setInput('')
    setSearch('')
    setSelectedCategory(null)
  }

  if (!addons.length) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
        <div className="mb-4 text-4xl">🎬</div>
        <h1 className="text-2xl font-bold text-white">Chưa có add-on nào</h1>
        <p className="mt-3 text-slate-400">Cài ít nhất một add-on để có danh mục phim và nguồn phát.</p>
        <Link to="/addons" className="mt-6 inline-block rounded-full bg-gradient-to-r from-purple-600 to-pink-600 px-6 py-3 text-sm font-bold text-white hover:from-purple-700 hover:to-pink-700">Cài đặt add-ons</Link>
      </div>
    )
  }

  return (
    <div ref={topRef}>
      {!search && !selectedCategory && rows[0] && <Featured addon={rows[0].addon} catalog={rows[0].catalog} addons={addons} />}

      <div className="mb-10 rounded-2xl border border-white/5 bg-[#161720] p-4 sm:p-5">
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(event) => {
          event.preventDefault()
          if (input.trim()) setSearch(input.trim())
        }}>
          <div className="relative flex-1">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input aria-label="Tìm phim hoặc series" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Tìm phim hoặc series…"
              className="w-full rounded-xl border border-white/10 bg-[#0d0e15] py-3 pl-11 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-purple-400/70" />
          </div>
          <button className="rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 px-6 py-3 text-sm font-bold text-white hover:from-purple-700 hover:to-pink-700">Tìm kiếm</button>
          {search && <button type="button" onClick={handleClearSearch} className="flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm text-slate-300 hover:bg-white/5"><X size={16} /> Xóa</button>}
        </form>

        {!search && (
          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="relative">
              <button type="button" aria-expanded={showCategoryFilter} onClick={() => setShowCategoryFilter(!showCategoryFilter)}
                className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 hover:bg-white/5">
                <Sliders size={16} /> Danh mục {selectedCategory && <span className="h-2 w-2 rounded-full bg-purple-400" />}
              </button>
              {showCategoryFilter && (
                <div className="absolute left-0 top-full z-30 mt-2 max-h-64 w-56 overflow-y-auto rounded-xl border border-white/10 bg-[#20212b] p-1 shadow-xl">
                  <button type="button" onClick={() => { setSelectedCategory(null); setShowCategoryFilter(false) }}
                    className="w-full rounded-lg px-3 py-2 text-left text-sm text-white hover:bg-white/10">Tất cả danh mục</button>
                  {uniqueCategories.map((category) => (
                    <button key={category.id} type="button" onClick={() => { setSelectedCategory(category.id); setShowCategoryFilter(false) }}
                      className={`w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-white/10 ${selectedCategory === category.id ? 'text-purple-300' : 'text-slate-300'}`}>
                      {category.name}{selectedCategory === category.id && ' ✓'}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex rounded-lg border border-white/10 p-1">
              <button type="button" aria-label="Xem dạng lưới" aria-pressed={viewMode === 'grid'} title="Grid view" onClick={() => setViewMode('grid')}
                className={`rounded-md p-2 ${viewMode === 'grid' ? 'bg-purple-500/15 text-purple-300' : 'text-slate-400 hover:text-white'}`}><Grid3x3 size={18} /></button>
              <button type="button" aria-label="Xem dạng danh sách" aria-pressed={viewMode === 'list'} title="List view" onClick={() => setViewMode('list')}
                className={`rounded-md p-2 ${viewMode === 'list' ? 'bg-purple-500/15 text-purple-300' : 'text-slate-400 hover:text-white'}`}><List size={18} /></button>
            </div>
          </div>
        )}
        {search && <p className="mt-4 text-sm text-slate-400">Kết quả tìm kiếm: <span className="font-semibold text-white">“{search}”</span></p>}
      </div>

      {rows.length ? rows.map(({ addon, catalog }) => (
        <CategorySection key={`${addon.manifest.id}/${catalog.type}/${catalog.id}`} addon={addon} catalog={catalog} search={search} viewMode={viewMode} />
      )) : (
        <div className="py-16 text-center text-slate-400">
          <p>{search ? `Không tìm thấy "${search}"` : 'Không có danh mục nào'}</p>
          {search && <button onClick={handleClearSearch} className="mt-4 text-sm text-purple-300 hover:text-purple-200">Xóa tìm kiếm</button>}
        </div>
      )}
      {showScrollTop && <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} title="Lên trên cùng" aria-label="Lên trên cùng"
        className="fixed bottom-6 right-6 z-40 rounded-full bg-gradient-to-br from-purple-600 to-pink-600 p-3 text-white shadow-lg hover:from-purple-700 hover:to-pink-700"><ChevronUp size={22} /></button>}
    </div>
  )
}
