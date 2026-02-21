/**
 * Data loader with in-memory cache.
 * Maps logical keys → file paths. Board keys read from ptl-team via symlink.
 */
(function () {
    const ROUTES = {
        // Board page — existing ptl-team files
        'sprint-issues': 'data/ptl-team/sprint-issues.json',
        'sprint-index':  'data/ptl-team/index.json',
        'epics':         'data/ptl-team/epics.json',
        'backlog':       'data/ptl-team/backlog.json',
        'p1p2-history':  'data/ptl-team/p1p2-history.json',
        // Home page
        'daily-kpis':      'data/home/daily-kpis.json',
        'attention-flags':  'data/home/attention-flags.json',
        'bookings-daily':   'data/home/bookings-daily.json',
        // Weekly page
        'weekly-performance': 'data/weekly/performance.json',
        'weekly-narrative':   'data/weekly/narrative.json',
        // OKR page
        'okr-data':    'data/okr/okr-data.json',
        'okr-history': 'data/okr/okr-history.json',
        // Sprints page
        'sprints-index': 'data/sprints/index.json',
        // Accreditation page
        'accreditation': 'data/accreditation/accreditation.json',
        // Carriers page
        'carriers': 'data/carriers/carriers.json',
        // Routes page
        'routes': 'data/routes/routes.json',
        // CX pages
        'cx-journeys':   'data/cx/journeys.json',
        'cx-disruption': 'data/cx/disruption.json',
        // Commercial page
        'commercial': 'data/commercial/economics.json',
    };

    const cache = {};

    async function load(key, forceRefresh) {
        if (!forceRefresh && cache[key]) return cache[key];
        const path = ROUTES[key];
        if (!path) throw new Error('Unknown data key: ' + key);
        try {
            const res = await fetch(path);
            if (!res.ok) return null;
            const data = await res.json();
            cache[key] = data;
            return data;
        } catch (e) {
            console.warn('Data load failed for ' + key + ':', e.message);
            return null;
        }
    }

    function clear(key) {
        if (key) { delete cache[key]; }
        else { Object.keys(cache).forEach(k => delete cache[k]); }
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.data = { load, clear, ROUTES };
})();
