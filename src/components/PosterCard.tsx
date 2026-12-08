import { Link } from 'react-router-dom'
import { Play } from 'lucide-react'
import type { Preview } from '../lib/stremio'

export default function PosterCard({ item }: { item: Preview }) {
  return (
    <Link to={`/title/${item.type}/${encodeURIComponent(item.id)}`} className="group block min-w-0">
      <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-[#20212b] ring-1 ring-white/5 transition-all duration-300 group-hover:ring-purple-400/50">
        {item.poster ? (
          <img src={item.poster} alt={item.name} loading="lazy" className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300" />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-2 text-center text-sm text-slate-400">
            {item.name}
            <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-purple-600 to-pink-600 text-white"><Play size={20} fill="currentColor" /></span>
            </div>
          </div>
        )}
      </div>
      <div className="mt-2 min-h-10">
        <p className="line-clamp-2 text-sm font-semibold text-slate-100 transition-colors group-hover:text-purple-300">{item.name}</p>
        {item.releaseInfo && <p className="mt-1 text-xs text-slate-400">{item.releaseInfo}</p>}
      </div>
    </Link>
  )
}
