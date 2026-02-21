/**
 * Weekly Performance page — commercial meeting view.
 * Uses data/command-centre/weekly/ JSON. Falls back to sample data.
 */
(function () {

    var SAMPLE_PERFORMANCE = {
        isSample: true,
        weekEnding: '2026-02-16',
        summary: {
            searches: { value: '1.26M', change: '+4.1%', direction: 'up' },
            bookings: { value: '19,842', change: '+2.8%', direction: 'up' },
            revenue: { value: '\u20AC168K', change: '+5.2%', direction: 'up' },
            conversion: { value: '1.57%', change: '+0.03pp', direction: 'up' },
        },
        dailyTrend: {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            searches: [195000, 188000, 182000, 191000, 178000, 142000, 130000],
            bookings: [3200, 3050, 2980, 3100, 2850, 2380, 2282],
        },
        channels: {
            labels: ['B2C', 'Uber/B2B'],
            searches: [980000, 280000],
            bookings: [16200, 3642],
        },
        carriers: [
            { name: 'Assertis (UK Rail)', searches: 620000, bookings: 9800, revenue: 64000, conversion: '1.58%', wow: '+3.2%', direction: 'up' },
            { name: 'Silverrail', searches: 210000, bookings: 3400, revenue: 35000, conversion: '1.62%', wow: '+1.8%', direction: 'up' },
            { name: 'NEX', searches: 145000, bookings: 2100, revenue: 25000, conversion: '1.45%', wow: '-0.5%', direction: 'down' },
            { name: 'Benerail', searches: 98000, bookings: 1600, revenue: 18000, conversion: '1.63%', wow: '+4.1%', direction: 'up' },
            { name: 'Eurostar', searches: 85000, bookings: 1200, revenue: 14000, conversion: '1.41%', wow: '+2.2%', direction: 'up' },
            { name: 'Other', searches: 102000, bookings: 1742, revenue: 12000, conversion: '1.71%', wow: '+0.8%', direction: 'up' },
        ],
    };

    var SAMPLE_NARRATIVE = {
        isSample: true,
        headline: 'Solid week with UK Rail leading growth',
        summary: 'Overall positive week across the UK Coverage portfolio. Traffic up 4.1% WoW driven primarily by B2C web growth and a seasonal uptick in UK domestic rail searches. Conversion held steady with a marginal improvement of +0.03pp. Revenue grew 5.2% WoW, outpacing traffic growth due to higher average booking values on Silverrail routes.',
        highlights: [
            'Assertis UK Rail searches up 3.2% — strongest weekday performance since January',
            'Benerail conversion improved significantly (+4.1% WoW) following error mapping fixes',
            'Eurostar routes showing recovery after Continental train migration',
        ],
        concerns: [
            'NEX traffic dipped 0.5% — monitoring infrastructure change impact (UKI-4709)',
            'Samtrafiken not yet live — follow-up features blocked (UKI-4815)',
            'Brightline search implementation still in progress — US search availability lagging',
        ],
    };

    async function init() {
        var perfData = await ProductCOS.data.load('weekly-performance');
        var narrData = await ProductCOS.data.load('weekly-narrative');

        var perf = perfData || SAMPLE_PERFORMANCE;
        var narr = narrData || SAMPLE_NARRATIVE;
        var isSample = perf.isSample || narr.isSample;

        // Show sample banner
        var banner = document.getElementById('weeklySampleBanner');
        if (banner) banner.style.display = isSample ? '' : 'none';

        if (perf.weekEnding) {
            document.getElementById('weeklySubtitle').textContent = 'Week ending ' + perf.weekEnding + ' \u00B7 Commercial meeting view';
        }

        // Summary KPI cards
        var summary = perf.summary || {};
        var kpiHtml = '';
        var kpiOrder = [
            { key: 'searches', label: 'Total Searches' },
            { key: 'bookings', label: 'Bookings' },
            { key: 'revenue', label: 'Revenue' },
            { key: 'conversion', label: 'Conversion' },
        ];
        kpiOrder.forEach(function (k) {
            var d = summary[k.key] || {};
            var dirClass = d.direction === 'up' ? 'positive' : d.direction === 'down' ? 'negative' : 'neutral';
            var arrow = d.direction === 'up' ? '\u25B2' : d.direction === 'down' ? '\u25BC' : '';
            kpiHtml += '<div class="stat-card">' +
                '<div class="stat-label">' + k.label + '</div>' +
                '<div class="stat-value">' + (d.value || '—') + '</div>' +
                '<div class="stat-detail"><span class="' + dirClass + '">' + arrow + ' ' + (d.change || '') + '</span> WoW</div>' +
                '</div>';
        });
        document.getElementById('weeklyKpis').innerHTML = kpiHtml;

        // Daily trend chart
        if (perf.dailyTrend) {
            var c = ProductCOS.charts.getColors();
            ProductCOS.charts.createLineChart('weeklyTrendChart',
                perf.dailyTrend.labels,
                [
                    {
                        label: 'Searches',
                        data: perf.dailyTrend.searches,
                        borderColor: c.blue,
                        backgroundColor: c.blueLight,
                        borderWidth: 2,
                        pointRadius: 4,
                        pointBackgroundColor: c.blue,
                        tension: 0.3,
                        yAxisID: 'y',
                    },
                    {
                        label: 'Bookings',
                        data: perf.dailyTrend.bookings,
                        borderColor: c.accent,
                        backgroundColor: c.accentLight,
                        borderWidth: 2,
                        pointRadius: 4,
                        pointBackgroundColor: c.accent,
                        tension: 0.3,
                        yAxisID: 'y1',
                    },
                ],
                {
                    scales: {
                        x: {
                            grid: { color: c.grid, drawBorder: false },
                            ticks: { color: c.text, font: { size: 11 } },
                        },
                        y: {
                            type: 'linear',
                            display: true,
                            position: 'left',
                            beginAtZero: false,
                            grid: { color: c.grid, drawBorder: false },
                            ticks: {
                                color: c.text, font: { size: 11 },
                                callback: function (v) { return (v / 1000).toFixed(0) + 'K'; },
                            },
                            title: { display: true, text: 'Searches', color: c.text },
                        },
                        y1: {
                            type: 'linear',
                            display: true,
                            position: 'right',
                            beginAtZero: false,
                            grid: { drawOnChartArea: false },
                            ticks: { color: c.text, font: { size: 11 } },
                            title: { display: true, text: 'Bookings', color: c.text },
                        },
                    },
                }
            );
        }

        // Channel breakdown chart
        if (perf.channels) {
            var c = ProductCOS.charts.getColors();
            ProductCOS.charts.createBarChart('weeklyChannelChart',
                perf.channels.labels,
                [
                    { label: 'Searches', data: perf.channels.searches, backgroundColor: c.blue },
                    { label: 'Bookings', data: perf.channels.bookings, backgroundColor: c.accent },
                ],
                {}
            );
        }

        // Carrier table
        var carriers = perf.carriers || [];
        document.getElementById('weeklyTableMeta').textContent = carriers.length + ' carriers';
        var tbody = document.getElementById('weeklyCarrierBody');
        tbody.innerHTML = carriers.map(function (cr) {
            var dirClass = cr.direction === 'up' ? 'positive' : cr.direction === 'down' ? 'negative' : 'neutral';
            var arrow = cr.direction === 'up' ? '\u25B2' : cr.direction === 'down' ? '\u25BC' : '';
            return '<tr>' +
                '<td><strong>' + esc(cr.name) + '</strong></td>' +
                '<td class="sp-cell">' + formatNum(cr.searches) + '</td>' +
                '<td class="sp-cell">' + formatNum(cr.bookings) + '</td>' +
                '<td class="sp-cell">\u20AC' + formatNum(cr.revenue) + '</td>' +
                '<td class="sp-cell">' + (cr.conversion || '') + '</td>' +
                '<td class="sp-cell"><span class="' + dirClass + '">' + arrow + ' ' + (cr.wow || '') + '</span></td>' +
                '</tr>';
        }).join('');

        // Narrative card
        renderNarrative(narr);
    }

    function renderNarrative(narr) {
        var el = document.getElementById('weeklyNarrative');
        if (!narr || !narr.headline) { el.innerHTML = ''; return; }

        var html = '<div class="narrative-card">' +
            '<h2>Weekly Assessment</h2>' +
            '<div class="headline">' + esc(narr.headline) + '</div>' +
            '<p>' + esc(narr.summary) + '</p>';

        if (narr.highlights && narr.highlights.length) {
            html += '<h3 style="font-size:13px;font-weight:600;margin:12px 0 6px;color:var(--text-primary)">Key Highlights</h3><ul>';
            narr.highlights.forEach(function (h) { html += '<li>' + esc(h) + '</li>'; });
            html += '</ul>';
        }

        if (narr.concerns && narr.concerns.length) {
            html += '<h3 style="font-size:13px;font-weight:600;margin:12px 0 6px;color:var(--removed-text)">Concerns</h3><ul class="concerns">';
            narr.concerns.forEach(function (c) { html += '<li>' + esc(c) + '</li>'; });
            html += '</ul>';
        }

        html += '</div>';
        el.innerHTML = html;
    }

    function formatNum(n) {
        if (n == null) return '—';
        return n.toLocaleString('en-GB');
    }

    function esc(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.pages = window.ProductCOS.pages || {};
    window.ProductCOS.pages.weekly = { init: init };
})();
