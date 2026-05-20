'use client';

import { useEffect, useRef, useState } from 'react';
import { GolfCourse, courseTypeColors, courseTypeLabels } from '@/data/courses';
import type { DisplayCourse, DiscoveredCourse } from '@/data/discovered';
import { Flag, MapPin, Ruler, CalendarDays, User2, Trophy, ExternalLink, X, Search } from 'lucide-react';

interface CoursePanelProps {
  course: DisplayCourse | null;
  onClose: () => void;
}

const greenFeeLabel: Record<NonNullable<GolfCourse['greenFee']>, string> = {
  private: 'Private (members & guests only)',
  low: '£ Budget-friendly',
  mid: '££ Mid-market',
  high: '£££ Premium',
  extreme: '££££ Bucket-list pricing',
};

function formatYearRange(years: number[]): string {
  if (years.length === 0) return '';
  if (years.length === 1) return `${years[0]}`;
  const first = years[0];
  const last = years[years.length - 1];
  return `${first}–${last} (${years.length} times)`;
}

export default function CoursePanel({ course, onClose }: CoursePanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement;
        if (target.closest('.mapboxgl-canvas')) return;
        onClose();
      }
    };
    if (course) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [course, onClose]);

  // Image loading
  useEffect(() => {
    if (!course) {
      setImageUrl(null);
      setImageError(false);
      return;
    }
    setImageLoading(true);
    setImageError(false);
    setImageUrl(null);

    if (course.kind === 'curated' && course.imageUrl && course.imageUrl.startsWith('http')) {
      setImageUrl(course.imageUrl);
      setImageLoading(false);
      return;
    }

    // For curated, use Wikipedia article title from wikiUrl.
    // For discovered, just search Wikipedia by course name.
    const title =
      course.kind === 'curated'
        ? course.wikiUrl.split('/wiki/').pop() || course.name
        : course.name;

    fetch(`/api/wiki-image?title=${encodeURIComponent(title)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.imageUrl) setImageUrl(data.imageUrl);
        else setImageError(true);
      })
      .catch(() => setImageError(true))
      .finally(() => setImageLoading(false));
  }, [course]);

  return (
    <>
      {course && (
        <div
          className="fixed inset-0 z-40 bg-black/30 md:bg-transparent"
          onClick={onClose}
        />
      )}

      <div
        ref={panelRef}
        className={`
          fixed z-50 bg-black/85 backdrop-blur-xl border-white/10 overflow-y-auto
          transition-transform duration-300 ease-in-out
          inset-x-0 bottom-0 max-h-[75vh] rounded-t-2xl border-t
          md:inset-x-auto md:inset-y-0 md:right-0 md:left-auto md:bottom-auto
          md:w-[420px] md:max-h-full md:rounded-none md:border-t-0 md:border-l
          ${
            course
              ? 'translate-y-0 md:translate-x-0 md:translate-y-0'
              : 'translate-y-full md:translate-y-0 md:translate-x-full'
          }
        `}
      >
        {course && (
          <>
            <div className="md:hidden flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 bg-white/30 rounded-full" />
            </div>

            <button
              onClick={onClose}
              className="absolute top-3 right-3 md:top-4 md:right-4 w-8 h-8 flex items-center justify-center
                       text-white/70 hover:text-white hover:bg-white/10 rounded-full
                       transition-colors z-10"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="p-4 md:p-6">
              {/* Image */}
              <div className="relative w-full h-44 md:h-52 mb-4 rounded-lg overflow-hidden bg-gradient-to-br from-green-900/40 to-emerald-950">
                {imageLoading ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="w-6 h-6 border-2 border-white/30 border-t-white/80 rounded-full animate-spin" />
                  </div>
                ) : imageError || !imageUrl ? (
                  <div className="w-full h-full flex flex-col items-center justify-center text-white/40 text-sm gap-2">
                    <Flag className="w-8 h-8" />
                    <span>No image available</span>
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageUrl}
                    alt={course.name}
                    className="w-full h-full object-cover"
                    onError={() => setImageError(true)}
                  />
                )}
              </div>

              {course.kind === 'curated' ? (
                <CuratedBody course={course} />
              ) : (
                <DiscoveredBody course={course} />
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}

function CuratedBody({ course }: { course: GolfCourse }) {
  const championshipRows: { label: string; years: number[]; color: string }[] = [
    { label: 'The Open', years: course.championships.open ?? [], color: '#FBBF24' },
    { label: 'US Open', years: course.championships.usOpen ?? [], color: '#3B82F6' },
    { label: 'Masters', years: course.championships.masters ?? [], color: '#16A34A' },
    { label: 'PGA Championship', years: course.championships.pga ?? [], color: '#A855F7' },
    { label: 'Ryder Cup', years: course.championships.ryderCup ?? [], color: '#EF4444' },
    { label: 'Solheim Cup', years: course.championships.solheimCup ?? [], color: '#EC4899' },
    { label: 'Presidents Cup', years: course.championships.presidentsCup ?? [], color: '#06B6D4' },
  ].filter((r) => r.years.length > 0);

  return (
    <>
      <h2 className="text-xl md:text-2xl font-bold text-white mb-2 pr-8 leading-tight">
        {course.name}
      </h2>

      <div className="flex items-center gap-1.5 text-white/60 text-sm mb-3">
        <MapPin className="w-3.5 h-3.5" />
        <span>
          {course.region}, {course.country}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-4">
        <span
          className="px-2.5 py-0.5 rounded-full text-xs font-medium text-white"
          style={{ backgroundColor: courseTypeColors[course.type] }}
        >
          {courseTypeLabels[course.type]}
        </span>
        {course.worldRank !== undefined && course.worldRank <= 100 && (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-500/20 text-yellow-300 border border-yellow-500/40">
            Top 100 · #{course.worldRank}
          </span>
        )}
        {course.greenFee === 'private' && (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-white/10 text-white/80 border border-white/20">
            Private
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-white/5 rounded-lg p-2.5 border border-white/10">
          <div className="text-[10px] uppercase tracking-wider text-white/40 mb-0.5">Holes</div>
          <div className="text-lg font-bold text-white">{course.holes}</div>
        </div>
        <div className="bg-white/5 rounded-lg p-2.5 border border-white/10">
          <div className="text-[10px] uppercase tracking-wider text-white/40 mb-0.5">Par</div>
          <div className="text-lg font-bold text-white">{course.par}</div>
        </div>
        <div className="bg-white/5 rounded-lg p-2.5 border border-white/10">
          <div className="text-[10px] uppercase tracking-wider text-white/40 mb-0.5">Yards</div>
          <div className="text-lg font-bold text-white">{course.yards.toLocaleString()}</div>
        </div>
      </div>

      <div className="space-y-2 mb-4 text-sm">
        <div className="flex items-start gap-2">
          <User2 className="w-4 h-4 text-white/40 mt-0.5 shrink-0" />
          <div>
            <div className="text-white/40 text-xs">Designer</div>
            <div className="text-white/90">{course.designer}</div>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <CalendarDays className="w-4 h-4 text-white/40 mt-0.5 shrink-0" />
          <div>
            <div className="text-white/40 text-xs">Opened</div>
            <div className="text-white/90">{course.yearOpened}</div>
          </div>
        </div>
        {course.greenFee && course.greenFee !== 'private' && (
          <div className="flex items-start gap-2">
            <Ruler className="w-4 h-4 text-white/40 mt-0.5 shrink-0" />
            <div>
              <div className="text-white/40 text-xs">Green fee</div>
              <div className="text-white/90">{greenFeeLabel[course.greenFee]}</div>
            </div>
          </div>
        )}
      </div>

      <p className="text-white/90 text-sm mb-2 leading-relaxed">{course.shortDescription}</p>
      <p className="text-white/60 text-sm mb-4 leading-relaxed">{course.longDescription}</p>

      {championshipRows.length > 0 && (
        <div className="mb-4 bg-white/5 rounded-lg p-3 border border-white/10">
          <div className="flex items-center gap-1.5 mb-2">
            <Trophy className="w-4 h-4 text-yellow-400" />
            <div className="text-white/80 text-sm font-semibold">Championship history</div>
          </div>
          <div className="space-y-1.5">
            {championshipRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <div
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: row.color }}
                  />
                  <span className="text-white/80">{row.label}</span>
                </div>
                <span className="text-white/60">{formatYearRange(row.years)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <a
        href={course.wikiUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg
                 bg-white/10 hover:bg-white/20 text-white text-sm font-medium
                 transition-colors border border-white/20"
      >
        Read on Wikipedia
        <ExternalLink className="w-3.5 h-3.5" />
      </a>

      <div className="mt-4 pt-3 border-t border-white/10">
        <div className="text-white/40 text-xs mb-1">Prestige</div>
        <div className="flex gap-0.5">
          {[1, 2, 3, 4, 5].map((star) => (
            <span
              key={star}
              className={`text-sm ${star <= course.prestige ? 'text-yellow-400' : 'text-white/20'}`}
            >
              ★
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

function DiscoveredBody({ course }: { course: DiscoveredCourse }) {
  const wikipediaSearch = `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(course.name)}`;
  const googleSearch = `https://www.google.com/search?q=${encodeURIComponent(course.name + ' golf course')}`;
  const location = [course.addrCity, course.addrCountry].filter(Boolean).join(', ');

  return (
    <>
      <h2 className="text-xl md:text-2xl font-bold text-white mb-2 pr-8 leading-tight">
        {course.name}
      </h2>

      {location && (
        <div className="flex items-center gap-1.5 text-white/60 text-sm mb-3">
          <MapPin className="w-3.5 h-3.5" />
          <span>{location}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 mb-4">
        <span
          className="px-2.5 py-0.5 rounded-full text-xs font-medium text-white"
          style={{ backgroundColor: courseTypeColors[course.type] }}
        >
          {courseTypeLabels[course.type]}
        </span>
        <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-white/5 text-white/60 border border-white/10">
          Discovered via OSM
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-white/5 rounded-lg p-2.5 border border-white/10">
          <div className="text-[10px] uppercase tracking-wider text-white/40 mb-0.5">Holes</div>
          <div className="text-lg font-bold text-white">{course.holes}</div>
        </div>
        <div className="bg-white/5 rounded-lg p-2.5 border border-white/10">
          <div className="text-[10px] uppercase tracking-wider text-white/40 mb-0.5">Par</div>
          <div className="text-lg font-bold text-white">{course.par ?? '—'}</div>
        </div>
        <div className="bg-white/5 rounded-lg p-2.5 border border-white/10">
          <div className="text-[10px] uppercase tracking-wider text-white/40 mb-0.5">Operator</div>
          <div className="text-xs font-medium text-white truncate" title={course.operator ?? ''}>
            {course.operator ?? '—'}
          </div>
        </div>
      </div>

      <p className="text-white/60 text-sm mb-4 leading-relaxed">
        Limited info available — this course was discovered automatically from OpenStreetMap.
        Use the links below to find more details.
      </p>

      <div className="flex flex-wrap gap-2">
        {course.website && (
          <a
            href={course.website}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg
                     bg-emerald-600/30 hover:bg-emerald-600/50 text-white text-sm font-medium
                     transition-colors border border-emerald-500/40"
          >
            Course website
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
        <a
          href={wikipediaSearch}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg
                   bg-white/10 hover:bg-white/20 text-white text-sm font-medium
                   transition-colors border border-white/20"
        >
          <Search className="w-3.5 h-3.5" />
          Wikipedia
        </a>
        <a
          href={googleSearch}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg
                   bg-white/10 hover:bg-white/20 text-white text-sm font-medium
                   transition-colors border border-white/20"
        >
          <Search className="w-3.5 h-3.5" />
          Google
        </a>
      </div>

      <div className="mt-4 pt-3 border-t border-white/10 text-[10px] text-white/30">
        Data: © OpenStreetMap contributors (ODbL)
      </div>
    </>
  );
}
