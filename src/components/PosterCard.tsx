import { Link } from 'react-router-dom'
import type { Preview } from '../lib/stremio'

export default function PosterCard({ item }: { item: Preview }) {
  return (
    <Link to={`/title/${item.type}/${encodeURIComponent(item.id)}`} className="group">
      <div className="aspect-[2/3] overflow-hidden rounded-lg border border-purple-500/20 bg-slate-700/30 hover:border-purple-500 hover:shadow-lg hover:shadow-purple-500/30 transition-all duration-300">
        {item.poster ? (
          <img src={item.poster} alt={item.name} loading="lazy" className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300" />
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-slate-700/30 text-purple-200/60 text-sm text-center p-2">
            {item.name}
          </div>
        )}
      </div>
      <div className="mt-2 min-h-10">
        <p className="line-clamp-2 text-sm font-medium text-white group-hover:text-purple-300 transition-colors">{item.name}</p>
        {item.releaseInfo && <p className="text-xs text-purple-200/60 mt-1">{item.releaseInfo}</p>}
      </div>
    </Link>
  )
}
