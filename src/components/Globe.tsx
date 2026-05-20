'use client';

import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { courseTypeColors } from '@/data/courses';
import type { DisplayCourse } from '@/data/discovered';

interface GlobeProps {
  courses: DisplayCourse[];
  onCourseClick: (course: DisplayCourse) => void;
  pointOfView?: { lat: number; lng: number; zoom: number };
}

export default function Globe({ courses, onCourseClick, pointOfView }: GlobeProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const onCourseClickRef = useRef(onCourseClick);
  const coursesRef = useRef(courses);
  const [sourceReady, setSourceReady] = useState(false);

  useEffect(() => {
    onCourseClickRef.current = onCourseClick;
  }, [onCourseClick]);

  useEffect(() => {
    coursesRef.current = courses;
  }, [courses]);

  // Initialise map once
  useEffect(() => {
    if (!mapContainer.current) return;

    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    if (!token) {
      console.error('Missing NEXT_PUBLIC_MAPBOX_TOKEN');
      return;
    }

    mapboxgl.accessToken = token;

    const m = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/satellite-streets-v12',
      center: [-3, 30],
      zoom: 1.8,
      projection: 'globe',
      attributionControl: false,
    });

    m.on('style.load', () => {
      m.setFog({
        color: 'rgb(5, 15, 10)',
        'high-color': 'rgb(10, 30, 20)',
        'horizon-blend': 0.06,
        'space-color': 'rgb(3, 6, 4)',
        'star-intensity': 0.7,
      });
    });

    m.on('load', () => {
      m.addSource('courses', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        cluster: true,
        clusterMaxZoom: 9,
        clusterRadius: 40,
      });

      // Cluster bubbles
      m.addLayer({
        id: 'clusters',
        type: 'circle',
        source: 'courses',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': [
            'step', ['get', 'point_count'],
            '#16A34A', 25, '#22C55E', 100, '#84CC16', 500, '#FACC15', 2000, '#F97316',
          ],
          'circle-radius': [
            'step', ['get', 'point_count'],
            14, 25, 18, 100, 22, 500, 26, 2000, 30,
          ],
          'circle-stroke-width': 2,
          'circle-stroke-color': 'rgba(255, 255, 255, 0.85)',
        },
      });

      m.addLayer({
        id: 'cluster-count',
        type: 'symbol',
        source: 'courses',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': '{point_count_abbreviated}',
          'text-font': ['DIN Pro Medium', 'Arial Unicode MS Bold'],
          'text-size': 12,
        },
        paint: { 'text-color': '#0a1f10' },
      });

      // Discovered (OSM) pins - small + neutral
      m.addLayer({
        id: 'discovered-point',
        type: 'circle',
        source: 'courses',
        filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'kind'], 'discovered']],
        paint: {
          'circle-color': '#16A34A',
          'circle-radius': 3.5,
          'circle-stroke-width': 0.5,
          'circle-stroke-color': 'rgba(255, 255, 255, 0.5)',
          'circle-opacity': 0.85,
        },
      });

      // Curated pins - larger, coloured by type, gold-ringed for major hosts
      m.addLayer({
        id: 'curated-point',
        type: 'circle',
        source: 'courses',
        filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'kind'], 'curated']],
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': [
            'interpolate', ['linear'], ['get', 'prestige'],
            1, 6, 3, 9, 5, 13,
          ],
          'circle-stroke-width': [
            'case', ['boolean', ['get', 'major'], false], 2.5, 1.5,
          ],
          'circle-stroke-color': [
            'case', ['boolean', ['get', 'major'], false], '#FBBF24', 'rgba(255, 255, 255, 0.9)',
          ],
        },
      });

      // Cluster click -> zoom in
      m.on('click', 'clusters', (e) => {
        const features = m.queryRenderedFeatures(e.point, { layers: ['clusters'] });
        if (!features.length) return;
        const clusterId = features[0].properties?.cluster_id;
        const source = m.getSource('courses') as mapboxgl.GeoJSONSource;
        source.getClusterExpansionZoom(clusterId, (err, zoom) => {
          if (err) return;
          const geometry = features[0].geometry;
          if (geometry.type === 'Point') {
            m.easeTo({
              center: geometry.coordinates as [number, number],
              zoom: zoom ?? undefined,
            });
          }
        });
      });

      // Pin click handler shared by curated + discovered
      const onPinClick = (e: mapboxgl.MapMouseEvent) => {
        const features = m.queryRenderedFeatures(e.point, {
          layers: ['curated-point', 'discovered-point'],
        });
        if (!features.length) return;
        const id = features[0].properties?.id as string | undefined;
        if (!id) return;
        const course = coursesRef.current.find((c) => c.id === id);
        if (course) onCourseClickRef.current(course);
      };
      m.on('click', 'curated-point', onPinClick);
      m.on('click', 'discovered-point', onPinClick);

      ['clusters', 'curated-point', 'discovered-point'].forEach((layer) => {
        m.on('mouseenter', layer, () => { m.getCanvas().style.cursor = 'pointer'; });
        m.on('mouseleave', layer, () => { m.getCanvas().style.cursor = ''; });
      });

      // Hover tooltip
      const popup = new mapboxgl.Popup({
        closeButton: false,
        closeOnClick: false,
        className: 'course-popup',
        offset: 12,
      });
      const showPopup = (e: mapboxgl.MapMouseEvent) => {
        const features = m.queryRenderedFeatures(e.point, {
          layers: ['curated-point', 'discovered-point'],
        });
        if (!features.length) return;
        const geometry = features[0].geometry;
        if (geometry.type === 'Point') {
          const props = features[0].properties || {};
          const sub = props.country || props.addrCountry || '';
          popup
            .setLngLat(geometry.coordinates as [number, number])
            .setHTML(
              `<div style="font-weight:600;font-size:13px;">${props.name || ''}</div>` +
                (sub ? `<div style="font-size:11px;color:rgba(255,255,255,0.6);">${sub}</div>` : '')
            )
            .addTo(m);
        }
      };
      m.on('mouseenter', 'curated-point', showPopup);
      m.on('mouseenter', 'discovered-point', showPopup);
      m.on('mouseleave', 'curated-point', () => popup.remove());
      m.on('mouseleave', 'discovered-point', () => popup.remove());

      m.addControl(new mapboxgl.NavigationControl({ showCompass: true }), 'top-right');

      setSourceReady(true);
    });

    map.current = m;

    return () => {
      m.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update GeoJSON when courses change
  useEffect(() => {
    const m = map.current;
    if (!m || !sourceReady) return;

    const features: GeoJSON.Feature[] = courses.map((c) => {
      if (c.kind === 'curated') {
        const ch = c.championships;
        const hasMajor = Boolean(
          ch.open?.length || ch.usOpen?.length || ch.masters?.length ||
          ch.pga?.length || ch.ryderCup?.length
        );
        return {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
          properties: {
            id: c.id,
            kind: 'curated',
            name: c.name,
            country: c.country,
            type: c.type,
            color: courseTypeColors[c.type],
            prestige: c.prestige,
            major: hasMajor,
          },
        };
      }
      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
        properties: {
          id: c.id,
          kind: 'discovered',
          name: c.name,
          addrCountry: c.addrCountry,
          type: c.type,
        },
      };
    });

    const source = m.getSource('courses') as mapboxgl.GeoJSONSource | undefined;
    if (source) {
      source.setData({ type: 'FeatureCollection', features });
    }
  }, [courses, sourceReady]);

  // Fly to point of view
  useEffect(() => {
    if (!map.current || !pointOfView) return;
    map.current.flyTo({
      center: [pointOfView.lng, pointOfView.lat],
      zoom: pointOfView.zoom,
      duration: 1600,
    });
  }, [pointOfView]);

  return (
    <>
      <div ref={mapContainer} className="w-full h-full" />
      <style jsx global>{`
        .mapboxgl-popup-content {
          background: rgba(0, 0, 0, 0.85) !important;
          color: white !important;
          border-radius: 8px !important;
          padding: 8px 12px !important;
          border: 1px solid rgba(255, 255, 255, 0.15) !important;
          backdrop-filter: blur(10px) !important;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4) !important;
        }
        .mapboxgl-popup-tip {
          border-top-color: rgba(0, 0, 0, 0.85) !important;
        }
        .mapboxgl-ctrl-attrib {
          display: none !important;
        }
      `}</style>
    </>
  );
}
