/**
 * Commercial Economics page — API provider commission structure & optimisation.
 * Reads data from data/commercial/economics.json.
 * Features: corridor filter pills, two sortable tables (tiers + routes).
 */
(function () {
    var econData = null;
    var allRoutes = [];
    var activeCorridors = [];
    var routeSortCol = null;
    var routeSortAsc = true;
    var tierSortCol = null;
    var tierSortAsc = true;

    // Provider display colors (keyed by provider id)
    var providerColors = {};

    async function init() {
        activeCorridors = [];
        routeSortCol = null;
        routeSortAsc = true;
        tierSortCol = null;
        tierSortAsc = true;

        econData = await ProductCOS.data.load('commercial');
        if (!econData || !econData.routes || !econData.routes.length) {
            document.getElementById('app').innerHTML =
                '<div class="empty-state"><h3>No Commercial Data</h3>' +
                '<p>Economics data file not found.</p></div>';
            return;
        }

        allRoutes = econData.routes;

        // Cache provider colors
        providerColors = {};
        if (econData.providers) {
            Object.keys(econData.providers).forEach(function (k) {
                providerColors[k] = econData.providers[k].color;
            });
        }

        // Compute aggregates
        var totalGrossRevenue = 0, totalCommission = 0, totalBookings = 0, optimisedCommission = 0;
        allRoutes.forEach(function (r) {
            totalGrossRevenue += r.grossRevenue;
            totalCommission += r.totalCommission;
            totalBookings += r.bookingsPerWeek;
            optimisedCommission += r.bestAlt.commission;
        });
        var avgTakeRate = totalGrossRevenue > 0 ? (totalCommission / totalGrossRevenue) * 100 : 0;
        var optimisationGap = optimisedCommission - totalCommission;

        var period = econData.rateCardPeriod || {};
        document.getElementById('commSubtitle').textContent =
            'API provider commission structure \u00B7 Q1 rate card \u00B7 ' +
            fmtDate(period.start) + ' \u2013 ' + fmtDate(period.end);

        renderKpis(totalCommission, avgTakeRate, optimisedCommission, optimisationGap);
        renderProviderCommBar();
        renderProviderRateBar();
        renderCorridorDoughnut();
        renderVolumeTierBar();
        renderTiersTable();
        wireTierSortHeaders();
        renderCorridorPills();
        renderRouteTable(allRoutes);
        wireRouteSortHeaders();

        // Wire clear button
        document.getElementById('commClearFiltersBtn').addEventListener('click', function () {
            activeCorridors = [];
            applyFilters();
        });
    }

    // ======================== KPIs ========================

    function renderKpis(totalCommission, avgTakeRate, optimisedCommission, optimisationGap) {
        document.getElementById('commKpis').innerHTML =
            kpiCard('Total Commission', '\u00A3' + fmtNum(Math.round(totalCommission)), null, false) +
            kpiCard('Avg Take Rate', avgTakeRate.toFixed(2) + '%', null, false) +
            kpiCard('Optimised Commission', '\u00A3' + fmtNum(Math.round(optimisedCommission)), null, false) +
            kpiCard('Optimisation Gap', '+\u00A3' + fmtNum(Math.round(optimisationGap)), null, false);
    }

    // ======================== CHARTS ========================

    function renderProviderCommBar() {
        var c = ProductCOS.charts.getColors();
        // Aggregate commission by provider
        var provComm = {};
        allRoutes.forEach(function (r) {
            r.providerSplit.forEach(function (s) {
                provComm[s.provider] = (provComm[s.provider] || 0) + s.commission;
            });
        });

        var providers = Object.keys(provComm).sort(function (a, b) {
            return provComm[b] - provComm[a];
        });
        var labels = providers.map(function (p) { return providerName(p); });
        var colors = providers.map(function (p) { return providerColors[p] || c.accent; });

        ProductCOS.charts.createBarChart('commProviderCommBar', labels, [{
            label: 'Commission (\u00A3)',
            data: providers.map(function (p) { return Math.round(provComm[p]); }),
            backgroundColor: colors,
            borderRadius: 4,
        }], {
            horizontal: true,
            chartOptions: {
                scales: {
                    x: {
                        beginAtZero: true,
                        grid: { color: c.grid, drawBorder: false },
                        ticks: {
                            color: c.text, font: { size: 11 },
                            callback: function (v) { return '\u00A3' + (v / 1000).toFixed(0) + 'K'; },
                        },
                    },
                },
            },
        });
    }

    function renderProviderRateBar() {
        var c = ProductCOS.charts.getColors();
        // Effective rate per provider = total commission / total revenue handled
        var provComm = {}, provRev = {};
        allRoutes.forEach(function (r) {
            r.providerSplit.forEach(function (s) {
                provComm[s.provider] = (provComm[s.provider] || 0) + s.commission;
                provRev[s.provider] = (provRev[s.provider] || 0) + (r.grossRevenue * s.pct / 100);
            });
        });

        var providers = Object.keys(provComm).sort(function (a, b) {
            var rateA = provRev[a] > 0 ? provComm[a] / provRev[a] * 100 : 0;
            var rateB = provRev[b] > 0 ? provComm[b] / provRev[b] * 100 : 0;
            return rateB - rateA;
        });
        var labels = providers.map(function (p) { return providerName(p); });
        var colors = providers.map(function (p) { return providerColors[p] || c.accent; });
        var rates = providers.map(function (p) {
            return provRev[p] > 0 ? (provComm[p] / provRev[p] * 100) : 0;
        });

        ProductCOS.charts.createBarChart('commProviderRateBar', labels, [{
            label: 'Effective Rate %',
            data: rates.map(function (r) { return Math.round(r * 100) / 100; }),
            backgroundColor: colors,
            borderRadius: 4,
        }], {
            horizontal: true,
            chartOptions: {
                scales: {
                    x: {
                        beginAtZero: true,
                        grid: { color: c.grid, drawBorder: false },
                        ticks: {
                            color: c.text, font: { size: 11 },
                            callback: function (v) { return v.toFixed(1) + '%'; },
                        },
                    },
                },
            },
        });
    }

    function renderCorridorDoughnut() {
        var c = ProductCOS.charts.getColors();
        var corridorComm = {};
        allRoutes.forEach(function (r) {
            corridorComm[r.corridor] = (corridorComm[r.corridor] || 0) + r.totalCommission;
        });
        var corridors = Object.keys(corridorComm).sort(function (a, b) {
            return corridorComm[b] - corridorComm[a];
        });
        ProductCOS.charts.createDoughnutChart('commCorridorDoughnut',
            corridors,
            corridors.map(function (cor) { return corridorComm[cor]; }),
            corridors.map(function (_, i) { return c.palette[i % c.palette.length]; })
        );
    }

    function renderVolumeTierBar() {
        var c = ProductCOS.charts.getColors();
        var volumes = econData.currentVolumes || {};
        var providerIds = Object.keys(econData.providers || {});
        var labels = providerIds.map(function (p) { return providerName(p); });
        var colors = providerIds.map(function (p) { return providerColors[p] || c.accent; });

        // Find tier boundaries for annotations
        var tierBoundaries = {};
        (econData.tiers || []).forEach(function (t) {
            if (!tierBoundaries[t.provider]) tierBoundaries[t.provider] = [];
            tierBoundaries[t.provider].push(t);
        });

        ProductCOS.charts.createBarChart('commVolumeTierBar', labels, [{
            label: 'Current Vol/wk',
            data: providerIds.map(function (p) { return volumes[p] || 0; }),
            backgroundColor: colors,
            borderRadius: 4,
        }], {
            chartOptions: {
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: c.grid, drawBorder: false },
                        ticks: {
                            color: c.text, font: { size: 11 },
                            callback: function (v) { return (v / 1000).toFixed(0) + 'K'; },
                        },
                    },
                },
            },
        });
    }

    // ======================== TIERS TABLE ========================

    function renderTiersTable() {
        var tiers = econData.tiers || [];
        var volumes = econData.currentVolumes || {};

        // Attach current volume to each tier for sorting
        var enriched = tiers.map(function (t) {
            return Object.assign({}, t, { currentVol: volumes[t.provider] || 0 });
        });

        var sorted = sortTiers(enriched);

        document.getElementById('commTiersMeta').textContent = sorted.length + ' tiers \u00B7 Q1 2026 rate card';

        var tbody = document.getElementById('commTierBody');
        tbody.innerHTML = sorted.map(function (t) {
            var statusBadge = t.status === 'active'
                ? '<span class="badge badge-ontrack" style="font-size:10px">Active</span>'
                : '<span class="badge badge-status" style="font-size:10px">' + esc(t.status) + '</span>';

            return '<tr>' +
                '<td><strong>' + esc(t.providerName) + '</strong></td>' +
                '<td>' + esc(t.tier) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtNum(t.minVolume) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + (t.maxVolume != null ? fmtNum(t.maxVolume) : 'Unlimited') + '</td>' +
                '<td style="text-align:right;font-weight:600">' + t.rate.toFixed(1) + '%</td>' +
                '<td>' + fmtDate(t.validFrom) + ' \u2013 ' + fmtDate(t.validTo) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtNum(t.currentVol) + '</td>' +
                '<td>' + statusBadge + '</td>' +
                '</tr>';
        }).join('');
    }

    function sortTiers(tiers) {
        if (!tierSortCol) return tiers.slice();
        var dir = tierSortAsc ? 1 : -1;
        return tiers.slice().sort(function (a, b) {
            var va, vb;
            switch (tierSortCol) {
                case 'provider': va = a.providerName; vb = b.providerName; return dir * va.localeCompare(vb);
                case 'tier': va = a.tier; vb = b.tier; return dir * va.localeCompare(vb);
                case 'minVolume': va = a.minVolume; vb = b.minVolume; return dir * (va - vb);
                case 'maxVolume': va = a.maxVolume || 999999; vb = b.maxVolume || 999999; return dir * (va - vb);
                case 'rate': va = a.rate; vb = b.rate; return dir * (va - vb);
                case 'currentVol': va = a.currentVol; vb = b.currentVol; return dir * (va - vb);
                default: return 0;
            }
        });
    }

    function wireTierSortHeaders() {
        var headRow = document.getElementById('commTierSortHead');
        if (!headRow) return;
        headRow.querySelectorAll('th.sortable').forEach(function (th) {
            th.addEventListener('click', function () {
                var col = th.getAttribute('data-sort');
                if (tierSortCol === col) {
                    tierSortAsc = !tierSortAsc;
                } else {
                    tierSortCol = col;
                    tierSortAsc = true;
                }
                updateTierSortIndicators();
                renderTiersTable();
            });
        });
    }

    function updateTierSortIndicators() {
        var headRow = document.getElementById('commTierSortHead');
        if (!headRow) return;
        headRow.querySelectorAll('th.sortable').forEach(function (th) {
            var col = th.getAttribute('data-sort');
            var old = th.querySelector('.sort-indicator');
            if (old) old.remove();
            if (col === tierSortCol) {
                var indicator = document.createElement('span');
                indicator.className = 'sort-indicator';
                indicator.textContent = tierSortAsc ? ' \u25B2' : ' \u25BC';
                th.appendChild(indicator);
                th.classList.add('sort-active');
            } else {
                th.classList.remove('sort-active');
            }
        });
    }

    // ======================== CORRIDOR FILTER ========================

    function renderCorridorPills() {
        var corridorCounts = {};
        allRoutes.forEach(function (r) {
            corridorCounts[r.corridor] = (corridorCounts[r.corridor] || 0) + 1;
        });
        var sorted = Object.keys(corridorCounts).sort(function (a, b) {
            return corridorCounts[b] - corridorCounts[a];
        });

        document.getElementById('commCorridorMeta').textContent = sorted.length + ' corridors';

        var container = document.getElementById('commCorridorContainer');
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
        var filterBar = document.getElementById('commFilterBar');
        if (activeCorridors.length > 0) {
            filterBar.style.display = '';
            var html = '';
            activeCorridors.forEach(function (corridor) {
                html += '<span class="filter-tag">' + esc(corridor) +
                    '<button class="filter-tag-remove" data-corridor="' + esc(corridor) + '">&times;</button>' +
                    '</span>';
            });
            document.getElementById('commActiveFilters').innerHTML = html;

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

        renderRouteTable(filtered);
    }

    // ======================== ROUTE TABLE ========================

    function renderRouteTable(routes) {
        var sorted = sortRoutes(routes);

        document.getElementById('commRouteMeta').textContent = sorted.length + ' routes' +
            (activeCorridors.length ? ' (filtered)' : '');

        var tbody = document.getElementById('commRouteBody');

        if (!sorted.length) {
            tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;color:var(--text-muted);padding:24px">' +
                'No routes match the selected corridors</td></tr>';
            return;
        }

        var rows = sorted.map(function (r) {
            // Build provider split display
            var splitHtml = r.providerSplit.map(function (s) {
                var color = providerColors[s.provider] || '#999';
                return '<span style="display:inline-block;margin-right:4px;font-size:11px">' +
                    '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + color + ';margin-right:2px;vertical-align:middle"></span>' +
                    providerName(s.provider) + ' ' + s.pct + '%</span>';
            }).join(' ');

            var oppClass = r.opportunity > 0 ? 'positive' : '';

            return '<tr>' +
                '<td><strong>' + esc(r.routeName) + '</strong></td>' +
                '<td><span class="badge badge-status" style="font-size:10px">' + esc(r.corridor) + '</span></td>' +
                '<td>' + esc(r.carrier) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtNum(r.bookingsPerWeek) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">\u00A3' + fmtNum(r.grossRevenue) + '</td>' +
                '<td>' + splitHtml + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + r.effectiveRate.toFixed(2) + '%</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">\u00A3' + fmtNum(r.totalCommission) + '</td>' +
                '<td>' + esc(r.bestAlt.name) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + r.bestAlt.rate.toFixed(1) + '%</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums' + (oppClass ? ';color:var(--green)' : '') + '">' +
                    (r.opportunity > 0 ? '+\u00A3' + fmtNum(r.opportunity) : '\u2014') +
                '</td>' +
                '</tr>';
        });

        // Totals row
        var totalBookings = 0, totalRevenue = 0, totalCommission = 0, totalOptimised = 0;
        routes.forEach(function (r) {
            totalBookings += r.bookingsPerWeek;
            totalRevenue += r.grossRevenue;
            totalCommission += r.totalCommission;
            totalOptimised += r.bestAlt.commission;
        });
        var totalEffRate = totalRevenue > 0 ? (totalCommission / totalRevenue) * 100 : 0;
        var totalOpp = totalOptimised - totalCommission;

        rows.push('<tr class="totals-row">' +
            '<td><strong>Total</strong></td>' +
            '<td></td><td></td>' +
            '<td style="text-align:right"><strong>' + fmtNum(totalBookings) + '</strong></td>' +
            '<td style="text-align:right"><strong>\u00A3' + fmtNum(totalRevenue) + '</strong></td>' +
            '<td></td>' +
            '<td style="text-align:right"><strong>' + totalEffRate.toFixed(2) + '%</strong></td>' +
            '<td style="text-align:right"><strong>\u00A3' + fmtNum(totalCommission) + '</strong></td>' +
            '<td></td><td></td>' +
            '<td style="text-align:right;color:var(--green)"><strong>+\u00A3' + fmtNum(totalOpp) + '</strong></td>' +
            '</tr>');

        tbody.innerHTML = rows.join('');
    }

    function sortRoutes(routes) {
        if (!routeSortCol) return routes.slice();
        var dir = routeSortAsc ? 1 : -1;
        return routes.slice().sort(function (a, b) {
            var va, vb;
            switch (routeSortCol) {
                case 'routeName': va = a.routeName; vb = b.routeName; return dir * va.localeCompare(vb);
                case 'corridor': va = a.corridor; vb = b.corridor; return dir * va.localeCompare(vb);
                case 'carrier': va = a.carrier; vb = b.carrier; return dir * va.localeCompare(vb);
                case 'bookings': va = a.bookingsPerWeek; vb = b.bookingsPerWeek; return dir * (va - vb);
                case 'grossRevenue': va = a.grossRevenue; vb = b.grossRevenue; return dir * (va - vb);
                case 'effectiveRate': va = a.effectiveRate; vb = b.effectiveRate; return dir * (va - vb);
                case 'commission': va = a.totalCommission; vb = b.totalCommission; return dir * (va - vb);
                case 'bestAlt': va = a.bestAlt.name; vb = b.bestAlt.name; return dir * va.localeCompare(vb);
                case 'altRate': va = a.bestAlt.rate; vb = b.bestAlt.rate; return dir * (va - vb);
                case 'opportunity': va = a.opportunity; vb = b.opportunity; return dir * (va - vb);
                default: return 0;
            }
        });
    }

    function wireRouteSortHeaders() {
        var headRow = document.getElementById('commRouteSortHead');
        if (!headRow) return;
        headRow.querySelectorAll('th.sortable').forEach(function (th) {
            th.addEventListener('click', function () {
                var col = th.getAttribute('data-sort');
                if (routeSortCol === col) {
                    routeSortAsc = !routeSortAsc;
                } else {
                    routeSortCol = col;
                    routeSortAsc = true;
                }
                updateRouteSortIndicators();
                applyFilters();
            });
        });
    }

    function updateRouteSortIndicators() {
        var headRow = document.getElementById('commRouteSortHead');
        if (!headRow) return;
        headRow.querySelectorAll('th.sortable').forEach(function (th) {
            var col = th.getAttribute('data-sort');
            var old = th.querySelector('.sort-indicator');
            if (old) old.remove();
            if (col === routeSortCol) {
                var indicator = document.createElement('span');
                indicator.className = 'sort-indicator';
                indicator.textContent = routeSortAsc ? ' \u25B2' : ' \u25BC';
                th.appendChild(indicator);
                th.classList.add('sort-active');
            } else {
                th.classList.remove('sort-active');
            }
        });
    }

    // ======================== HELPERS ========================

    function providerName(id) {
        if (econData.providers && econData.providers[id]) return econData.providers[id].name;
        return id;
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
                '</span></div>';
        }
        return '<div class="stat-card">' +
            '<div class="stat-label">' + label + '</div>' +
            '<div class="stat-value">' + value + '</div>' +
            changeHtml +
            '</div>';
    }

    function fmtNum(n) {
        if (n == null) return '\u2014';
        return n.toLocaleString('en-GB');
    }

    function fmtDate(dateStr) {
        if (!dateStr) return '';
        var d = new Date(dateStr + 'T00:00:00');
        return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    function esc(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.pages = window.ProductCOS.pages || {};
    window.ProductCOS.pages.commercial = { init: init };
})();
