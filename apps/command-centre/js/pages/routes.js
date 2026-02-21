/**
 * Routes page — origin-destination route performance.
 * Reads sample data from data/routes/routes.json.
 * Features: corridor filter pills (OR logic), sortable table.
 */
(function () {
    var routeData = null;
    var allRoutes = [];
    var activeCorridors = [];
    var sortCol = null;
    var sortAsc = true;

    async function init() {
        activeCorridors = [];
        sortCol = null;
        sortAsc = true;

        routeData = await ProductCOS.data.load('routes');
        if (!routeData || !routeData.routes || !routeData.routes.length) {
            document.getElementById('app').innerHTML =
                '<div class="empty-state"><h3>No Route Data</h3>' +
                '<p>Route data file not found.</p></div>';
            return;
        }

        allRoutes = routeData.routes;

        // Compute aggregates
        var totalBookings = 0, totalRevenue = 0, totalSearches = 0;
        allRoutes.forEach(function (r) {
            totalBookings += r.bookings;
            totalRevenue += r.revenue;
            totalSearches += r.searches;
        });
        var avgConversion = totalSearches > 0 ? (totalBookings / totalSearches) * 100 : 0;

        var prevTotalBookings = 0;
        allRoutes.forEach(function (r) { prevTotalBookings += r.prevWeekBookings; });

        renderKpis(allRoutes.length, totalBookings, prevTotalBookings, totalRevenue, avgConversion);
        renderTopRoutesBar(allRoutes);
        renderCorridorDoughnut(allRoutes);
        renderConversionBar(allRoutes);
        renderPriceBar(allRoutes);
        renderCorridorPills(allRoutes);
        renderTable(allRoutes);
        wireSortHeaders();

        // Wire clear button
        document.getElementById('rtClearFiltersBtn').addEventListener('click', function () {
            activeCorridors = [];
            applyFilters();
        });
    }

    // ======================== KPIs ========================

    function renderKpis(count, bookings, prevBookings, revenue, avgConversion) {
        var bookingsWow = wow(bookings, prevBookings);

        document.getElementById('rtKpis').innerHTML =
            kpiCard('Routes', count, null, false) +
            kpiCard('Total Bookings', fmtNum(bookings), bookingsWow, false) +
            kpiCard('Total Revenue', '\u00A3' + fmtNum(Math.round(revenue)), null, false) +
            kpiCard('Avg Conversion', avgConversion.toFixed(2) + '%', null, false);
    }

    // ======================== CHARTS ========================

    function renderTopRoutesBar(routes) {
        var c = ProductCOS.charts.getColors();
        var sorted = routes.slice().sort(function (a, b) { return b.bookings - a.bookings; }).slice(0, 10);
        ProductCOS.charts.createBarChart('rtTopRoutesBar',
            sorted.map(function (r) { return r.routeName; }),
            [{
                label: 'Bookings',
                data: sorted.map(function (r) { return r.bookings; }),
                backgroundColor: c.accent,
                borderRadius: 4,
            }],
            { horizontal: true }
        );
    }

    function renderCorridorDoughnut(routes) {
        var c = ProductCOS.charts.getColors();
        var corridorRevenue = {};
        routes.forEach(function (r) {
            corridorRevenue[r.corridor] = (corridorRevenue[r.corridor] || 0) + r.revenue;
        });
        var corridors = Object.keys(corridorRevenue).sort(function (a, b) {
            return corridorRevenue[b] - corridorRevenue[a];
        });
        ProductCOS.charts.createDoughnutChart('rtCorridorDoughnut',
            corridors,
            corridors.map(function (cor) { return corridorRevenue[cor]; }),
            corridors.map(function (_, i) { return c.palette[i % c.palette.length]; })
        );
    }

    function renderConversionBar(routes) {
        var c = ProductCOS.charts.getColors();
        var sorted = routes.slice().sort(function (a, b) { return b.conversion - a.conversion; }).slice(0, 10);
        ProductCOS.charts.createBarChart('rtConversionBar',
            sorted.map(function (r) { return r.routeName; }),
            [{
                label: 'Conversion %',
                data: sorted.map(function (r) { return r.conversion; }),
                backgroundColor: c.green,
                borderRadius: 4,
            }],
            {
                horizontal: true,
                chartOptions: {
                    scales: {
                        x: {
                            beginAtZero: true,
                            grid: { color: c.grid, drawBorder: false },
                            ticks: {
                                color: c.text, font: { size: 11 },
                                callback: function (v) { return v.toFixed(0) + '%'; },
                            },
                        },
                    },
                },
            }
        );
    }

    function renderPriceBar(routes) {
        var c = ProductCOS.charts.getColors();
        var sorted = routes.slice().sort(function (a, b) { return b.avgPrice - a.avgPrice; }).slice(0, 10);
        ProductCOS.charts.createBarChart('rtPriceBar',
            sorted.map(function (r) { return r.routeName; }),
            [{
                label: 'Avg Price',
                data: sorted.map(function (r) { return r.avgPrice; }),
                backgroundColor: c.blue,
                borderRadius: 4,
            }],
            {
                horizontal: true,
                chartOptions: {
                    scales: {
                        x: {
                            beginAtZero: true,
                            grid: { color: c.grid, drawBorder: false },
                            ticks: {
                                color: c.text, font: { size: 11 },
                                callback: function (v) { return '\u00A3' + v; },
                            },
                        },
                    },
                },
            }
        );
    }

    // ======================== CORRIDOR FILTER ========================

    function renderCorridorPills(routes) {
        var corridorCounts = {};
        routes.forEach(function (r) {
            corridorCounts[r.corridor] = (corridorCounts[r.corridor] || 0) + 1;
        });
        var sorted = Object.keys(corridorCounts).sort(function (a, b) {
            return corridorCounts[b] - corridorCounts[a];
        });

        document.getElementById('rtCorridorMeta').textContent = sorted.length + ' corridors';

        var container = document.getElementById('rtCorridorContainer');
        var html = '<div class="label-pills">';
        sorted.forEach(function (corridor) {
            var isActive = activeCorridors.indexOf(corridor) >= 0;
            html += '<button class="label-pill' + (isActive ? ' label-pill-active' : '') + '" data-corridor="' + esc(corridor) + '">' +
                esc(corridor) +
                '<span class="label-pill-count">' + corridorCounts[corridor] + '</span>' +
                '</button>';
        });
        html += '</div>';
        container.innerHTML = html;

        container.querySelectorAll('.label-pill').forEach(function (btn) {
            btn.addEventListener('click', function () {
                toggleCorridor(btn.getAttribute('data-corridor'));
            });
        });
    }

    function toggleCorridor(corridor) {
        var idx = activeCorridors.indexOf(corridor);
        if (idx >= 0) {
            activeCorridors.splice(idx, 1);
        } else {
            activeCorridors.push(corridor);
        }
        applyFilters();
    }

    function applyFilters() {
        // Update pill active states
        document.querySelectorAll('.label-pill').forEach(function (btn) {
            var corridor = btn.getAttribute('data-corridor');
            if (corridor) {
                btn.classList.toggle('label-pill-active', activeCorridors.indexOf(corridor) >= 0);
            }
        });

        // Show/hide filter bar
        var filterBar = document.getElementById('rtFilterBar');
        if (activeCorridors.length > 0) {
            filterBar.style.display = '';
            var html = '';
            activeCorridors.forEach(function (corridor) {
                html += '<span class="filter-tag">' + esc(corridor) +
                    '<button class="filter-tag-remove" data-corridor="' + esc(corridor) + '">&times;</button>' +
                    '</span>';
            });
            document.getElementById('rtActiveFilters').innerHTML = html;

            document.querySelectorAll('.filter-tag-remove').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    toggleCorridor(btn.getAttribute('data-corridor'));
                });
            });
        } else {
            filterBar.style.display = 'none';
        }

        // Filter routes
        var filtered;
        if (activeCorridors.length === 0) {
            filtered = allRoutes;
        } else {
            filtered = allRoutes.filter(function (r) {
                return activeCorridors.indexOf(r.corridor) >= 0;
            });
        }

        renderTable(filtered);
    }

    // ======================== TABLE ========================

    function renderTable(routes) {
        var sorted = sortRoutes(routes);

        document.getElementById('rtTableMeta').textContent = sorted.length + ' routes' +
            (activeCorridors.length ? ' (filtered)' : '');

        var tbody = document.getElementById('rtTableBody');

        if (!sorted.length) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:24px">' +
                'No routes match the selected corridors</td></tr>';
            return;
        }

        var rows = sorted.map(function (r) {
            var bookingsWow = wow(r.bookings, r.prevWeekBookings);

            return '<tr>' +
                '<td><strong>' + esc(r.routeName) + '</strong></td>' +
                '<td><span class="badge badge-status" style="font-size:10px">' + esc(r.corridor) + '</span></td>' +
                '<td>' + esc(r.primaryCarrier) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtNum(r.searches) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtNum(r.bookings) + '</td>' +
                '<td style="text-align:right">' + wowBadge(bookingsWow, false) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">\u00A3' + fmtNum(Math.round(r.revenue)) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + r.conversion.toFixed(2) + '%</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">\u00A3' + r.avgPrice.toFixed(2) + '</td>' +
                '</tr>';
        });

        // Totals row
        var totalSearches = 0, totalBookings = 0, totalRevenue = 0;
        routes.forEach(function (r) {
            totalSearches += r.searches;
            totalBookings += r.bookings;
            totalRevenue += r.revenue;
        });
        var totalConversion = totalSearches > 0 ? (totalBookings / totalSearches) * 100 : 0;

        rows.push('<tr class="totals-row">' +
            '<td><strong>Total</strong></td>' +
            '<td></td><td></td>' +
            '<td style="text-align:right"><strong>' + fmtNum(totalSearches) + '</strong></td>' +
            '<td style="text-align:right"><strong>' + fmtNum(totalBookings) + '</strong></td>' +
            '<td></td>' +
            '<td style="text-align:right"><strong>\u00A3' + fmtNum(Math.round(totalRevenue)) + '</strong></td>' +
            '<td style="text-align:right"><strong>' + totalConversion.toFixed(2) + '%</strong></td>' +
            '<td></td>' +
            '</tr>');

        tbody.innerHTML = rows.join('');
    }

    function sortRoutes(routes) {
        if (!sortCol) return routes.slice();
        var dir = sortAsc ? 1 : -1;
        return routes.slice().sort(function (a, b) {
            var va, vb;
            switch (sortCol) {
                case 'routeName': va = a.routeName; vb = b.routeName; return dir * va.localeCompare(vb);
                case 'corridor': va = a.corridor; vb = b.corridor; return dir * va.localeCompare(vb);
                case 'carrier': va = a.primaryCarrier; vb = b.primaryCarrier; return dir * va.localeCompare(vb);
                case 'searches': va = a.searches; vb = b.searches; return dir * (va - vb);
                case 'bookings': va = a.bookings; vb = b.bookings; return dir * (va - vb);
                case 'revenue': va = a.revenue; vb = b.revenue; return dir * (va - vb);
                case 'conversion': va = a.conversion; vb = b.conversion; return dir * (va - vb);
                case 'avgPrice': va = a.avgPrice; vb = b.avgPrice; return dir * (va - vb);
                default: return 0;
            }
        });
    }

    function wireSortHeaders() {
        var headRow = document.getElementById('rtSortHead');
        if (!headRow) return;
        headRow.querySelectorAll('th.sortable').forEach(function (th) {
            th.addEventListener('click', function () {
                var col = th.getAttribute('data-sort');
                if (sortCol === col) {
                    sortAsc = !sortAsc;
                } else {
                    sortCol = col;
                    sortAsc = true;
                }
                updateSortIndicators();
                applyFilters();
            });
        });
    }

    function updateSortIndicators() {
        var headRow = document.getElementById('rtSortHead');
        if (!headRow) return;
        headRow.querySelectorAll('th.sortable').forEach(function (th) {
            var col = th.getAttribute('data-sort');
            var old = th.querySelector('.sort-indicator');
            if (old) old.remove();
            if (col === sortCol) {
                var indicator = document.createElement('span');
                indicator.className = 'sort-indicator';
                indicator.textContent = sortAsc ? ' \u25B2' : ' \u25BC';
                th.appendChild(indicator);
                th.classList.add('sort-active');
            } else {
                th.classList.remove('sort-active');
            }
        });
    }

    // ======================== HELPERS ========================

    function wow(current, previous) {
        if (!previous || previous === 0) return null;
        return ((current - previous) / previous) * 100;
    }

    function kpiCard(label, value, change, invertColors) {
        var changeHtml = '';
        if (change != null) {
            var isPositive = change > 0;
            var colorClass = invertColors
                ? (isPositive ? 'negative' : change < 0 ? 'positive' : 'neutral')
                : (isPositive ? 'positive' : change < 0 ? 'negative' : 'neutral');
            var arrow = isPositive ? '\u25B2' : change < 0 ? '\u25BC' : '';
            var sign = isPositive ? '+' : '';
            changeHtml = '<div class="stat-detail"><span class="' + colorClass + '">' +
                arrow + ' ' + sign + change.toFixed(1) + '%' +
                '</span> WoW</div>';
        }
        return '<div class="stat-card">' +
            '<div class="stat-label">' + label + '</div>' +
            '<div class="stat-value">' + value + '</div>' +
            changeHtml +
            '</div>';
    }

    function wowBadge(val, invert) {
        if (val == null) return '<span style="color:var(--text-muted)">&mdash;</span>';
        var isPos = val > 0;
        var cls = invert ? (isPos ? 'negative' : 'positive') : (isPos ? 'positive' : val < 0 ? 'negative' : 'neutral');
        var arrow = isPos ? '\u25B2' : val < 0 ? '\u25BC' : '';
        var sign = isPos ? '+' : '';
        return '<span class="' + cls + '" style="font-size:12px">' + arrow + ' ' + sign + val.toFixed(1) + '%</span>';
    }

    function fmtNum(n) {
        if (n == null) return '\u2014';
        return n.toLocaleString('en-GB');
    }

    function esc(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.pages = window.ProductCOS.pages || {};
    window.ProductCOS.pages.routes = { init: init };
})();
