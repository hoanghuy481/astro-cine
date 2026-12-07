import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import PosterCard from '../components/PosterCard'
import { useAddons, useAsync } from '../lib/store'
import { fetchCatalog, isBrowsable, isSearchable, type Addon, type Catalog } from '../lib/stremio'

function CategorySection({ addon, catalog, search }: { addon: Addon; catalog: Catalog; search: string }) {
  const { data, loading, error } = useAsync(() => fetchCatalog(addon, catalog, search || undefined), [addon, catalog, search])
  if (!loading && !error && !data?.length) return null
  return (
    <section className="mb-12">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-white">{catalog.name ?? catalog.id}</h2>
        <p className="text-xs text-purple-300/60 mt-1">từ {addon.manifest.name}</p>
      </div>
      {loading && <p className="text-sm text-purple-300/60">Đang tải…</p>}
      {error && <p className="text-sm text-red-400">Không tải được danh mục này.</p>}
      {data && data.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {data.map((m) => (
            <PosterCard key={m.id} item={m} />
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
  const topRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  const rows = addons.flatMap((addon) =>
    (addon.manifest.catalogs ?? [])
      .filter((c) => (search ? isSearchable(c) : isBrowsable(c)))
      .map((catalog) => ({ addon, catalog })),
  )

  useEffect(() => {
    if (search && topRef.current) {
      topRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [search])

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

  if (!addons.length)
    return (
      <div className="rounded-lg border border-purple-500/30 bg-slate-800/50 p-8 text-center">
        <h1 className="text-xl font-semibold text-white">Chưa có add-on nào</h1>
        <p className="mt-2 text-purple-200/60">Cài ít nhất một add-on để có danh mục phim và nguồn phát.</p>
        <Link to="/addons" className="mt-4 inline-block rounded bg-gradient-to-r from-purple-500 to-pink-500 px-6 py-2 font-medium text-white hover:shadow-lg hover:shadow-purple-500/50 transition-all">
          Cài add-on
        </Link>
      </div>
    )

  return (
    <div ref={topRef}>
      {/* Sticky Search Bar */}
      <div className="sticky top-16 z-40 bg-gradient-to-b from-slate-800 via-slate-800/95 to-transparent backdrop-blur-sm py-3 mb-6 border-b border-purple-500/20">
        <form
          className="flex flex-col sm:flex-row gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (input.trim()) {
              setSearch(input.trim())
            }
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tìm phim hoặc series…"
            className="flex-1 rounded border border-purple-500/30 bg-slate-700/50 px-3 sm:px-4 py-2 outline-none focus:border-purple-500 focus:bg-slate-700 text-white placeholder-purple-200/40 text-sm sm:text-base transition-colors"
          />
          <div className="flex gap-2">
            <button className="flex-1 sm:flex-none rounded bg-gradient-to-r from-purple-500 to-pink-500 px-3 sm:px-4 py-2 font-medium text-white hover:shadow-lg hover:shadow-purple-500/50 transition-all text-sm sm:text-base">
              Tìm
            </button>
            {search && (
              <button
                type="button"
                className="flex-1 sm:flex-none rounded px-3 py-2 text-purple-200/60 hover:text-purple-200 transition-colors text-sm sm:text-base"
                onClick={() => {
                  setInput('')
                  setSearch('')
                }}
              >
                ✕
              </button>
            )}
          </div>
        </form>
      </div>

      <div ref={contentRef}>
        {search && (
          <div className="mb-6 rounded-lg border border-purple-500/30 bg-slate-800/50 px-3 sm:px-4 py-3">
            <p className="text-xs sm:text-sm text-purple-200/80">
              Kết quả tìm kiếm cho <span className="font-semibold">"{search}"</span>
            </p>
          </div>
        )}

        {rows.length > 0 ? (
          rows.map(({ addon, catalog }) => (
            <CategorySection
              key={`${addon.manifest.id}/${catalog.type}/${catalog.id}`}
              addon={addon}
              catalog={catalog}
              search={search}
            />
          ))
        ) : (
          <p className="text-purple-200/60">Không có add-on nào cung cấp danh mục để hiển thị.</p>
        )}
      </div>

      {/* Scroll to Top Button */}
      {showScrollTop && (
        <button
          onClick={scrollToTop}
          className="fixed bottom-6 right-6 z-50 bg-gradient-to-r from-purple-500 to-pink-500 text-white p-3 rounded-full shadow-lg shadow-purple-500/50 hover:scale-110 transition-transform duration-200 flex items-center justify-center"
          title="Lên trên cùng"
        >
          <span className="text-lg">↑</span>
        </button>
      )}
    </div>
  )
}
