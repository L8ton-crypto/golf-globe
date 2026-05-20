'use client';

import { useState } from 'react';
import {
  CourseType,
  courseTypeLabels,
  courseTypeColors,
} from '@/data/courses';
import type { DisplayCourse } from '@/data/discovered';
import { Filter, Search, Trophy, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';

export type ChampionshipFilter =
  | 'open'
  | 'usOpen'
  | 'masters'
  | 'pga'
  | 'ryderCup'
  | 'solheimCup'
  | 'presidentsCup';

const championshipLabels: Record<ChampionshipFilter, string> = {
  open: 'The Open',
  usOpen: 'US Open',
  masters: 'Masters',
  pga: 'PGA',
  ryderCup: 'Ryder Cup',
  solheimCup: 'Solheim Cup',
  presidentsCup: 'Presidents Cup',
};

interface ControlsProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchResults: DisplayCourse[];
  onSearchResultSelect: (course: DisplayCourse) => void;

  activeTypes: Set<CourseType>;
  onTypeToggle: (t: CourseType) => void;

  activeChampionships: Set<ChampionshipFilter>;
  onChampionshipToggle: (c: ChampionshipFilter) => void;

  countries: string[];
  activeCountry: string | null;
  onCountryChange: (country: string | null) => void;

  totalCount: number;
  filteredCount: number;

  onResetView: () => void;
}

const allTypes: CourseType[] = [
  'links',
  'parkland',
  'heathland',
  'desert',
  'resort',
  'coastal',
  'sandbelt',
];

const allChampionships: ChampionshipFilter[] = [
  'open',
  'usOpen',
  'masters',
  'pga',
  'ryderCup',
  'solheimCup',
  'presidentsCup',
];

export default function Controls(props: ControlsProps) {
  const {
    searchQuery,
    onSearchChange,
    searchResults,
    onSearchResultSelect,
    activeTypes,
    onTypeToggle,
    activeChampionships,
    onChampionshipToggle,
    countries,
    activeCountry,
    onCountryChange,
    totalCount,
    filteredCount,
    onResetView,
  } = props;

  const [open, setOpen] = useState(true);

  return (
    <div className="fixed top-4 right-4 z-30 w-72 max-w-[calc(100vw-2rem)]">
      <div className="bg-black/70 backdrop-blur-xl border border-white/10 rounded-xl overflow-hidden">
        {/* Header */}
        <button
          className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-white/5 transition-colors"
          onClick={() => setOpen((o) => !o)}
        >
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-emerald-400" />
            <div className="text-left">
              <div className="text-sm font-semibold text-white">Filters</div>
              <div className="text-[10px] text-white/50">
                {filteredCount} of {totalCount} courses
              </div>
            </div>
          </div>
          {open ? (
            <ChevronUp className="w-4 h-4 text-white/60" />
          ) : (
            <ChevronDown className="w-4 h-4 text-white/60" />
          )}
        </button>

        {open && (
          <div className="border-t border-white/10 p-3 space-y-4 max-h-[calc(100vh-8rem)] overflow-y-auto">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/40" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search courses..."
                className="w-full pl-8 pr-2.5 py-1.5 bg-white/5 border border-white/10 rounded-lg
                         text-sm text-white placeholder-white/40 focus:outline-none focus:border-emerald-400/50"
              />
              {searchQuery && searchResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-black/95 border border-white/10 rounded-lg
                              max-h-60 overflow-y-auto z-20">
                  {searchResults.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => onSearchResultSelect(c)}
                      className="w-full text-left px-3 py-2 hover:bg-white/10 transition-colors border-b border-white/5 last:border-b-0"
                    >
                      <div className="text-sm text-white truncate">{c.name}</div>
                      <div className="text-[11px] text-white/50">
                        {c.kind === 'curated' ? c.country : c.addrCountry ?? 'OSM'}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Course types */}
            <div>
              <div className="text-[10px] uppercase tracking-wider text-white/40 mb-1.5 font-medium">
                Course type
              </div>
              <div className="flex flex-wrap gap-1">
                {allTypes.map((t) => {
                  const active = activeTypes.has(t);
                  return (
                    <button
                      key={t}
                      onClick={() => onTypeToggle(t)}
                      className={`
                        px-2 py-1 rounded-md text-[11px] font-medium transition-all
                        flex items-center gap-1.5
                        ${active
                          ? 'text-white'
                          : 'text-white/40 bg-white/5 hover:bg-white/10'}
                      `}
                      style={
                        active
                          ? { backgroundColor: `${courseTypeColors[t]}99`, borderColor: courseTypeColors[t] }
                          : undefined
                      }
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: courseTypeColors[t] }}
                      />
                      {courseTypeLabels[t]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Championship filter */}
            <div>
              <div className="text-[10px] uppercase tracking-wider text-white/40 mb-1.5 font-medium flex items-center gap-1">
                <Trophy className="w-3 h-3" />
                Championship host
              </div>
              <div className="flex flex-wrap gap-1">
                {allChampionships.map((ch) => {
                  const active = activeChampionships.has(ch);
                  return (
                    <button
                      key={ch}
                      onClick={() => onChampionshipToggle(ch)}
                      className={`
                        px-2 py-1 rounded-md text-[11px] font-medium transition-all
                        ${active
                          ? 'bg-yellow-500/30 text-yellow-200 border border-yellow-500/50'
                          : 'text-white/40 bg-white/5 border border-transparent hover:bg-white/10'}
                      `}
                    >
                      {championshipLabels[ch]}
                    </button>
                  );
                })}
              </div>
              {activeChampionships.size > 0 && (
                <div className="text-[10px] text-white/40 mt-1.5">
                  Showing courses that have hosted any selected event
                </div>
              )}
            </div>

            {/* Country */}
            <div>
              <div className="text-[10px] uppercase tracking-wider text-white/40 mb-1.5 font-medium">
                Country
              </div>
              <select
                value={activeCountry ?? ''}
                onChange={(e) => onCountryChange(e.target.value || null)}
                className="w-full px-2.5 py-1.5 bg-white/5 border border-white/10 rounded-lg
                         text-sm text-white focus:outline-none focus:border-emerald-400/50"
              >
                <option value="">All countries</option>
                {countries.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Reset */}
            <button
              onClick={onResetView}
              className="w-full px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10
                       text-white/80 text-sm font-medium transition-colors
                       flex items-center justify-center gap-1.5 border border-white/10"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset view
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
