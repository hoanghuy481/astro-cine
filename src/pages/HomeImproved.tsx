import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import PosterCard from '../components/PosterCard'
import { useAddons, useAsync } from '../lib/store'
import { fetchCatalog, isBrowsable, isSearchable, type Addon, type Catalog } from '../lib/stremio'
import { ChevronUp, Sliders, Grid3x3, List } from 'lucide-react'

type ViewMode = 'grid' | 'list'

function CategorySection({ 
  addon, 
  catalog, 
  search,
  viewMode 
}: { 
  addon: Addon
  catalog: Catalog
  search: string
  viewMode: ViewMode
}) {
  const { data, loading, error } = useAsync(
    () => fetchCatalog(addon, catalog, search || undefined),
    [addon, catalog, search]
  )

  if (!loading && !error && !data?.length) return null

  return (
    <section className="mb-12 scroll-mt-32">
      {/* Category Header */}
      <div className="mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-white mb-2">
              {catalog.name ?? catalog.id}
            </h2>
            <p className="text-sm text-purple-300/60 flex items-center gap-2">
              <span className="inline-block w-2 h-2 bg-purple-500 rounded-full"></span>
              từ {addon.manifest.name}
            </p>
          </div>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-purple-500 border-opacity-50"></div>
          <span className="ml-3 text-sm text-purple-300/60">Đang tải danh mục…</span>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4">
          <p className="text-sm text-red-400">
            ⚠️ Không thể tải danh mục này. Vui lòng kiểm tra kết nối.
          </p>
        </div>
      )}

      {/* Grid View */}
      {data && data.length > 0 && viewMode === 'grid' && (
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {data.map((m) => (
            <div key={m.id} className="transform hover:scale-105 transition-transform duration-200">
              <PosterCard item={m} />
            </div>
          ))}
        </div>
      )}

      {/* List View */}
      {data && data.length > 0 && viewMode === 'list' && (
        <div className="space-y-3">
          {data.map((m) => (
            <Link
              key={m.id}
              to={`/title/${m.type}/${m.id}`}
              className="flex gap-4 p-3 rounded-lg border border-purple-500/20 hover:border-purple-500/50 bg-slate-800/30 hover:bg-slate-800/50 transition-all group"
            >
              {/* Poster */}
              {m.poster && (
                <div className="flex-shrink-0 w-24 h-32 rounded-md overflow-hidden">
                  <img
                    src={m.poster}
                    alt={m.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                </div>
              )}
              
              {/* Info */}
              <div className="flex-1 py-2">
                <h3 className="font-semibold text-white group-hover:text-purple-300 transition-colors line-clamp-2">
                  {m.name}
                </h3>
                {m.releaseInfo && <p className="text-sm text-purple-300/60 mt-1">{m.releaseInfo}</p>}
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Empty State */}
      {data && data.length === 0 && !loading && (
        <div className="text-center py-12">
          <p className="text-purple-300/60">Không tìm thấy kết quả</p>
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
  const contentRef = useRef<HTMLDivElement>(null)

  // Get all categories
  const categories = addons.flatMap((addon) =>
    (addon.manifest.catalogs ?? [])
      .filter((c) => (search ? isSearchable(c) : isBrowsable(c)))
      .map((catalog) => ({
        id: catalog.id,
        name: catalog.name ?? catalog.id,
        addon: addon.manifest.name,
      }))
  )

  const uniqueCategories = Array.from(
    new Map(categories.map((c) => [c.id, c])).values()
  )

  // Filter rows by selected category
  const rows = addons
    .flatMap((addon) =>
      (addon.manifest.catalogs ?? [])
        .filter((c) => {
          if (search && !isSearchable(c)) return false
          if (!search && !isBrowsable(c)) return false
          if (selectedCategory && c.id !== selectedCategory) return false
          return true
        })
        .map((catalog) => ({ addon, catalog }))
    )

  // Auto-scroll to top on search
  useEffect(() => {
    if (search && topRef.current) {
      topRef.current.scrollIntoView({ behavior: 'smooth' })
      setSelectedCategory(null) // Reset category filter on new search
    }
  }, [search])

  // Track scroll position for "scroll to top" button
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 300)
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (input.trim()) {
      setSearch(input.trim())
    }
  }

  const handleClearSearch = () => {
    setInput('')
    setSearch('')
    setSelectedCategory(null)
  }

  if (!addons.length) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="rounded-lg border border-purple-500/30 bg-slate-800/50 p-8 text-center max-w-md">
          <div className="text-5xl mb-4">🎬</div>
          <h1 className="text-2xl font-bold text-white">Chưa có add-on nào</h1>
          <p className="mt-3 text-purple-200/60">
            Cài ít nhất một add-on để có danh mục phim và nguồn phát.
          </p>
          <Link
            to="/addons"
            className="mt-6 inline-block rounded bg-gradient-to-r from-purple-500 to-pink-500 px-8 py-3 font-medium text-white hover:shadow-lg hover:shadow-purple-500/50 transition-all"
          >
            Cài đặt add-ons
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div ref={topRef} className="pb-20">
      {/* Sticky Header */}
      <div className="sticky top-16 z-40 bg-gradient-to-b from-slate-900 via-slate-900/95 to-transparent backdrop-blur-sm py-4 mb-8 border-b border-purple-500/20">
        {/* Search Form */}
        <form
          className="flex flex-col gap-3 mb-4"
          onSubmit={handleSearch}
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="🔍 Tìm phim hoặc series…"
              className="flex-1 rounded-lg border border-purple-500/30 bg-slate-700/50 px-4 py-2.5 outline-none focus:border-purple-500 focus:bg-slate-700 text-white placeholder-purple-200/40 text-sm transition-all"
            />
            <div className="flex gap-2">
              <button
                className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 text-white font-medium hover:shadow-lg hover:shadow-purple-500/50 transition-all text-sm"
              >
                Tìm kiếm
              </button>
              {search && (
                <button
                  type="button"
                  className="px-4 py-2.5 rounded-lg border border-purple-500/30 text-purple-200/60 hover:text-purple-200 hover:border-purple-500/60 transition-all text-sm"
                  onClick={handleClearSearch}
                >
                  ✕ Xóa
                </button>
              )}
            </div>
          </div>

          {/* Category and View Mode Controls */}
          {!search && (
            <div className="flex gap-2 items-center justify-between">
              {/* Category Filter */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowCategoryFilter(!showCategoryFilter)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border border-purple-500/30 hover:border-purple-500/50 bg-slate-700/30 text-purple-200/80 hover:text-purple-200 transition-all text-sm"
                >
                  <Sliders size={16} />
                  Danh mục
                  {selectedCategory && (
                    <span className="ml-1 inline-block w-2 h-2 bg-purple-500 rounded-full"></span>
                  )}
                </button>

                {/* Category Dropdown */}
                {showCategoryFilter && (
                  <div className="absolute top-full left-0 mt-2 w-56 bg-slate-800 border border-purple-500/30 rounded-lg shadow-lg z-50 max-h-64 overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(null)
                        setShowCategoryFilter(false)
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-purple-500/20 text-white text-sm font-medium border-b border-purple-500/20"
                    >
                      Tất cả danh mục
                    </button>
                    {uniqueCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setSelectedCategory(cat.id)
                          setShowCategoryFilter(false)
                        }}
                        className={`w-full text-left px-4 py-2 hover:bg-purple-500/20 transition-colors text-sm flex items-center justify-between ${
                          selectedCategory === cat.id
                            ? 'bg-purple-500/30 text-purple-300'
                            : 'text-purple-200/70'
                        }`}
                      >
                        {cat.name}
                        {selectedCategory === cat.id && (
                          <span className="text-purple-400">✓</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* View Mode Toggle */}
              <div className="flex gap-1 bg-slate-700/30 p-1 rounded-lg border border-purple-500/30">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-2 rounded transition-all ${
                    viewMode === 'grid'
                      ? 'bg-purple-500/40 text-purple-300'
                      : 'text-purple-200/60 hover:text-purple-200'
                  }`}
                  title="Grid view"
                >
                  <Grid3x3 size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`p-2 rounded transition-all ${
                    viewMode === 'list'
                      ? 'bg-purple-500/40 text-purple-300'
                      : 'text-purple-200/60 hover:text-purple-200'
                  }`}
                  title="List view"
                >
                  <List size={18} />
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Search Results Info */}
        {search && (
          <div className="text-sm text-purple-300/70">
            Kết quả tìm kiếm: <span className="font-semibold text-purple-300">"{search}"</span>
            ({rows.length} kết quả)
          </div>
        )}
      </div>

      {/* Content */}
      <div ref={contentRef} className="max-w-7xl mx-auto px-4">
        {rows.length > 0 ? (
          rows.map(({ addon, catalog }) => (
            <CategorySection
              key={`${addon.manifest.id}/${catalog.type}/${catalog.id}`}
              addon={addon}
              catalog={catalog}
              search={search}
              viewMode={viewMode}
            />
          ))
        ) : (
          <div className="text-center py-16">
            <div className="text-5xl mb-4">🎭</div>
            <p className="text-lg text-purple-300/60">
              {search ? `Không tìm thấy "${search}"` : 'Không có danh mục nào'}
            </p>
            {search && (
              <button
                onClick={handleClearSearch}
                className="mt-4 px-6 py-2 rounded-lg bg-purple-500/20 text-purple-300 hover:bg-purple-500/30 transition-all text-sm"
              >
                Xóa tìm kiếm
              </button>
            )}
          </div>
        )}
      </div>

      {/* Scroll to Top Button */}
      {showScrollTop && (
        <button
          onClick={scrollToTop}
          className="fixed bottom-6 right-6 z-50 bg-gradient-to-r from-purple-500 to-pink-500 text-white p-3 rounded-full shadow-lg shadow-purple-500/50 hover:scale-110 active:scale-95 transition-transform duration-200 flex items-center justify-center group"
          title="Lên trên cùng"
          aria-label="Scroll to top"
        >
          <ChevronUp
            size={24}
            className="group-hover:animate-bounce"
          />
        </button>
      )}
    </div>
  )
}
