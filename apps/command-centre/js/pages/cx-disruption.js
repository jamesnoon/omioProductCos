/**
 * Network Disruption page — national-level disruption view.
 * Loads data from data/cx/disruption.json.
 * Features: KPIs, 4 charts, incidents table (sortable), weather alerts, engineering works.
 */
(function () {
    var disruptionData = null;
    var sortCol = null;
    var sortAsc = true;

    async function init() {
        sortCol = null;
        sortAsc = true;

        disruptionData = await ProductCOS.data.load('cx-disruption');
        if (!disruptionData || !disruptionData.incidents) {
            document.getElementById('app').innerHTML =
                '<div class="empty-state"><h3>No Disruption Data</h3>' +
                '<p>Disruption data file not found.</p></div>';
            return;
        }

        var s = disruptionData.summary;
        document.getElementById('cxdSubtitle').textContent =
            disruptionData.incidents.length + ' active incidents \u00B7 ' + disruptionData.date;

        renderKpis(s);
        renderCarrierBar(disruptionData.incidents);
        renderCorridorBar(disruptionData.incidents);
        renderTypeDoughnut(disruptionData.incidents);
        renderSeverityDoughnut(disruptionData.incidents);
        renderIncidentsTable(disruptionData.incidents);
        renderWeatherTable(disruptionData.weatherAlerts || []);
        renderEngTable(disruptionData.engineeringWorks || []);
        wireSortHeaders();
    }

    // ======================== KPIs ========================

    function renderKpis(s) {
        document.getElementById('cxdKpis').innerHTML =
            kpiCard('Active Incidents', fmtNum(s.activeIncidents), null, true) +
            kpiCard('Affected Routes', fmtNum(s.affectedRoutes), null, true) +
            kpiCard('Delayed Services', fmtNum(s.delayedServices), null, true) +
            kpiCard('Cancelled Services', fmtNum(s.cancelledServices), null, true);
    }

    // ======================== CHARTS ========================

    function renderCarrierBar(incidents) {
        var carrierCount = {};
        incidents.forEach(function (inc) {
            (inc.affectedCarriers || []).forEach(function (cr) {
                carrierCount[cr] = (carrierCount[cr] || 0) + 1;
            });
        });
        var sorted = Object.keys(carrierCount).sort(function (a, b) { return carrierCount[b] - carrierCount[a]; });
        var c = ProductCOS.charts.getColors();
        ProductCOS.charts.createBarChart('cxdCarrierBar',
            sorted,
            [{
                label: 'Incidents',
                data: sorted.map(function (cr) { return carrierCount[cr]; }),
                backgroundColor: c.red,
                borderRadius: 4,
            }],
            { horizontal: true }
        );
    }

    function renderCorridorBar(incidents) {
        var corridorCount = {};
        incidents.forEach(function (inc) {
            if (inc.corridor) corridorCount[inc.corridor] = (corridorCount[inc.corridor] || 0) + 1;
        });
        var sorted = Object.keys(corridorCount).sort(function (a, b) { return corridorCount[b] - corridorCount[a]; });
        var c = ProductCOS.charts.getColors();
        ProductCOS.charts.createBarChart('cxdCorridorBar',
            sorted,
            [{
                label: 'Incidents',
                data: sorted.map(function (cor) { return corridorCount[cor]; }),
                backgroundColor: c.yellow,
                borderRadius: 4,
            }],
            { horizontal: true }
        );
    }

    function renderTypeDoughnut(incidents) {
        var typeCount = {};
        incidents.forEach(function (inc) {
            typeCount[inc.type] = (typeCount[inc.type] || 0) + 1;
        });
        var types = Object.keys(typeCount).sort(function (a, b) { return typeCount[b] - typeCount[a]; });
        var c = ProductCOS.charts.getColors();
        ProductCOS.charts.createDoughnutChart('cxdTypeDoughnut',
            types.map(function (t) { return typeLabel(t); }),
            types.map(function (t) { return typeCount[t]; }),
            types.map(function (_, i) { return c.palette[i % c.palette.length]; })
        );
    }

    function renderSeverityDoughnut(incidents) {
        var sevCount = { severe: 0, moderate: 0, minor: 0 };
        incidents.forEach(function (inc) {
            if (sevCount[inc.severity] != null) sevCount[inc.severity]++;
        });
        var order = ['severe', 'moderate', 'minor'];
        var labels = order.filter(function (s) { return sevCount[s] > 0; });
        var sevColors = { severe: '#DC2626', moderate: '#D97706', minor: '#059669' };
        ProductCOS.charts.createDoughnutChart('cxdSeverityDoughnut',
            labels.map(function (s) { return s.charAt(0).toUpperCase() + s.slice(1); }),
            labels.map(function (s) { return sevCount[s]; }),
            labels.map(function (s) { return sevColors[s]; })
        );
    }

    // ======================== INCIDENTS TABLE ========================

    function renderIncidentsTable(incidents) {
        var sorted = sortIncidents(incidents);
        document.getElementById('cxdIncidentsMeta').textContent = sorted.length + ' incidents';

        document.getElementById('cxdIncidentsBody').innerHTML = sorted.map(function (inc) {
            return '<tr>' +
                '<td>' + severityBadge(inc.severity) + '</td>' +
                '<td>' + typeBadge(inc.type) + '</td>' +
                '<td><strong>' + esc(inc.title) + '</strong></td>' +
                '<td style="font-size:12px">' + (inc.affectedRoutes || []).length + ' routes</td>' +
                '<td style="font-size:12px">' + esc((inc.affectedCarriers || []).join(', ')) + '</td>' +
                '<td style="font-variant-numeric:tabular-nums">' + esc(inc.startTime) + '</td>' +
                '<td style="font-variant-numeric:tabular-nums">' + esc(inc.expectedEnd) + '</td>' +
                '<td style="font-size:12px;max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(inc.description) + '">' + esc(inc.description) + '</td>' +
                '</tr>';
        }).join('');
    }

    function sortIncidents(incidents) {
        if (!sortCol) return incidents.slice();
        var dir = sortAsc ? 1 : -1;
        return incidents.slice().sort(function (a, b) {
            var va, vb;
            switch (sortCol) {
                case 'severity':
                    var sevOrder = { severe: 0, moderate: 1, minor: 2 };
                    va = sevOrder[a.severity] != null ? sevOrder[a.severity] : 3;
                    vb = sevOrder[b.severity] != null ? sevOrder[b.severity] : 3;
                    return dir * (va - vb);
                case 'type': va = a.type; vb = b.type; return dir * va.localeCompare(vb);
                case 'title': va = a.title; vb = b.title; return dir * va.localeCompare(vb);
                case 'startTime': va = a.startTime; vb = b.startTime; return dir * va.localeCompare(vb);
                case 'expectedEnd': va = a.expectedEnd; vb = b.expectedEnd; return dir * va.localeCompare(vb);
                default: return 0;
            }
        });
    }

    function wireSortHeaders() {
        var headRow = document.getElementById('cxdIncidentsSortHead');
        if (!headRow) return;
        headRow.querySelectorAll('th.sortable').forEach(function (th) {
            th.addEventListener('click', function () {
                var col = th.getAttribute('data-sort');
                if (sortCol === col) { sortAsc = !sortAsc; } else { sortCol = col; sortAsc = true; }
                updateSortIndicators();
                renderIncidentsTable(disruptionData.incidents);
            });
        });
    }

    function updateSortIndicators() {
        var headRow = document.getElementById('cxdIncidentsSortHead');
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

    // ======================== WEATHER TABLE ========================

    function renderWeatherTable(alerts) {
        document.getElementById('cxdWeatherMeta').textContent = alerts.length + ' alerts';
        document.getElementById('cxdWeatherBody').innerHTML = alerts.map(function (a) {
            return '<tr>' +
                '<td>' + weatherLevelBadge(a.level) + '</td>' +
                '<td>' + esc(a.region) + '</td>' +
                '<td>' + esc(a.type) + '</td>' +
                '<td style="font-size:12px;max-width:300px">' + esc(a.description) + '</td>' +
                '<td style="font-variant-numeric:tabular-nums;font-size:12px">' + fmtDateTime(a.validFrom) + '</td>' +
                '<td style="font-variant-numeric:tabular-nums;font-size:12px">' + fmtDateTime(a.validUntil) + '</td>' +
                '</tr>';
        }).join('');
    }

    // ======================== ENGINEERING TABLE ========================

    function renderEngTable(works) {
        document.getElementById('cxdEngMeta').textContent = works.length + ' works';
        document.getElementById('cxdEngBody').innerHTML = works.map(function (w) {
            return '<tr>' +
                '<td><strong>' + esc(w.location) + '</strong></td>' +
                '<td style="font-size:12px;max-width:280px">' + esc(w.description) + '</td>' +
                '<td style="font-size:12px">' + esc((w.affectedCarriers || []).join(', ')) + '</td>' +
                '<td style="font-variant-numeric:tabular-nums;font-size:12px;white-space:nowrap">' + esc(w.startDate) + ' \u2013 ' + esc(w.endDate) + '</td>' +
                '<td style="font-size:12px">' + esc(w.impact) + '</td>' +
                '</tr>';
        }).join('');
    }

    // ======================== BADGE HELPERS ========================

    function severityBadge(sev) {
        var colors = {
            severe: { bg: '#FEE2E2', color: '#DC2626' },
            moderate: { bg: '#FEF3C7', color: '#D97706' },
            minor: { bg: '#D1FAE5', color: '#059669' }
        };
        var c = colors[sev] || { bg: '#F3F4F6', color: '#374151' };
        return '<span style="display:inline-block;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600;background:' +
            c.bg + ';color:' + c.color + '">' + (sev ? sev.charAt(0).toUpperCase() + sev.slice(1) : '') + '</span>';
    }

    function typeBadge(type) {
        return '<span class="badge badge-status" style="font-size:10px">' + typeLabel(type) + '</span>';
    }

    function typeLabel(type) {
        var labels = {
            signal: 'Signal', weather: 'Weather', engineering: 'Engineering',
            trespass: 'Trespass', staff: 'Staff', delay: 'Delay', cancellation: 'Cancellation'
        };
        return labels[type] || type;
    }

    function weatherLevelBadge(level) {
        var colors = {
            red: { bg: '#FEE2E2', color: '#DC2626' },
            amber: { bg: '#FEF3C7', color: '#D97706' },
            yellow: { bg: '#FEF9C3', color: '#A16207' }
        };
        var c = colors[level] || { bg: '#F3F4F6', color: '#374151' };
        return '<span style="display:inline-block;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600;background:' +
            c.bg + ';color:' + c.color + '">' + (level ? level.charAt(0).toUpperCase() + level.slice(1) : '') + '</span>';
    }

    // ======================== HELPERS ========================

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

    function fmtNum(n) {
        if (n == null) return '\u2014';
        return n.toLocaleString('en-GB');
    }

    function fmtDateTime(isoStr) {
        if (!isoStr) return '\u2014';
        try {
            var d = new Date(isoStr);
            return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        } catch (e) { return esc(isoStr); }
    }

    function esc(str) {
        if (!str) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.pages = window.ProductCOS.pages || {};
    window.ProductCOS.pages['cx-disruption'] = { init: init };
})();
