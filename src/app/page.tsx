'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  courses as curatedCourses,
  allCountries as curatedCountries,
  CourseType,
} from '@/data/courses';
import {
  DiscoveredCourse,
  DisplayCourse,
  fetchDiscoveredCourses,
} from '@/data/discovered';
import CoursePanel from '@/components/CoursePanel';
import Controls, { ChampionshipFilter } from '@/components/Controls';
import { Loader2 } from 'lucide-react';

const Globe = dynamic(() => import('@/components/Globe'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#050a06]">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
        <span className="text-white/50 text-sm">Loading globe...</span>
      </div>
    </div>
  ),
});

const allTypes: CourseType[] = [
  'links',
  'parkland',
  'heathland',
  'desert',
  'resort',
  'coastal',
  'sandbelt',
];

export default function Home() {
  const [selectedCourse, setSelectedCourse] = useState<DisplayCourse | null>(null);
  const [activeTypes, setActiveTypes] = useState<Set<CourseType>>(new Set(allTypes));
  const [activeChampionships, setActiveChampionships] = useState<Set<ChampionshipFilter>>(
    new Set()
  );
  const [activeCountry, setActiveCountry] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pointOfView, setPointOfView] = useState<
    { lat: number; lng: number; zoom: number } | undefined
  >(undefined);

  const [discovered, setDiscovered] = useState<DiscoveredCourse[]>([]);
  const [discoveredLoading, setDiscoveredLoading] = useState(true);

  // Load OSM-discovered courses on mount
  useEffect(() => {
    fetchDiscoveredCourses()
      .then(setDiscovered)
      .finally(() => setDiscoveredLoading(false));
  }, []);

  // Aggregate country list from both sources
  const allCountries = useMemo(() => {
    const set = new Set<string>(curatedCountries);
    for (const d of discovered) {
      if (d.addrCountry) set.add(d.addrCountry);
    }
    return Array.from(set).sort();
  }, [discovered]);

  // All courses, tagged with kind
  const allDisplayCourses: DisplayCourse[] = useMemo(() => {
    const cur: DisplayCourse[] = curatedCourses.map((c) => ({ kind: 'curated', ...c }));
    const dis: DisplayCourse[] = discovered.map((d) => ({ kind: 'discovered', ...d }));
    return [...cur, ...dis];
  }, [discovered]);

  // Filters applied
  const filteredCourses = useMemo(() => {
    const championshipFiltersActive = activeChampionships.size > 0;
    return allDisplayCourses.filter((c) => {
      if (!activeTypes.has(c.type)) return false;

      if (activeCountry) {
        const country = c.kind === 'curated' ? c.country : c.addrCountry;
        if (country !== activeCountry) return false;
      }

      if (championshipFiltersActive) {
        // Championship filters only ever match curated courses (discovered have no championship data).
        if (c.kind !== 'curated') return false;
        const hosted = Array.from(activeChampionships).some((ch) => {
          const years = c.championships[ch];
          return years && years.length > 0;
        });
        if (!hosted) return false;
      }
      return true;
    });
  }, [allDisplayCourses, activeTypes, activeCountry, activeChampionships]);

  // Search across both sources
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    const matches: DisplayCourse[] = [];
    for (const c of allDisplayCourses) {
      const country =
        c.kind === 'curated' ? c.country : c.addrCountry ?? '';
      const region = c.kind === 'curated' ? c.region : c.addrCity ?? '';
      if (
        c.name.toLowerCase().includes(q) ||
        country.toLowerCase().includes(q) ||
        region.toLowerCase().includes(q)
      ) {
        matches.push(c);
        if (matches.length >= 30) break;
      }
    }
    return matches;
  }, [searchQuery, allDisplayCourses]);

  const handleTypeToggle = useCallback((t: CourseType) => {
    setActiveTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  }, []);

  const handleChampionshipToggle = useCallback((ch: ChampionshipFilter) => {
    setActiveChampionships((prev) => {
      const next = new Set(prev);
      if (next.has(ch)) next.delete(ch);
      else next.add(ch);
      return next;
    });
  }, []);

  const handleSearchResultSelect = useCallback((course: DisplayCourse) => {
    setSelectedCourse(course);
    setPointOfView({ lat: course.lat, lng: course.lng, zoom: 15 });
    setSearchQuery('');
  }, []);

  const handleCourseClick = useCallback((course: DisplayCourse) => {
    setSelectedCourse(course);
    setPointOfView({ lat: course.lat, lng: course.lng, zoom: 15 });
  }, []);

  const handleResetView = useCallback(() => {
    setActiveTypes(new Set(allTypes));
    setActiveChampionships(new Set());
    setActiveCountry(null);
    setSearchQuery('');
    setSelectedCourse(null);
    setPointOfView({ lat: 30, lng: -10, zoom: 1.8 });
  }, []);

  return (
    <div className="h-screen w-full bg-[#050a06] relative overflow-hidden">
      {/* Title */}
      <div className="absolute top-4 left-4 z-30 pointer-events-none select-none">
        <div className="flex items-center gap-2">
          <span className="text-2xl" aria-hidden>⛳</span>
          <div>
            <h1 className="text-white text-lg md:text-xl font-bold tracking-tight leading-none">
              Golf<span className="text-emerald-400">Globe</span>
            </h1>
            <p className="text-[10px] text-white/40 leading-tight mt-0.5">
              {discoveredLoading
                ? 'Loading the world’s golf courses…'
                : `${allDisplayCourses.length.toLocaleString()} courses worldwide`}
            </p>
          </div>
        </div>
      </div>

      <div className="absolute inset-0 z-10">
        <Globe
          courses={filteredCourses}
          onCourseClick={handleCourseClick}
          pointOfView={pointOfView}
        />
      </div>

      <Controls
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchResults={searchResults}
        onSearchResultSelect={handleSearchResultSelect}
        activeTypes={activeTypes}
        onTypeToggle={handleTypeToggle}
        activeChampionships={activeChampionships}
        onChampionshipToggle={handleChampionshipToggle}
        countries={allCountries}
        activeCountry={activeCountry}
        onCountryChange={setActiveCountry}
        totalCount={allDisplayCourses.length}
        filteredCount={filteredCourses.length}
        onResetView={handleResetView}
      />

      <CoursePanel course={selectedCourse} onClose={() => setSelectedCourse(null)} />

      <div className="hidden md:flex fixed bottom-4 left-4 z-20 gap-3 items-center text-[10px] text-white/50">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 ring-1 ring-yellow-400" />
          <span>major championship host</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-600" />
          <span>OSM discovered</span>
        </div>
      </div>
    </div>
  );
}
