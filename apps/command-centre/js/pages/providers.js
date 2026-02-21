/**
 * Providers page — full-period API provider deep analytics.
 * Reads real data from weekly-performance (same as Performance page).
 * Focus: full-period analysis, cross-provider comparisons, deeper drilldowns.
 */
(function () {
    var perfData = null;
    var allDates = [];
    var providerFullStats = [];
    var sortCol = null;
    var sortAsc = true;

    async function init() {
        sortCol = null;
        sortAsc = true;

        perfData = await ProductCOS.data.load('weekly-performance');
        if (!perfData || !perfData.providers) {
            document.getElementById('app').innerHTML =
                '<div class="empty-state"><h3>No Provider Data</h3>' +
                '<p>Run <code>/dashboard refresh weekly</code> to generate performance data.</p></div>';
            return;
        }

        // Collect all dates across all providers (full period)
        var dateSet = {};
        perfData.providers.forEach(function (p) {
            p.dailyData.forEach(function (d) { dateSet[d.date] = true; });
        });
        allDates = Object.keys(dateSet).sort();

        var wm = perfData.weekMeta || {};
        document.getElementById('provSubtitle').textContent =
            'Full period analysis \u00B7 ' + allDates.length + ' days \u00B7 ' +
            fmtDate(allDates[0]) + ' \u2013 ' + fmtDate(allDates[allDates.length - 1]);

        // Compute full-period stats per provider
        providerFullStats = perfData.providers.map(function (p) {
            return computeFullPeriod(p);
        });

        // Totals for KPIs
        var totalBookings = 0, totalRevenue = 0, totalFailures = 0, totalAttempts = 0, totalSoldOuts = 0;
        providerFullStats.forEach(function (s) {
            totalBookings += s.bookings;
            totalFailures += s.failures;
            totalAttempts += s.attempts;
            totalSoldOuts += s.soldOuts;
            if (s.revenue != null) totalRevenue += s.revenue;
        });
        var avgErrorRate = totalAttempts > 0 ? (totalFailures / totalAttempts) * 100 : 0;
        var rpb = totalBookings > 0 ? totalRevenue / totalBookings : 0;

        renderKpis(totalBookings, totalRevenue, avgErrorRate, rpb, perfData.providers.length);
        renderBookingsStacked();
        renderRevenueLines();
        renderErrorComparison();
        renderWeeklyShare();
        renderRpbTrend();
        renderSoldOutComparison();
        renderTable();
        wireSortHeaders();
        setupProviderDetail();
    }

    // ======================== COMPUTATION ========================

    function computeFullPeriod(provider) {
        var days = provider.dailyData;
        var bookings = 0, failures = 0, soldOuts = 0, revenue = null, peakDay = '', peakBookings = 0;
        days.forEach(function (d) {
            bookings += d.successfulBookings || 0;
            failures += d.failures || 0;
            soldOuts += d.soldOuts || 0;
            if (d.grossRevenue != null) revenue = (revenue || 0) + d.grossRevenue;
            if ((d.successfulBookings || 0) > peakBookings) {
                peakBookings = d.successfulBookings;
                peakDay = d.date;
            }
        });
        var attempts = bookings + failures;
        return {
            id: provider.id,
            name: provider.name,
            bookings: bookings,
            failures: failures,
            soldOuts: soldOuts,
            revenue: revenue,
            attempts: attempts,
            errorRate: attempts > 0 ? (failures / attempts) * 100 : 0,
            soldOutRate: (bookings + failures + soldOuts) > 0
                ? (soldOuts / (bookings + failures + soldOuts)) * 100 : 0,
            rpb: bookings > 0 && revenue != null ? revenue / bookings : null,
            peakDay: peakDay,
            peakBookings: peakBookings,
        };
    }

    function getDayData(provider, date) {
        return provider.dailyData.find(function (d) { return d.date === date; }) || {};
    }

    // ======================== KPIs ========================

    function renderKpis(bookings, revenue, errorRate, rpb, providerCount) {
        document.getElementById('provKpis').innerHTML =
            kpiCard('Total Bookings', fmtNum(bookings), null, false) +
            kpiCard('Total Revenue', '\u20AC' + fmtNum(Math.round(revenue)), null, false) +
            kpiCard('Avg Error Rate', errorRate.toFixed(2) + '%', null, false) +
            kpiCard('\u20AC/Booking', '\u20AC' + rpb.toFixed(2), null, false);
    }

    // ======================== CHARTS ========================

    function renderBookingsStacked() {
        var labels = allDates.map(function (d) { return d.slice(5); });
        var c = ProductCOS.charts.getColors();

        var datasets = perfData.providers.map(function (p, i) {
            return {
                label: p.name,
                data: allDates.map(function (date) {
                    var day = getDayData(p, date);
                    return day.successfulBookings || 0;
                }),
                backgroundColor: c.palette[i % c.palette.length] + '99',
                borderColor: c.palette[i % c.palette.length],
                borderWidth: 1,
                fill: true,
                pointRadius: 0,
                pointHoverRadius: 3,
                tension: 0.3,
            };
        });

        ProductCOS.charts.createLineChart('provBookingsStacked', labels, datasets, {
            scales: {
                x: {
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 }, maxTicksLimit: 15 },
                },
                y: {
                    stacked: true,
                    beginAtZero: true,
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 } },
                },
            },
        });
    }

    function renderRevenueLines() {
        var labels = allDates.map(function (d) { return d.slice(5); });
        var c = ProductCOS.charts.getColors();

        var datasets = perfData.providers.map(function (p, i) {
            return {
                label: p.name,
                data: allDates.map(function (date) {
                    var day = getDayData(p, date);
                    return day.grossRevenue != null ? Math.round(day.grossRevenue) : null;
                }),
                borderColor: c.palette[i % c.palette.length],
                backgroundColor: 'transparent',
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0.3,
                spanGaps: false,
            };
        });

        ProductCOS.charts.createLineChart('provRevenueLines', labels, datasets, {
            scales: {
                x: {
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 }, maxTicksLimit: 15 },
                },
                y: {
                    beginAtZero: true,
                    grid: { color: c.grid, drawBorder: false },
                    ticks: {
                        color: c.text, font: { size: 11 },
                        callback: function (v) { return '\u20AC' + (v / 1000).toFixed(0) + 'K'; },
                    },
                },
            },
        });
    }

    function renderErrorComparison() {
        var labels = allDates.map(function (d) { return d.slice(5); });
        var c = ProductCOS.charts.getColors();

        // 7-day rolling average per provider
        var datasets = perfData.providers.map(function (p, i) {
            var dailyErrors = allDates.map(function (date) {
                var day = getDayData(p, date);
                var attempts = (day.successfulBookings || 0) + (day.failures || 0);
                return attempts > 0 ? ((day.failures || 0) / attempts) * 100 : null;
            });

            // Compute 7-day rolling average
            var rollingAvg = dailyErrors.map(function (_, idx) {
                var start = Math.max(0, idx - 6);
                var window = dailyErrors.slice(start, idx + 1).filter(function (v) { return v != null; });
                if (!window.length) return null;
                var sum = window.reduce(function (s, v) { return s + v; }, 0);
                return sum / window.length;
            });

            return {
                label: p.name + ' (7d avg)',
                data: rollingAvg,
                borderColor: c.palette[i % c.palette.length],
                backgroundColor: 'transparent',
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0.3,
            };
        });

        // 5% threshold line
        datasets.push({
            label: '5% Threshold',
            data: allDates.map(function () { return 5; }),
            borderColor: c.red,
            borderDash: [6, 4],
            borderWidth: 1.5,
            pointRadius: 0,
            pointHoverRadius: 0,
            backgroundColor: 'transparent',
        });

        ProductCOS.charts.createLineChart('provErrorComparison', labels, datasets, {
            scales: {
                x: {
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 }, maxTicksLimit: 15 },
                },
                y: {
                    beginAtZero: true,
                    grid: { color: c.grid, drawBorder: false },
                    ticks: {
                        color: c.text, font: { size: 11 },
                        callback: function (v) { return v.toFixed(0) + '%'; },
                    },
                },
            },
        });
    }

    function renderWeeklyShare() {
        var c = ProductCOS.charts.getColors();

        // Group dates into ISO weeks
        var weeks = {};
        allDates.forEach(function (dateStr) {
            var d = new Date(dateStr + 'T00:00:00');
            var weekLabel = getISOWeekLabel(d);
            if (!weeks[weekLabel]) weeks[weekLabel] = [];
            weeks[weekLabel].push(dateStr);
        });

        var weekLabels = Object.keys(weeks).sort();

        var datasets = perfData.providers.map(function (p, i) {
            return {
                label: p.name,
                data: weekLabels.map(function (wk) {
                    var dates = weeks[wk];
                    var provBookings = 0;
                    dates.forEach(function (date) {
                        var day = getDayData(p, date);
                        provBookings += day.successfulBookings || 0;
                    });
                    // Total across all providers for this week
                    var weekTotal = 0;
                    perfData.providers.forEach(function (pp) {
                        dates.forEach(function (date) {
                            var day = getDayData(pp, date);
                            weekTotal += day.successfulBookings || 0;
                        });
                    });
                    return weekTotal > 0 ? (provBookings / weekTotal) * 100 : 0;
                }),
                backgroundColor: c.palette[i % c.palette.length] + 'CC',
                borderRadius: 2,
            };
        });

        ProductCOS.charts.createBarChart('provWeeklyShare', weekLabels, datasets, {
            stacked: true,
            chartOptions: {
                scales: {
                    y: {
                        stacked: true,
                        beginAtZero: true,
                        max: 100,
                        grid: { color: c.grid, drawBorder: false },
                        ticks: {
                            color: c.text, font: { size: 11 },
                            callback: function (v) { return v + '%'; },
                        },
                    },
                },
            },
        });
    }

    function renderRpbTrend() {
        var labels = allDates.map(function (d) { return d.slice(5); });
        var c = ProductCOS.charts.getColors();

        var datasets = perfData.providers.map(function (p, i) {
            return {
                label: p.name,
                data: allDates.map(function (date) {
                    var day = getDayData(p, date);
                    var bookings = day.successfulBookings || 0;
                    return bookings > 0 && day.grossRevenue != null
                        ? Math.round(day.grossRevenue / bookings * 100) / 100
                        : null;
                }),
                borderColor: c.palette[i % c.palette.length],
                backgroundColor: 'transparent',
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0.3,
                spanGaps: false,
            };
        });

        ProductCOS.charts.createLineChart('provRpbTrend', labels, datasets, {
            scales: {
                x: {
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 }, maxTicksLimit: 15 },
                },
                y: {
                    beginAtZero: false,
                    grid: { color: c.grid, drawBorder: false },
                    ticks: {
                        color: c.text, font: { size: 11 },
                        callback: function (v) { return '\u20AC' + v.toFixed(0); },
                    },
                },
            },
        });
    }

    function renderSoldOutComparison() {
        var c = ProductCOS.charts.getColors();

        var datasets = perfData.providers.map(function (p, i) {
            var labels = allDates.map(function (d) { return d.slice(5); });

            // 7-day rolling average of sold-out rate
            var dailyRates = allDates.map(function (date) {
                var day = getDayData(p, date);
                var total = (day.successfulBookings || 0) + (day.failures || 0) + (day.soldOuts || 0);
                return total > 0 ? ((day.soldOuts || 0) / total) * 100 : null;
            });

            var rollingAvg = dailyRates.map(function (_, idx) {
                var start = Math.max(0, idx - 6);
                var window = dailyRates.slice(start, idx + 1).filter(function (v) { return v != null; });
                if (!window.length) return null;
                return window.reduce(function (s, v) { return s + v; }, 0) / window.length;
            });

            return {
                label: p.name,
                data: rollingAvg,
                borderColor: c.palette[i % c.palette.length],
                backgroundColor: 'transparent',
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0.3,
            };
        });

        var labels = allDates.map(function (d) { return d.slice(5); });
        ProductCOS.charts.createLineChart('provSoldOutComparison', labels, datasets, {
            scales: {
                x: {
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 }, maxTicksLimit: 15 },
                },
                y: {
                    beginAtZero: true,
                    grid: { color: c.grid, drawBorder: false },
                    ticks: {
                        color: c.text, font: { size: 11 },
                        callback: function (v) { return v.toFixed(1) + '%'; },
                    },
                },
            },
        });
    }

    // ======================== TABLE ========================

    function renderTable() {
        document.getElementById('provTableMeta').textContent = providerFullStats.length + ' providers \u00B7 ' + allDates.length + ' days';

        var sorted = sortProviders(providerFullStats);
        var tbody = document.getElementById('provTableBody');

        var rows = sorted.map(function (s) {
            var errorClass = s.errorRate > 5 ? 'negative' : s.errorRate > 3 ? 'carried-text' : '';

            return '<tr>' +
                '<td><strong>' + esc(s.name) + '</strong></td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtNum(s.bookings) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + (s.revenue != null ? '\u20AC' + fmtNum(Math.round(s.revenue)) : 'N/A') + '</td>' +
                '<td style="text-align:right;font-weight:600' + (errorClass ? ';color:var(--' + errorClass + ')' : '') + '">' + s.errorRate.toFixed(2) + '%</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + s.soldOutRate.toFixed(2) + '%</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + (s.rpb != null ? '\u20AC' + s.rpb.toFixed(2) : 'N/A') + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtDate(s.peakDay) + ' (' + fmtNum(s.peakBookings) + ')' + '</td>' +
                '</tr>';
        });

        // Totals
        var tb = 0, tr = 0, tf = 0, ta = 0, tso = 0;
        providerFullStats.forEach(function (s) {
            tb += s.bookings; tf += s.failures; ta += s.attempts; tso += s.soldOuts;
            if (s.revenue != null) tr += s.revenue;
        });

        rows.push('<tr class="totals-row">' +
            '<td><strong>Total</strong></td>' +
            '<td style="text-align:right"><strong>' + fmtNum(tb) + '</strong></td>' +
            '<td style="text-align:right"><strong>\u20AC' + fmtNum(Math.round(tr)) + '</strong></td>' +
            '<td style="text-align:right"><strong>' + (ta > 0 ? (tf / ta * 100).toFixed(2) : '0') + '%</strong></td>' +
            '<td style="text-align:right"><strong>' + ((tb + tf + tso) > 0 ? (tso / (tb + tf + tso) * 100).toFixed(2) : '0') + '%</strong></td>' +
            '<td style="text-align:right"><strong>' + (tb > 0 ? '\u20AC' + (tr / tb).toFixed(2) : 'N/A') + '</strong></td>' +
            '<td></td>' +
            '</tr>');

        tbody.innerHTML = rows.join('');
    }

    function sortProviders(stats) {
        if (!sortCol) return stats.slice();
        var dir = sortAsc ? 1 : -1;
        return stats.slice().sort(function (a, b) {
            var va, vb;
            switch (sortCol) {
                case 'name': va = a.name; vb = b.name; return dir * va.localeCompare(vb);
                case 'bookings': va = a.bookings; vb = b.bookings; return dir * (va - vb);
                case 'revenue': va = a.revenue || 0; vb = b.revenue || 0; return dir * (va - vb);
                case 'errorRate': va = a.errorRate; vb = b.errorRate; return dir * (va - vb);
                case 'soldOutRate': va = a.soldOutRate; vb = b.soldOutRate; return dir * (va - vb);
                case 'rpb': va = a.rpb || 0; vb = b.rpb || 0; return dir * (va - vb);
                case 'peakDay': va = a.peakBookings; vb = b.peakBookings; return dir * (va - vb);
                default: return 0;
            }
        });
    }

    function wireSortHeaders() {
        var headRow = document.getElementById('provSortHead');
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
                renderTable();
            });
        });
    }

    function updateSortIndicators() {
        var headRow = document.getElementById('provSortHead');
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

    // ======================== PROVIDER DETAIL ========================

    function setupProviderDetail() {
        var select = document.getElementById('provProviderSelect');
        select.innerHTML = perfData.providers.map(function (p) {
            return '<option value="' + p.id + '">' + esc(p.name) + '</option>';
        }).join('');

        select.addEventListener('change', function () {
            renderProviderDetail(select.value);
        });

        if (perfData.providers.length) {
            renderProviderDetail(perfData.providers[0].id);
        }
    }

    function renderProviderDetail(providerId) {
        var provider = perfData.providers.find(function (p) { return p.id === providerId; });
        if (!provider) return;

        var stats = computeFullPeriod(provider);

        // Detail KPIs
        document.getElementById('provDetailKpis').innerHTML =
            kpiCard('Total Bookings', fmtNum(stats.bookings), null, false) +
            kpiCard('Revenue', stats.revenue != null ? '\u20AC' + fmtNum(Math.round(stats.revenue)) : 'N/A', null, false) +
            kpiCard('Error Rate', stats.errorRate.toFixed(2) + '%', null, false) +
            kpiCard('\u20AC/Booking', stats.rpb != null ? '\u20AC' + stats.rpb.toFixed(2) : 'N/A', null, false);

        // Day-of-week chart
        renderDowChart(provider);

        // Rolling error chart
        renderDetailErrorChart(provider);

        // 14-day breakdown table
        renderDetailTable(provider);
    }

    function renderDowChart(provider) {
        var c = ProductCOS.charts.getColors();
        var dowNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        var dowTotals = [0, 0, 0, 0, 0, 0, 0];
        var dowCounts = [0, 0, 0, 0, 0, 0, 0];

        provider.dailyData.forEach(function (d) {
            var date = new Date(d.date + 'T00:00:00');
            var dow = date.getDay();
            dowTotals[dow] += d.successfulBookings || 0;
            dowCounts[dow]++;
        });

        var avgByDow = dowTotals.map(function (total, i) {
            return dowCounts[i] > 0 ? Math.round(total / dowCounts[i]) : 0;
        });

        ProductCOS.charts.createBarChart('provDowChart', dowNames, [{
            label: 'Avg Daily Bookings',
            data: avgByDow,
            backgroundColor: c.accent,
            borderRadius: 4,
        }]);
    }

    function renderDetailErrorChart(provider) {
        var c = ProductCOS.charts.getColors();
        var dates = provider.dailyData.map(function (d) { return d.date; }).sort();
        var labels = dates.map(function (d) { return d.slice(5); });

        var dailyErrors = dates.map(function (date) {
            var day = provider.dailyData.find(function (d) { return d.date === date; }) || {};
            var attempts = (day.successfulBookings || 0) + (day.failures || 0);
            return attempts > 0 ? ((day.failures || 0) / attempts) * 100 : 0;
        });

        // 7-day rolling average
        var rollingAvg = dailyErrors.map(function (_, idx) {
            var start = Math.max(0, idx - 6);
            var window = dailyErrors.slice(start, idx + 1);
            return window.reduce(function (s, v) { return s + v; }, 0) / window.length;
        });

        ProductCOS.charts.createLineChart('provDetailErrorChart', labels, [
            {
                label: 'Daily Error Rate',
                data: dailyErrors,
                borderColor: c.accent + '66',
                backgroundColor: 'transparent',
                borderWidth: 1,
                pointRadius: 1,
                pointHoverRadius: 3,
                tension: 0.3,
            },
            {
                label: '7-Day Rolling Avg',
                data: rollingAvg,
                borderColor: c.accent,
                backgroundColor: c.accentLight,
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 4,
                fill: true,
                tension: 0.3,
            },
            {
                label: '5% Threshold',
                data: dates.map(function () { return 5; }),
                borderColor: c.red,
                borderDash: [6, 4],
                borderWidth: 1.5,
                pointRadius: 0,
                backgroundColor: 'transparent',
            },
        ], {
            scales: {
                x: {
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 }, maxTicksLimit: 15 },
                },
                y: {
                    beginAtZero: true,
                    grid: { color: c.grid, drawBorder: false },
                    ticks: {
                        color: c.text, font: { size: 11 },
                        callback: function (v) { return v.toFixed(0) + '%'; },
                    },
                },
            },
        });
    }

    function renderDetailTable(provider) {
        var dates = provider.dailyData.map(function (d) { return d.date; }).sort().reverse().slice(0, 14);
        var tbody = document.getElementById('provDetailTableBody');

        tbody.innerHTML = dates.map(function (date) {
            var day = provider.dailyData.find(function (d) { return d.date === date; }) || {};
            var bookings = day.successfulBookings || 0;
            var failures = day.failures || 0;
            var soldOuts = day.soldOuts || 0;
            var attempts = bookings + failures;
            var errorRate = attempts > 0 ? (failures / attempts) * 100 : 0;
            var errorClass = errorRate > 5 ? 'negative' : errorRate > 3 ? 'carried-text' : '';

            return '<tr>' +
                '<td>' + fmtDate(date) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtNum(bookings) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtNum(failures) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtNum(soldOuts) + '</td>' +
                '<td style="text-align:right;font-weight:600' + (errorClass ? ';color:var(--' + errorClass + ')' : '') + '">' + errorRate.toFixed(2) + '%</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + (day.grossRevenue != null ? '\u20AC' + fmtNum(Math.round(day.grossRevenue)) : 'N/A') + '</td>' +
                '</tr>';
        }).join('');
    }

    // ======================== HELPERS ========================

    function getISOWeekLabel(date) {
        // Simple ISO week label: "W01", "W02", etc.
        var d = new Date(date);
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
        var week1 = new Date(d.getFullYear(), 0, 4);
        var weekNum = 1 + Math.round(((d - week1) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
        return 'W' + (weekNum < 10 ? '0' : '') + weekNum;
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
                arrow + ' ' + sign + change.toFixed(1) + (label.indexOf('Rate') >= 0 ? 'pp' : '%') +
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

    function fmtDate(dateStr) {
        if (!dateStr) return '';
        var d = new Date(dateStr + 'T00:00:00');
        return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    }

    function esc(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.pages = window.ProductCOS.pages || {};
    window.ProductCOS.pages.providers = { init: init };
})();
