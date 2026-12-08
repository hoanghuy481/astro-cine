import { NavLink, Route, Routes } from 'react-router-dom'
import HomeImproved from './pages/HomeImproved'
import Detail from './pages/Detail'
import Addons from './pages/Addons'
import History from './pages/History'
import { Menu, X } from 'lucide-react'
import { useState } from 'react'

const link = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-4 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-purple-500/15 text-purple-300' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`

export default function App() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div className="min-h-screen bg-[#0b0c12]">
      <header className="sticky top-0 z-50 border-b border-white/5 bg-[#0d0e16]/95 backdrop-blur-xl">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            <NavLink to="/" className="flex shrink-0 items-center gap-3 transition-opacity hover:opacity-80">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 text-lg font-bold text-white">
                🎬
              </div>
              <span className="bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-xl font-bold tracking-tight text-transparent">
                Astro Cine
              </span>
            </NavLink>
            <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 sm:flex">
              <NavLink to="/" end className={link}>🎥 Khám phá</NavLink>
              <NavLink to="/history" className={link}>⏱️ Lịch sử</NavLink>
              <NavLink to="/addons" className={link}>⚙️ Add-on</NavLink>
            </nav>
            <button type="button" aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'} aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="rounded-lg p-2 text-slate-200 hover:bg-white/10 sm:hidden">
              {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
          {mobileMenuOpen && (
            <nav aria-label="Điều hướng di động" className="flex flex-col gap-1 border-t border-white/10 py-3 sm:hidden">
              <NavLink to="/" end onClick={() => setMobileMenuOpen(false)} className={link}>🎥 Khám phá</NavLink>
              <NavLink to="/history" onClick={() => setMobileMenuOpen(false)} className={link}>⏱️ Lịch sử</NavLink>
              <NavLink to="/addons" onClick={() => setMobileMenuOpen(false)} className={link}>⚙️ Add-on</NavLink>
            </nav>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 pb-16 pt-6 sm:px-8">
        <Routes>
          <Route path="/" element={<HomeImproved />} />
          <Route path="/title/:type/:id" element={<Detail />} />
          <Route path="/history" element={<History />} />
          <Route path="/addons" element={<Addons />} />
        </Routes>
      </main>
    </div>
  )
}
