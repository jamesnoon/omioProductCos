/**
 * Hash router. Maps hash → template + page module.
 * Loads template into #app, calls page init().
 * Supports parameterised routes (e.g. /carriers/:id).
 */
(function () {
    var routes = {
        '/home':        { template: 'templates/home.html',        page: 'home',        title: 'Home' },
        '/performance': { template: 'templates/performance.html', page: 'performance', title: 'Performance' },
        '/carriers':    { template: 'templates/carriers.html',    page: 'carriers',    title: 'Carriers' },
        '/carriers/:id': { template: 'templates/carrier-detail.html', page: 'carrier-detail', title: 'Carrier Detail' },
        '/routes':      { template: 'templates/routes.html',      page: 'routes',      title: 'Routes' },
        '/providers':   { template: 'templates/providers.html',   page: 'providers',   title: 'Providers' },
        '/cx':            { template: 'templates/cx-journeys.html',   page: 'cx-journeys',   title: 'Customer Journeys' },
        '/cx/disruption': { template: 'templates/cx-disruption.html', page: 'cx-disruption', title: 'Network Disruption' },
        '/weekly':      { template: 'templates/weekly.html',      page: 'weekly',      title: 'Weekly Performance' },
        '/okrs':        { template: 'templates/okrs.html',        page: 'okrs',        title: 'OKRs' },
        '/sprints':     { template: 'templates/sprints.html',     page: 'sprints',     title: 'Sprints' },
        '/sprints/:id': { template: 'templates/sprint-detail.html', page: 'sprint-detail', title: 'Sprint Detail' },
        '/board':       { template: 'templates/board.html',       page: 'board',       title: 'Board' },
        '/backlog':     { template: 'templates/backlog.html',     page: 'backlog',     title: 'Backlog' },
        '/accreditation': { template: 'templates/accreditation.html', page: 'accreditation', title: 'Accreditation' },
        '/commercial':    { template: 'templates/commercial.html',    page: 'commercial',    title: 'Commercial Economics' },
    };

    var currentPage = null;
    var currentParams = null;

    /**
     * Match a path against parameterised route patterns.
     * Returns { route, params } or null.
     */
    function matchParameterisedRoute(path) {
        var pathParts = path.split('/').filter(Boolean);
        var keys = Object.keys(routes);
        for (var i = 0; i < keys.length; i++) {
            var pattern = keys[i];
            if (pattern.indexOf(':') === -1) continue; // skip exact routes
            var patternParts = pattern.split('/').filter(Boolean);
            if (patternParts.length !== pathParts.length) continue;
            var params = {};
            var match = true;
            for (var j = 0; j < patternParts.length; j++) {
                if (patternParts[j].charAt(0) === ':') {
                    params[patternParts[j].slice(1)] = decodeURIComponent(pathParts[j]);
                } else if (patternParts[j] !== pathParts[j]) {
                    match = false;
                    break;
                }
            }
            if (match) return { route: routes[pattern], params: params, navPrefix: '/' + patternParts[0] };
        }
        return null;
    }

    async function navigate(hash) {
        var path = hash.replace('#', '') || '/home';
        var route = routes[path];
        var params = null;
        var navPath = path; // path used for nav active state

        // Try parameterised match if no exact match
        if (!route) {
            var paramMatch = matchParameterisedRoute(path);
            if (paramMatch) {
                route = paramMatch.route;
                params = paramMatch.params;
                navPath = paramMatch.navPrefix;
            } else {
                path = '/home';
                route = routes[path];
                navPath = path;
            }
        }

        // Update nav active state — match prefix for sub-pages
        document.querySelectorAll('.nav-link').forEach(function (el) {
            var href = (el.getAttribute('href') || '').replace('#', '');
            el.classList.toggle('active', href === navPath);
        });

        // Load template
        var app = document.getElementById('app');
        try {
            var html = await ProductCOS.renderer.loadTemplate(route.template);
            app.innerHTML = html;

            // Init page module
            var pageModule = ProductCOS.pages && ProductCOS.pages[route.page];
            if (pageModule && pageModule.init) {
                currentPage = route.page;
                currentParams = params;
                await pageModule.init(params);
            }
        } catch (e) {
            app.innerHTML = '<div class="empty-state"><h3>Page Load Error</h3><p>' + e.message + '</p></div>';
            console.error('Router error:', e);
        }
    }

    function getCurrentPage() {
        return currentPage;
    }

    function init() {
        window.addEventListener('hashchange', function () {
            navigate(window.location.hash);
        });

        // Re-init current page on theme change (to redraw charts)
        window.addEventListener('themechange', function () {
            if (currentPage) {
                var pageModule = ProductCOS.pages && ProductCOS.pages[currentPage];
                if (pageModule && pageModule.init) pageModule.init(currentParams);
            }
        });

        // Navigate to initial hash
        navigate(window.location.hash || '#/home');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.router = { init, navigate, getCurrentPage };
})();
