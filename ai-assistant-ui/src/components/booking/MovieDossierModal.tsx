'use client'

import { Clock, Star, Ticket, X } from 'lucide-react'
import type { Movie } from '@/services'
import { Modal } from '@/components/ui/Modal'
import { youTubeEmbedUrl } from '@/lib/youtube'

interface MovieDossierModalProps {
  movie: Movie
  onSelect: (showtime?: string) => void
  onClose: () => void
}

/** Trailer, critic scores and showtimes of one movie. */
export function MovieDossierModal({ movie, onSelect, onClose }: MovieDossierModalProps) {
  const trailerUrl = youTubeEmbedUrl(movie.trailerUrl)

  return (
    <Modal
      label={`Trailer and reviews of ${movie.title}`}
      onClose={onClose}
      overlayClassName="bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto"
      className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-purple-500/30 bg-[#121214] p-6 shadow-2xl space-y-4 my-8"
    >
        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-zinc-800 pb-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xl font-bold text-white tracking-tight">
                {movie.title}
              </h3>
              {movie.ageRating && (
                <span className="rounded bg-zinc-800 px-2 py-0.5 text-xs font-bold text-zinc-300 border border-zinc-700">
                  {movie.ageRating}
                </span>
              )}
              <span className="rounded-full bg-purple-500/20 border border-purple-500/30 px-2.5 py-0.5 text-xs font-semibold text-purple-300">
                Premiere: {movie.releaseDate || movie.year} · {movie.duration}
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              {[movie.director && `Directed by ${movie.director}`, movie.cast && `Starring ${movie.cast}`]
                .filter(Boolean)
                .join(' • ')}
            </p>
          </div>
          <button
            aria-label="Close"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Embedded YouTube Theatrical Trailer */}
        {trailerUrl ? (
          <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-zinc-800 shadow-xl bg-black">
            <iframe
              src={`${trailerUrl}?autoplay=0&rel=0&modestbranding=1`}
              title={`${movie.title} Trailer`}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="relative h-44 rounded-xl overflow-hidden border border-zinc-800">
            <img
              src={movie.posterUrl}
              alt={movie.title}
              className="w-full h-full object-cover opacity-60"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent flex items-end p-4">
              <p className="text-xs text-zinc-300 leading-relaxed line-clamp-2">
                {movie.synopsis}
              </p>
            </div>
          </div>
        )}

        {/* Tri-Gauge Ratings Card */}
        <div className="grid grid-cols-3 gap-3">
          {/* Rotten Tomatoes */}
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3 text-center">
            <span className="text-xl">🍅</span>
            <div className="text-lg font-extrabold text-white mt-0.5">
              {movie.rottenTomatoes != null ? `${movie.rottenTomatoes}%` : '—'}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
              {(movie.rottenTomatoes ?? 0) >= 90 ? 'Certified Fresh' : 'Tomatometer'}
            </div>
          </div>

          {/* Metacritic */}
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/20 p-3 text-center">
            <div className="mx-auto flex h-6 w-6 items-center justify-center rounded-md bg-indigo-600 text-[11px] font-bold text-white font-mono">
              M
            </div>
            <div className="text-lg font-extrabold text-white mt-0.5">
              {movie.metacritic != null ? `${movie.metacritic}/100` : '—'}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
              Metascore
            </div>
          </div>

          {/* IMDb */}
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-amber-400">
              <Star className="h-4 w-4 fill-amber-400" />
            </div>
            <div className="text-lg font-extrabold text-white mt-0.5">
              {movie.imdbRating ?? movie.rating}/10
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
              {movie.reviewsCount != null ? `${movie.reviewsCount} Reviews` : 'IMDb'}
            </div>
          </div>
        </div>

        {/* Critical Consensus Banner */}
        {movie.criticConsensus && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400">
              Critical Consensus
            </span>
            <p className="text-xs text-zinc-300 leading-relaxed font-medium">
              &ldquo;{movie.criticConsensus}&rdquo;
            </p>
          </div>
        )}

        {/* Featured Publication Critic Quote */}
        {movie.topCriticQuote && (
          <div className="rounded-xl border border-purple-500/20 bg-gradient-to-r from-purple-950/20 via-zinc-900/60 to-transparent p-3.5 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Featured Critic Spotlight
            </span>
            <blockquote className="text-xs text-purple-200 italic leading-relaxed">
              {movie.topCriticQuote}
            </blockquote>
          </div>
        )}

        {/* Select Showtime Pill Row inside Modal */}
        <div className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
            Choose Showtime & Book
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {(movie.showtimes
              ? movie.showtimes.split(',').map((s) => s.trim())
              : []
            ).map((time) => (
              <button
                key={time}
                onClick={() => {
                  onSelect(time)
                  onClose()
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-purple-600 text-xs font-mono font-semibold text-zinc-200 hover:text-white transition border border-zinc-700"
              >
                <Clock className="h-3 w-3" />
                {time}
              </button>
            ))}
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
          >
            Close
          </button>
          <button
            onClick={() => {
              onSelect()
              onClose()
            }}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-purple-600/30 hover:opacity-90 transition active:scale-95"
          >
            <Ticket className="h-4 w-4" />
            Select Movie & Choose Seats
          </button>
        </div>
    </Modal>
  )
}
