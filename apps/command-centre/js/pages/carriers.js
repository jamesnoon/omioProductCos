/**
 * Carriers page — UK train operating company performance.
 * Reads enriched data from data/carriers/carriers.json (Notion registry + sample enrichment).
 */
(function () {
    var carrierData = null;
    var sortCol = null;
    var sortAsc = true;

    // Top carriers that have daily data (used for trend charts)
    var TOP_N_TREND = 10;

    async function init() {
        sortCol = null;
        sortAsc = true;

        carrierData = await ProductCOS.data.load('carriers');
        if (!carrierData || !carrierData.carriers || !carrierData.carriers.length) {
            document.getElementById('app').innerHTML =
                '<div class="empty-state"><h3>No Carrier Data</h3>' +
                '<p>Run <code>python3 scripts/carriers/build-carriers-json.py</code> to generate carrier data.</p></div>';
            return;
        }

        var carriers = carrierData.carriers;

        document.getElementById('carrSubtitle').textContent =
            carriers.length + ' UK carriers \u00B7 Source: Notion registry + sample enrichment';

        // Compute aggregates
        var totalBookings = 0, totalRevenue = 0, prevTotalBookings = 0, prevTotalRevenue = 0;
        var hhiSum = 0, hhiCount = 0;
        carriers.forEach(function (c) {
            totalBookings += c.sales.weekBookings;
            totalRevenue += c.sales.weekRevenue;
            prevTotalBookings += c.sales.prevWeekBookings;
            prevTotalRevenue += c.sales.prevWeekRevenue;
            if (c.competition && c.competition.avgHHI) {
                hhiSum += c.competition.avgHHI;
                hhiCount++;
            }
        });
        var avgHHI = hhiCount > 0 ? Math.round(hhiSum / hhiCount) : 0;

        renderKpis(totalBookings, prevTotalBookings, totalRevenue, prevTotalRevenue, avgHHI, carriers.length);
        renderBookingsTrend(carriers);
        renderRevenueDoughnut(carriers);
        renderMarketShare(carriers);
        renderAvgTicketBar(carriers);
        renderTable(carriers);
        wireSortHeaders();
    }

    // ======================== KPIs ========================

    function renderKpis(bookings, prevBookings, revenue, prevRevenue, avgHHI, count) {
        var bookingsWow = wow(bookings, prevBookings);
        var revenueWow = wow(revenue, prevRevenue);

        document.getElementById('carrKpis').innerHTML =
            kpiCard('Total Bookings', fmtNum(bookings), bookingsWow, false) +
            kpiCard('Total Revenue', '\u00A3' + fmtNum(Math.round(revenue)), revenueWow, false) +
            kpiCard('Avg HHI', fmtNum(avgHHI) + ' ' + hhiBadgeHtml(avgHHI), null, false) +
            kpiCard('Active Carriers', count, null, false);
    }

    // ======================== OVERVIEW CHARTS ========================

    function renderBookingsTrend(carriers) {
        // Only show carriers with dailyData
        var withDaily = carriers.filter(function (c) { return c.sales.dailyData && c.sales.dailyData.length; });
        withDaily.sort(function (a, b) { return b.sales.weekBookings - a.sales.weekBookings; });
        var top = withDaily.slice(0, TOP_N_TREND);

        var allDates = getAllDates(top);
        var labels = allDates.map(function (d) { return d.slice(5); });
        var c = ProductCOS.charts.getColors();

        var datasets = top.map(function (carrier, i) {
            return {
                label: carrier.name,
                data: allDates.map(function (date) {
                    var day = (carrier.sales.dailyData || []).find(function (d) { return d.date === date; });
                    return day ? day.bookings : 0;
                }),
                borderColor: c.palette[i % c.palette.length],
                backgroundColor: 'transparent',
                borderWidth: 2,
                pointRadius: 1,
                pointHoverRadius: 4,
                tension: 0.3,
            };
        });

        ProductCOS.charts.createLineChart('carrBookingsTrend', labels, datasets);
    }

    function renderRevenueDoughnut(carriers) {
        var sorted = carriers.slice().sort(function (a, b) { return b.sales.weekRevenue - a.sales.weekRevenue; });
        var c = ProductCOS.charts.getColors();
        ProductCOS.charts.createDoughnutChart('carrRevenueDoughnut',
            sorted.map(function (cr) { return cr.name; }),
            sorted.map(function (cr) { return cr.sales.weekRevenue; }),
            sorted.map(function (_, i) { return c.palette[i % c.palette.length]; })
        );
    }

    function renderMarketShare(carriers) {
        var sorted = carriers.slice().sort(function (a, b) { return b.sales.weekBookings - a.sales.weekBookings; });
        var c = ProductCOS.charts.getColors();
        ProductCOS.charts.createDoughnutChart('carrMarketShare',
            sorted.map(function (cr) { return cr.name; }),
            sorted.map(function (cr) { return cr.sales.weekBookings; }),
            sorted.map(function (_, i) { return c.palette[i % c.palette.length]; })
        );
    }

    function renderAvgTicketBar(carriers) {
        var c = ProductCOS.charts.getColors();
        var sorted = carriers.slice().sort(function (a, b) { return b.sales.avgTicketPrice - a.sales.avgTicketPrice; });
        ProductCOS.charts.createBarChart('carrAvgTicketBar',
            sorted.map(function (cr) { return cr.name; }),
            [{
                label: 'Avg Ticket Price',
                data: sorted.map(function (cr) { return cr.sales.avgTicketPrice; }),
                backgroundColor: sorted.map(function (_, i) { return c.palette[i % c.palette.length]; }),
                borderRadius: 4,
            }],
            {
                chartOptions: {
                    scales: {
                        y: {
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

    // ======================== TABLE ========================

    function renderTable(carriers) {
        document.getElementById('carrTableMeta').textContent = carriers.length + ' carriers';
        var sorted = sortCarriers(carriers);

        var tbody = document.getElementById('carrTableBody');
        var rows = sorted.map(function (cr) {
            var bookingsWow = wow(cr.sales.weekBookings, cr.sales.prevWeekBookings);
            var hhi = cr.competition ? cr.competition.avgHHI : 0;
            var classCount = cr.inventory ? cr.inventory.classes.length : 0;

            return '<tr>' +
                '<td><a href="#/carriers/' + encodeURIComponent(cr.id) + '" style="color:var(--accent);text-decoration:none;font-weight:600">' + esc(cr.name) + '</a></td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtNum(cr.sales.weekBookings) + '</td>' +
                '<td style="text-align:right">' + wowBadge(bookingsWow, false) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">\u00A3' + fmtNum(Math.round(cr.sales.weekRevenue)) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">\u00A3' + cr.sales.avgTicketPrice.toFixed(0) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + (cr.supply ? cr.supply.routesServed : '\u2014') + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + (cr.supply ? fmtNum(cr.supply.weeklyServices) : '\u2014') + '</td>' +
                '<td style="text-align:right">' + hhiBadgeHtml(hhi) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + classCount + '</td>' +
                '</tr>';
        });

        // Totals row
        var totalBookings = 0, totalRevenue = 0;
        carriers.forEach(function (cr) { totalBookings += cr.sales.weekBookings; totalRevenue += cr.sales.weekRevenue; });

        rows.push('<tr class="totals-row">' +
            '<td><strong>Total</strong></td>' +
            '<td style="text-align:right"><strong>' + fmtNum(totalBookings) + '</strong></td>' +
            '<td></td>' +
            '<td style="text-align:right"><strong>\u00A3' + fmtNum(Math.round(totalRevenue)) + '</strong></td>' +
            '<td></td><td></td><td></td><td></td><td></td>' +
            '</tr>');

        tbody.innerHTML = rows.join('');
    }

    function sortCarriers(carriers) {
        if (!sortCol) return carriers.slice();
        var dir = sortAsc ? 1 : -1;
        return carriers.slice().sort(function (a, b) {
            var va, vb;
            switch (sortCol) {
                case 'name': va = a.name; vb = b.name; return dir * va.localeCompare(vb);
                case 'bookings': va = a.sales.weekBookings; vb = b.sales.weekBookings; return dir * (va - vb);
                case 'revenue': va = a.sales.weekRevenue; vb = b.sales.weekRevenue; return dir * (va - vb);
                case 'avgPrice': va = a.sales.avgTicketPrice; vb = b.sales.avgTicketPrice; return dir * (va - vb);
                case 'routes': va = a.supply ? a.supply.routesServed : 0; vb = b.supply ? b.supply.routesServed : 0; return dir * (va - vb);
                case 'services': va = a.supply ? a.supply.weeklyServices : 0; vb = b.supply ? b.supply.weeklyServices : 0; return dir * (va - vb);
                case 'hhi': va = a.competition ? a.competition.avgHHI : 0; vb = b.competition ? b.competition.avgHHI : 0; return dir * (va - vb);
                case 'classes': va = a.inventory ? a.inventory.classes.length : 0; vb = b.inventory ? b.inventory.classes.length : 0; return dir * (va - vb);
                default: return 0;
            }
        });
    }

    function wireSortHeaders() {
        var headRow = document.getElementById('carrSortHead');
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
                renderTable(carrierData.carriers);
            });
        });
    }

    function updateSortIndicators() {
        var headRow = document.getElementById('carrSortHead');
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

    // ======================== HHI HELPERS ========================

    function hhiCategory(hhi) {
        if (hhi >= 10000) return { label: 'Monopoly', color: '#991B1B', bg: '#FEE2E2' };
        if (hhi > 2500) return { label: 'Concentrated', color: '#DC2626', bg: '#FEE2E2' };
        if (hhi > 1500) return { label: 'Moderate', color: '#D97706', bg: '#FEF3C7' };
        return { label: 'Competitive', color: '#059669', bg: '#D1FAE5' };
    }

    function hhiBadgeHtml(hhi) {
        var cat = hhiCategory(hhi);
        return '<span style="display:inline-block;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600;background:' +
            cat.bg + ';color:' + cat.color + '">' + fmtNum(hhi) + '</span>';
    }

    // ======================== HELPERS ========================

    function getAllDates(carriers) {
        var dateSet = {};
        carriers.forEach(function (cr) {
            (cr.sales.dailyData || []).forEach(function (d) { dateSet[d.date] = true; });
        });
        return Object.keys(dateSet).sort();
    }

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
    window.ProductCOS.pages.carriers = { init: init };
})();
