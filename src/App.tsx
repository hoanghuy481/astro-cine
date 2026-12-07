import { NavLink, Route, Routes } from 'react-router-dom'
import HomeImproved from './pages/HomeImproved'
import Detail from './pages/Detail'
import Addons from './pages/Addons'
import History from './pages/History'
import { Menu, X } from 'lucide-react'
import { useState } from 'react'

const link = ({ isActive }: { isActive: boolean }) =>
  `rounded px-3 py-1.5 text-sm font-medium transition-all ${isActive ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white shadow-lg shadow-purple-500/50' : 'text-purple-200 hover:text-purple-100 hover:bg-purple-900/30'}`

export default function App() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-purple-900">
      <div className="w-full">
        {/* Header */}
        <header className="sticky top-0 z-50 border-b border-purple-500/20 bg-gradient-to-r from-slate-900/95 to-purple-900/95 backdrop-blur-sm">
          <div className="mx-auto max-w-7xl px-4">
            <div className="flex items-center justify-between gap-4 py-4">
              {/* Logo */}
              <NavLink to="/" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white font-bold text-lg">
                  🎬
                </div>
                <span className="bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-2xl font-bold tracking-tight text-transparent hidden sm:inline">
                  Astro Cine
                </span>
              </NavLink>

              {/* Desktop Navigation */}
              <nav className="hidden sm:flex gap-2">
                <NavLink to="/" end className={link}>
                  🎥 Khám phá
                </NavLink>
                <NavLink to="/history" className={link}>
                  ⏱️ Lịch sử
                </NavLink>
                <NavLink to="/addons" className={link}>
                  ⚙️ Add-on
                </NavLink>
              </nav>

              {/* Mobile Menu Button */}
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="sm:hidden p-2 hover:bg-purple-500/20 rounded-lg transition-colors"
              >
                {mobileMenuOpen ? (
                  <X size={24} className="text-purple-200" />
                ) : (
                  <Menu size={24} className="text-purple-200" />
                )}
              </button>
            </div>

            {/* Mobile Navigation */}
            {mobileMenuOpen && (
              <nav className="sm:hidden border-t border-purple-500/20 py-3 space-y-2 pb-4">
                <NavLink
                  to="/"
                  end
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `block px-3 py-2 rounded transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white'
                        : 'text-purple-200 hover:bg-purple-900/30'
                    }`
                  }
                >
                  🎥 Khám phá
                </NavLink>
                <NavLink
                  to="/history"
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `block px-3 py-2 rounded transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white'
                        : 'text-purple-200 hover:bg-purple-900/30'
                    }`
                  }
                >
                  ⏱️ Lịch sử
                </NavLink>
                <NavLink
                  to="/addons"
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `block px-3 py-2 rounded transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white'
                        : 'text-purple-200 hover:bg-purple-900/30'
                    }`
                  }
                >
                  ⚙️ Add-on
                </NavLink>
              </nav>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto max-w-7xl px-4 pb-16 pt-6">
          <Routes>
            <Route path="/" element={<HomeImproved />} />
            <Route path="/title/:type/:id" element={<Detail />} />
            <Route path="/history" element={<History />} />
            <Route path="/addons" element={<Addons />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

