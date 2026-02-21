/**
 * CX Journeys page — customer-first view of today's travellers.
 * Loads data from data/cx/journeys.json.
 * Features: KPIs, multi-group filter pills (status/carrier/corridor), sortable table.
 */
(function () {
    var journeyData = null;
    var allJourneys = [];
    var activeStatuses = [];
    var activeCarriers = [];
    var activeCorridors = [];
    var sortCol = null;
    var sortAsc = true;

    async function init() {
        activeStatuses = [];
        activeCarriers = [];
        activeCorridors = [];
        sortCol = null;
        sortAsc = true;

        journeyData = await ProductCOS.data.load('cx-journeys');
        if (!journeyData || !journeyData.journeys || !journeyData.journeys.length) {
            document.getElementById('app').innerHTML =
                '<div class="empty-state"><h3>No Journey Data</h3>' +
                '<p>Journey data file not found.</p></div>';
            return;
        }

        allJourneys = journeyData.journeys;
        var s = journeyData.summary;

        document.getElementById('cxjSubtitle').textContent =
            allJourneys.length + ' journeys \u00B7 ' + journeyData.date;

        renderKpis(s);
        renderFilterPills();
        renderTable(allJourneys);
        wireSortHeaders();

        document.getElementById('cxjClearFiltersBtn').addEventListener('click', function () {
            activeStatuses = [];
            activeCarriers = [];
            activeCorridors = [];
            applyFilters();
        });
    }

    // ======================== KPIs ========================

    function renderKpis(s) {
        document.getElementById('cxjKpis').innerHTML =
            kpiCard('Passengers Today', fmtNum(s.passengersToday), null, false) +
            kpiCard('Active Journeys', fmtNum(s.activeJourneys), null, false) +
            kpiCard('On-Time %', s.onTimePercent.toFixed(1) + '%', null, false) +
            kpiCard('Disrupted Journeys', fmtNum(s.disruptedJourneys), null, true);
    }

    // ======================== FILTER PILLS ========================

    function renderFilterPills() {
        // Collect unique values
        var statusCounts = {};
        var carrierCounts = {};
        var corridorCounts = {};
        allJourneys.forEach(function (j) {
            statusCounts[j.status.state] = (statusCounts[j.status.state] || 0) + 1;
            carrierCounts[j.service.carrier] = (carrierCounts[j.service.carrier] || 0) + 1;
            corridorCounts[j.route.corridor] = (corridorCounts[j.route.corridor] || 0) + 1;
        });

        var statusOrder = ['on-time', 'delayed', 'cancelled'];
        var carriers = Object.keys(carrierCounts).sort();
        var corridors = Object.keys(corridorCounts).sort(function (a, b) {
            return corridorCounts[b] - corridorCounts[a];
        });

        var html = '';

        // Status group
        html += '<div style="margin-bottom:12px"><strong style="font-size:12px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px">Status</strong></div>';
        html += '<div class="label-pills" style="margin-bottom:16px">';
        statusOrder.forEach(function (st) {
            if (!statusCounts[st]) return;
            var isActive = activeStatuses.indexOf(st) >= 0;
            html += '<button class="label-pill' + (isActive ? ' label-pill-active' : '') + '" data-group="status" data-value="' + st + '">' +
                statusLabel(st) +
                '<span class="label-pill-count">' + statusCounts[st] + '</span>' +
                '</button>';
        });
        html += '</div>';

        // Carrier group
        html += '<div style="margin-bottom:12px"><strong style="font-size:12px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px">Carrier</strong></div>';
        html += '<div class="label-pills" style="margin-bottom:16px">';
        carriers.forEach(function (cr) {
            var isActive = activeCarriers.indexOf(cr) >= 0;
            html += '<button class="label-pill' + (isActive ? ' label-pill-active' : '') + '" data-group="carrier" data-value="' + esc(cr) + '">' +
                esc(cr) +
                '<span class="label-pill-count">' + carrierCounts[cr] + '</span>' +
                '</button>';
        });
        html += '</div>';

        // Corridor group
        html += '<div style="margin-bottom:12px"><strong style="font-size:12px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px">Corridor</strong></div>';
        html += '<div class="label-pills">';
        corridors.forEach(function (cor) {
            var isActive = activeCorridors.indexOf(cor) >= 0;
            html += '<button class="label-pill' + (isActive ? ' label-pill-active' : '') + '" data-group="corridor" data-value="' + esc(cor) + '">' +
                esc(cor) +
                '<span class="label-pill-count">' + corridorCounts[cor] + '</span>' +
                '</button>';
        });
        html += '</div>';

        var container = document.getElementById('cxjFilterContainer');
        container.innerHTML = html;

        var groups = { status: activeStatuses, carrier: activeCarriers, corridor: activeCorridors };
        var totalFilters = activeStatuses.length + activeCarriers.length + activeCorridors.length;
        document.getElementById('cxjFilterMeta').textContent = totalFilters ? totalFilters + ' active' : '';

        container.querySelectorAll('.label-pill').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var group = btn.getAttribute('data-group');
                var value = btn.getAttribute('data-value');
                toggleFilter(group, value);
            });
        });
    }

    function toggleFilter(group, value) {
        var arr = group === 'status' ? activeStatuses : group === 'carrier' ? activeCarriers : activeCorridors;
        var idx = arr.indexOf(value);
        if (idx >= 0) { arr.splice(idx, 1); } else { arr.push(value); }
        applyFilters();
    }

    function applyFilters() {
        renderFilterPills();

        // Show/hide filter bar
        var totalActive = activeStatuses.length + activeCarriers.length + activeCorridors.length;
        var filterBar = document.getElementById('cxjFilterBar');
        if (totalActive > 0) {
            filterBar.style.display = '';
            var html = '';
            activeStatuses.forEach(function (v) {
                html += filterTag('status', v, statusLabel(v));
            });
            activeCarriers.forEach(function (v) {
                html += filterTag('carrier', v, v);
            });
            activeCorridors.forEach(function (v) {
                html += filterTag('corridor', v, v);
            });
            document.getElementById('cxjActiveFilters').innerHTML = html;

            document.querySelectorAll('.filter-tag-remove').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    toggleFilter(btn.getAttribute('data-group'), btn.getAttribute('data-value'));
                });
            });
        } else {
            filterBar.style.display = 'none';
        }

        // AND across groups, OR within
        var filtered = allJourneys.filter(function (j) {
            if (activeStatuses.length && activeStatuses.indexOf(j.status.state) < 0) return false;
            if (activeCarriers.length && activeCarriers.indexOf(j.service.carrier) < 0) return false;
            if (activeCorridors.length && activeCorridors.indexOf(j.route.corridor) < 0) return false;
            return true;
        });

        renderTable(filtered);
    }

    function filterTag(group, value, label) {
        return '<span class="filter-tag">' + esc(label) +
            '<button class="filter-tag-remove" data-group="' + group + '" data-value="' + esc(value) + '">&times;</button>' +
            '</span>';
    }

    function statusLabel(state) {
        switch (state) {
            case 'on-time': return 'On-Time';
            case 'delayed': return 'Delayed';
            case 'cancelled': return 'Cancelled';
            default: return state;
        }
    }

    // ======================== TABLE ========================

    function renderTable(journeys) {
        var sorted = sortJourneys(journeys);
        var totalActive = activeStatuses.length + activeCarriers.length + activeCorridors.length;

        document.getElementById('cxjTableMeta').textContent = sorted.length + ' journeys' +
            (totalActive ? ' (filtered)' : '');

        var tbody = document.getElementById('cxjTableBody');

        if (!sorted.length) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:24px">' +
                'No journeys match the selected filters</td></tr>';
            return;
        }

        tbody.innerHTML = sorted.map(function (j) {
            return '<tr>' +
                '<td><code style="font-size:12px">' + esc(j.bookingRef) + '</code></td>' +
                '<td>' + passengerBadge(j.passengerType) + '</td>' +
                '<td style="font-variant-numeric:tabular-nums">' + esc(j.service.departureTime) + '</td>' +
                '<td style="font-variant-numeric:tabular-nums">' + esc(j.service.trainNumber) + '</td>' +
                '<td>' + esc(j.service.carrier) + '</td>' +
                '<td>' + esc(j.route.origin) + ' &rarr; ' + esc(j.route.destination) + '</td>' +
                '<td>' + statusBadge(j.status) + '</td>' +
                '<td>' + weatherCell(j.weather) + '</td>' +
                '<td>' + disruptionCell(j.disruption) + '</td>' +
                '</tr>';
        }).join('');
    }

    function sortJourneys(journeys) {
        if (!sortCol) return journeys.slice();
        var dir = sortAsc ? 1 : -1;
        return journeys.slice().sort(function (a, b) {
            var va, vb;
            switch (sortCol) {
                case 'bookingRef': va = a.bookingRef; vb = b.bookingRef; return dir * va.localeCompare(vb);
                case 'passengerType': va = a.passengerType; vb = b.passengerType; return dir * va.localeCompare(vb);
                case 'departureTime': va = a.service.departureTime; vb = b.service.departureTime; return dir * va.localeCompare(vb);
                case 'carrier': va = a.service.carrier; vb = b.service.carrier; return dir * va.localeCompare(vb);
                case 'status':
                    var order = { 'cancelled': 0, 'delayed': 1, 'on-time': 2 };
                    va = order[a.status.state] != null ? order[a.status.state] : 3;
                    vb = order[b.status.state] != null ? order[b.status.state] : 3;
                    return dir * (va - vb);
                default: return 0;
            }
        });
    }

    function wireSortHeaders() {
        var headRow = document.getElementById('cxjSortHead');
        if (!headRow) return;
        headRow.querySelectorAll('th.sortable').forEach(function (th) {
            th.addEventListener('click', function () {
                var col = th.getAttribute('data-sort');
                if (sortCol === col) { sortAsc = !sortAsc; } else { sortCol = col; sortAsc = true; }
                updateSortIndicators();
                applyFilters();
            });
        });
    }

    function updateSortIndicators() {
        var headRow = document.getElementById('cxjSortHead');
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

    // ======================== CELL RENDERERS ========================

    function passengerBadge(type) {
        var colors = {
            solo: { bg: '#DBEAFE', color: '#1D4ED8' },
            couple: { bg: '#FCE7F3', color: '#BE185D' },
            family: { bg: '#D1FAE5', color: '#047857' },
            business: { bg: '#E0E7FF', color: '#4338CA' }
        };
        var c = colors[type] || { bg: '#F3F4F6', color: '#374151' };
        return '<span style="display:inline-block;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600;background:' +
            c.bg + ';color:' + c.color + '">' + esc(type) + '</span>';
    }

    function statusBadge(status) {
        var colors = {
            'on-time': { bg: '#D1FAE5', color: '#047857' },
            'delayed': { bg: '#FEF3C7', color: '#D97706' },
            'cancelled': { bg: '#FEE2E2', color: '#DC2626' }
        };
        var c = colors[status.state] || { bg: '#F3F4F6', color: '#374151' };
        var label = statusLabel(status.state);
        if (status.state === 'delayed' && status.delayMinutes) {
            label += ' +' + status.delayMinutes + 'm';
        }
        return '<span style="display:inline-block;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600;background:' +
            c.bg + ';color:' + c.color + '">' + label + '</span>';
    }

    function weatherCell(w) {
        if (!w) return '\u2014';
        var icons = {
            'sun': '\u2600\uFE0F',
            'cloud': '\u2601\uFE0F',
            'cloud-rain': '\uD83C\uDF27\uFE0F',
            'cloud-snow': '\uD83C\uDF28\uFE0F',
            'wind': '\uD83C\uDF2C\uFE0F'
        };
        var icon = icons[w.icon] || '';
        return '<span style="font-size:12px;white-space:nowrap">' + icon + ' ' + w.temp + '\u00B0C ' +
            '<span style="color:var(--text-muted)">' + esc(w.conditions) + '</span></span>';
    }

    function disruptionCell(d) {
        if (!d) return '<span style="color:var(--text-muted)">\u2014</span>';
        return '<span style="display:inline-block;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600;background:#FEE2E2;color:#DC2626">' +
            esc(d.incidentId) + '</span>' +
            '<div style="font-size:11px;color:var(--text-muted);margin-top:2px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
            esc(d.summary) + '</div>';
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

    function esc(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.pages = window.ProductCOS.pages || {};
    window.ProductCOS.pages['cx-journeys'] = { init: init };
})();
