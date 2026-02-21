/**
 * Performance page — reads real BigQuery performance data.
 * Computes all KPIs from raw daily provider data.
 */
(function () {
    var perfData = null;

    async function init() {
        perfData = await ProductCOS.data.load('weekly-performance');
        if (!perfData || !perfData.providers) {
            document.getElementById('app').innerHTML =
                '<div class="empty-state"><h3>No Performance Data</h3>' +
                '<p>Run <code>/dashboard refresh weekly</code> to generate performance data.</p></div>';
            return;
        }

        var wm = perfData.weekMeta || {};
        var weekStart = wm.weekStart || wm.startDate;
        var weekEnd = wm.weekEnd || wm.endDate;
        var weekNum = wm.isoWeekNumber || wm.weekNumber;
        document.getElementById('perfSubtitle').textContent =
            'Week ' + weekNum + ', ' + (wm.isoYear || wm.year) +
            ' \u00B7 ' + fmtDate(weekStart) + ' \u2013 ' + fmtDate(weekEnd);

        // Compute week aggregates for each provider
        var providerStats = perfData.providers.map(function (p) {
            return computeProviderWeek(p, weekStart, weekEnd);
        });

        // Totals
        var totals = aggregateTotals(providerStats);
        var prevTotals = aggregateTotals(perfData.providers.map(function (p) {
            return computeProviderWeek(p, shiftWeek(weekStart, -7), shiftWeek(weekEnd, -7));
        }));

        renderKpis(totals, prevTotals);
        renderOverviewNarrative(perfData.aiAnalysis);
        renderTrendCharts(perfData.providers, weekStart);
        renderProviderMixChart(providerStats);
        renderProviderTable(providerStats);
        setupProviderDetail(perfData.providers, weekStart, weekEnd);
    }

    // ======================== COMPUTATION ========================

    function computeProviderWeek(provider, start, end) {
        var days = filterDays(provider.dailyData, start, end);
        var bookings = sum(days, 'successfulBookings');
        var failures = sum(days, 'failures');
        var soldOuts = sum(days, 'soldOuts');
        var revenue = sumNullable(days, 'grossRevenue');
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
            revenuePerBooking: bookings > 0 && revenue != null ? revenue / bookings : null,
        };
    }

    function aggregateTotals(stats) {
        return stats.reduce(function (t, s) {
            t.bookings += s.bookings;
            t.failures += s.failures;
            t.soldOuts += s.soldOuts;
            if (s.revenue != null) t.revenue = (t.revenue || 0) + s.revenue;
            t.attempts += s.attempts;
            return t;
        }, { bookings: 0, failures: 0, soldOuts: 0, revenue: null, attempts: 0 });
    }

    function filterDays(dailyData, start, end) {
        return dailyData.filter(function (d) { return d.date >= start && d.date <= end; });
    }

    function sum(days, key) {
        return days.reduce(function (s, d) { return s + (d[key] || 0); }, 0);
    }

    function sumNullable(days, key) {
        var hasValue = false;
        var total = 0;
        days.forEach(function (d) {
            if (d[key] != null) { total += d[key]; hasValue = true; }
        });
        return hasValue ? total : null;
    }

    function shiftWeek(dateStr, days) {
        var d = new Date(dateStr);
        d.setDate(d.getDate() + days);
        return d.toISOString().slice(0, 10);
    }

    function wow(current, previous) {
        if (!previous || previous === 0) return null;
        return ((current - previous) / previous) * 100;
    }

    // ======================== RENDERING ========================

    function renderKpis(totals, prev) {
        var errorRate = totals.attempts > 0 ? (totals.failures / totals.attempts) * 100 : 0;
        var prevErrorRate = prev.attempts > 0 ? (prev.failures / prev.attempts) * 100 : 0;
        var soldOutTotal = totals.bookings + totals.failures + totals.soldOuts;
        var soldOutRate = soldOutTotal > 0 ? (totals.soldOuts / soldOutTotal) * 100 : 0;

        var bookingsWow = wow(totals.bookings, prev.bookings);
        var revenueWow = totals.revenue != null && prev.revenue != null ? wow(totals.revenue, prev.revenue) : null;
        var errorDelta = errorRate - prevErrorRate;

        document.getElementById('perfKpis').innerHTML =
            kpiCard('Total Bookings', fmtNum(totals.bookings), bookingsWow, false) +
            kpiCard('Revenue', totals.revenue != null ? '\u20AC' + fmtNum(Math.round(totals.revenue)) : 'N/A', revenueWow, false) +
            kpiCard('Error Rate', errorRate.toFixed(2) + '%', errorDelta != null ? errorDelta : null, true) +
            kpiCard('Sold-Out Rate', soldOutRate.toFixed(2) + '%', null, false);
    }

    function kpiCard(label, value, change, invertColors) {
        var changeHtml = '';
        if (change != null) {
            var isPositive = change > 0;
            // For error rate, positive = bad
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

    function renderOverviewNarrative(ai) {
        if (!ai || !ai.overview) return;
        var el = document.getElementById('perfOverviewNarrative');
        el.style.display = '';
        document.getElementById('perfOverviewText').innerHTML = md(ai.overview);
        if (ai.providerBreakdown) {
            document.getElementById('perfOverviewText').innerHTML +=
                '<h3 style="font-size:13px;font-weight:600;margin:16px 0 8px;color:var(--text-primary)">Provider Breakdown</h3>' +
                md(ai.providerBreakdown);
        }
    }

    function renderTrendCharts(providers, weekStart) {
        // Get last 30 days of dates
        var allDates = getLast30Dates(providers, weekStart);
        var labels = allDates.map(function (d) {
            return d.slice(5); // MM-DD
        });

        var c = ProductCOS.charts.getColors();

        // Bookings trend — one line per provider
        var bookingsDatasets = providers.map(function (p, i) {
            return {
                label: p.name,
                data: allDates.map(function (date) {
                    var day = p.dailyData.find(function (d) { return d.date === date; });
                    return day ? day.successfulBookings : 0;
                }),
                borderColor: c.palette[i],
                backgroundColor: 'transparent',
                borderWidth: 2,
                pointRadius: 1,
                pointHoverRadius: 4,
                tension: 0.3,
            };
        });
        ProductCOS.charts.createLineChart('perfBookingsTrend', labels, bookingsDatasets);

        // Revenue trend
        var revenueDatasets = providers.map(function (p, i) {
            return {
                label: p.name,
                data: allDates.map(function (date) {
                    var day = p.dailyData.find(function (d) { return d.date === date; });
                    return day && day.grossRevenue != null ? Math.round(day.grossRevenue) : null;
                }),
                borderColor: c.palette[i],
                backgroundColor: 'transparent',
                borderWidth: 2,
                pointRadius: 1,
                pointHoverRadius: 4,
                tension: 0.3,
                spanGaps: false,
            };
        });
        ProductCOS.charts.createLineChart('perfRevenueTrend', labels, revenueDatasets, {
            scales: {
                x: {
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 } },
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

        // Error rate trend
        var errorDatasets = providers.map(function (p, i) {
            return {
                label: p.name,
                data: allDates.map(function (date) {
                    var day = p.dailyData.find(function (d) { return d.date === date; });
                    if (!day) return null;
                    var attempts = day.successfulBookings + day.failures;
                    return attempts > 0 ? ((day.failures / attempts) * 100) : 0;
                }),
                borderColor: c.palette[i],
                backgroundColor: 'transparent',
                borderWidth: 2,
                pointRadius: 1,
                pointHoverRadius: 4,
                tension: 0.3,
            };
        });

        // Add 5% threshold line
        errorDatasets.push({
            label: '5% Threshold',
            data: allDates.map(function () { return 5; }),
            borderColor: c.red,
            borderDash: [6, 4],
            borderWidth: 1.5,
            pointRadius: 0,
            pointHoverRadius: 0,
            backgroundColor: 'transparent',
        });

        ProductCOS.charts.createLineChart('perfErrorTrend', labels, errorDatasets, {
            scales: {
                x: {
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 } },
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

    function renderProviderMixChart(providerStats) {
        var c = ProductCOS.charts.getColors();
        ProductCOS.charts.createDoughnutChart('perfProviderMix',
            providerStats.map(function (p) { return p.name; }),
            providerStats.map(function (p) { return p.bookings; }),
            providerStats.map(function (_, i) { return c.palette[i]; })
        );
    }

    function renderProviderTable(providerStats) {
        document.getElementById('perfTableMeta').textContent = providerStats.length + ' providers';
        var wm = perfData.weekMeta || {};
        var weekStart = wm.weekStart || wm.startDate;
        var weekEnd = wm.weekEnd || wm.endDate;

        var tbody = document.getElementById('perfProviderBody');
        var totalBookings = 0, totalRevenue = 0, totalFailures = 0, totalAttempts = 0, totalSoldOuts = 0;

        var rows = providerStats.map(function (ps) {
            // Compute previous week for WoW
            var provider = perfData.providers.find(function (p) { return p.id === ps.id; });
            var prev = computeProviderWeek(provider, shiftWeek(weekStart, -7), shiftWeek(weekEnd, -7));
            var bookingsWow = wow(ps.bookings, prev.bookings);
            var revenueWow = ps.revenue != null && prev.revenue != null ? wow(ps.revenue, prev.revenue) : null;

            totalBookings += ps.bookings;
            totalFailures += ps.failures;
            totalAttempts += ps.attempts;
            totalSoldOuts += ps.soldOuts;
            if (ps.revenue != null) totalRevenue += ps.revenue;

            var errorClass = ps.errorRate > 5 ? 'negative' : ps.errorRate > 3 ? 'carried-text' : '';

            return '<tr>' +
                '<td><strong>' + esc(ps.name) + '</strong></td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + fmtNum(ps.bookings) + '</td>' +
                '<td style="text-align:right">' + wowBadge(bookingsWow, false) + '</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + (ps.revenue != null ? '\u20AC' + fmtNum(Math.round(ps.revenue)) : 'N/A') + '</td>' +
                '<td style="text-align:right">' + wowBadge(revenueWow, false) + '</td>' +
                '<td style="text-align:right;font-weight:600' + (errorClass ? ';color:var(--' + errorClass + ')' : '') + '">' + ps.errorRate.toFixed(2) + '%</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + ps.soldOutRate.toFixed(2) + '%</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + (ps.revenuePerBooking != null ? '\u20AC' + ps.revenuePerBooking.toFixed(2) : 'N/A') + '</td>' +
                '</tr>';
        });

        // Totals row
        var totalErrorRate = totalAttempts > 0 ? (totalFailures / totalAttempts) * 100 : 0;
        var totalSoldOutRate = (totalBookings + totalFailures + totalSoldOuts) > 0
            ? (totalSoldOuts / (totalBookings + totalFailures + totalSoldOuts)) * 100 : 0;

        rows.push('<tr class="totals-row">' +
            '<td><strong>Total</strong></td>' +
            '<td style="text-align:right"><strong>' + fmtNum(totalBookings) + '</strong></td>' +
            '<td></td>' +
            '<td style="text-align:right"><strong>\u20AC' + fmtNum(Math.round(totalRevenue)) + '</strong></td>' +
            '<td></td>' +
            '<td style="text-align:right"><strong>' + totalErrorRate.toFixed(2) + '%</strong></td>' +
            '<td style="text-align:right"><strong>' + totalSoldOutRate.toFixed(2) + '%</strong></td>' +
            '<td></td>' +
            '</tr>');

        tbody.innerHTML = rows.join('');
    }

    // ======================== PROVIDER DETAIL ========================

    function setupProviderDetail(providers, weekStart, weekEnd) {
        var select = document.getElementById('perfProviderSelect');
        select.innerHTML = providers.map(function (p) {
            return '<option value="' + p.id + '">' + esc(p.name) + '</option>';
        }).join('');

        select.addEventListener('change', function () {
            renderProviderDetail(providers, select.value, weekStart, weekEnd);
        });

        // Render first provider
        if (providers.length) {
            renderProviderDetail(providers, providers[0].id, weekStart, weekEnd);
        }
    }

    function renderProviderDetail(providers, providerId, weekStart, weekEnd) {
        var provider = providers.find(function (p) { return p.id === providerId; });
        if (!provider) return;

        var stats = computeProviderWeek(provider, weekStart, weekEnd);
        var prev = computeProviderWeek(provider, shiftWeek(weekStart, -7), shiftWeek(weekEnd, -7));

        // Provider KPIs
        var bookingsWow = wow(stats.bookings, prev.bookings);
        var revenueWow = stats.revenue != null && prev.revenue != null ? wow(stats.revenue, prev.revenue) : null;
        var errorDelta = stats.errorRate - prev.errorRate;

        document.getElementById('perfProviderKpis').innerHTML =
            kpiCard('Bookings', fmtNum(stats.bookings), bookingsWow, false) +
            kpiCard('Revenue', stats.revenue != null ? '\u20AC' + fmtNum(Math.round(stats.revenue)) : 'N/A', revenueWow, false) +
            kpiCard('Error Rate', stats.errorRate.toFixed(2) + '%', errorDelta, true) +
            kpiCard('\u20AC/Booking', stats.revenuePerBooking != null ? '\u20AC' + stats.revenuePerBooking.toFixed(2) : 'N/A', null, false);

        // Provider daily chart — last 30 days
        var allDates = getLast30Dates([provider], weekStart);
        var labels = allDates.map(function (d) { return d.slice(5); });
        var c = ProductCOS.charts.getColors();

        var dayData = allDates.map(function (date) {
            return provider.dailyData.find(function (d) { return d.date === date; }) || {};
        });

        ProductCOS.charts.createBarChart('perfProviderChart', labels, [
            {
                label: 'Bookings',
                data: dayData.map(function (d) { return d.successfulBookings || 0; }),
                backgroundColor: c.palette[0] + '99',
                borderRadius: 2,
            },
            {
                label: 'Failures',
                data: dayData.map(function (d) { return d.failures || 0; }),
                backgroundColor: c.red + '99',
                borderRadius: 2,
            },
            {
                label: 'Sold Outs',
                data: dayData.map(function (d) { return d.soldOuts || 0; }),
                backgroundColor: c.yellow + '99',
                borderRadius: 2,
            },
        ], { stacked: true });

        // Error rate trend
        var errorData = dayData.map(function (d) {
            var attempts = (d.successfulBookings || 0) + (d.failures || 0);
            return attempts > 0 ? ((d.failures || 0) / attempts) * 100 : 0;
        });

        ProductCOS.charts.createLineChart('perfProviderErrorChart', labels, [
            {
                label: 'Error Rate',
                data: errorData,
                borderColor: c.accent,
                backgroundColor: c.accentLight,
                borderWidth: 2,
                pointRadius: 2,
                pointHoverRadius: 5,
                pointBackgroundColor: c.accent,
                fill: true,
                tension: 0.3,
            },
            {
                label: '5% Threshold',
                data: allDates.map(function () { return 5; }),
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
                    ticks: { color: c.text, font: { size: 11 } },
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

        // Provider narrative
        var narrEl = document.getElementById('perfProviderNarrative');
        if (provider.aiAnalysis) {
            narrEl.style.display = '';
            document.getElementById('perfProviderAnalysisText').innerHTML = md(provider.aiAnalysis);
        } else {
            narrEl.style.display = 'none';
        }
    }

    // ======================== HELPERS ========================

    function getLast30Dates(providers, weekEnd) {
        // Collect all unique dates, filter to last 30 from weekEnd
        var dateSet = {};
        providers.forEach(function (p) {
            p.dailyData.forEach(function (d) { dateSet[d.date] = true; });
        });
        var dates = Object.keys(dateSet).sort();
        var endIdx = dates.indexOf(weekEnd);
        if (endIdx < 0) endIdx = dates.length - 1;
        var startIdx = Math.max(0, endIdx - 29);
        return dates.slice(startIdx, endIdx + 1);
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

    function fmtDate(dateStr) {
        if (!dateStr) return '';
        var d = new Date(dateStr + 'T00:00:00');
        return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    }

    /** Minimal markdown: bold, line breaks */
    function md(text) {
        if (!text) return '';
        return esc(text)
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\n/g, '<br>');
    }

    function esc(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.pages = window.ProductCOS.pages || {};
    window.ProductCOS.pages.performance = { init: init };
})();
