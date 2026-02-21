/**
 * Home page — KPI cards, attention flags, charts.
 * Uses data/command-centre/home/ JSON. Falls back to sample data.
 */
(function () {
    var JIRA_BASE = 'https://omio.atlassian.net/browse/';

    var SAMPLE_KPIS = {
        isSample: true,
        date: '2026-02-19',
        kpis: [
            { label: 'Traffic (B2C)', value: '142K', change: '+3.2%', direction: 'up' },
            { label: 'Traffic (Uber/B2B)', value: '38K', change: '-1.1%', direction: 'down' },
            { label: 'Revenue', value: '\u20AC24.8K', change: '+5.4%', direction: 'up' },
            { label: 'Bookings', value: '2,847', change: '+2.1%', direction: 'up' },
            { label: 'Conversion', value: '1.58%', change: '+0.04pp', direction: 'up' },
        ],
        channelBreakdown: {
            labels: ['B2C Web', 'B2C App', 'Uber', 'B2B Partners'],
            data: [98000, 44000, 28000, 10000],
        },
        carrierRevenue: {
            labels: ['Assertis (UK Rail)', 'Silverrail', 'NEX', 'Benerail', 'Eurostar', 'Other'],
            data: [9200, 5100, 3800, 2900, 2100, 1700],
        },
    };

    var SAMPLE_FLAGS = {
        isSample: true,
        flags: [
            { severity: 'high', category: 'Blocked Ticket', title: 'UKI-4052 blocked >14 days', detail: 'Brightline spike blocked awaiting provider response', link: 'UKI-4052' },
            { severity: 'high', category: 'Blocked Ticket', title: 'UKI-4050 blocked >14 days', detail: 'Amtrak spike blocked awaiting SSL onboarding', link: 'UKI-4050' },
            { severity: 'medium', category: 'Integration', title: 'Benerail 423 errors elevated', detail: 'UKI-4630 investigating spike in technical cancellations', link: 'UKI-4630' },
            { severity: 'medium', category: 'Blocked Ticket', title: 'UKI-4538 blocked by provider', detail: 'NEX carrier name change awaiting provider action', link: 'UKI-4538' },
            { severity: 'low', category: 'Sprint Health', title: '4 blocked items in sprint', detail: '19 SP blocked out of total sprint scope', link: null },
        ],
    };

    async function init() {
        var kpiData = await ProductCOS.data.load('daily-kpis');
        var flagData = await ProductCOS.data.load('attention-flags');

        var kpis = kpiData || SAMPLE_KPIS;
        var flags = flagData || SAMPLE_FLAGS;
        var isSample = kpis.isSample || flags.isSample;

        // Show sample banner
        var banner = document.getElementById('homeSampleBanner');
        if (banner) banner.style.display = isSample ? '' : 'none';

        // KPI cards
        var kpiHtml = '';
        (kpis.kpis || []).forEach(function (k) {
            var dirClass = k.direction === 'up' ? 'positive' : k.direction === 'down' ? 'negative' : 'neutral';
            var arrow = k.direction === 'up' ? '\u25B2' : k.direction === 'down' ? '\u25BC' : '';
            kpiHtml += '<div class="stat-card">' +
                '<div class="stat-label">' + k.label + '</div>' +
                '<div class="stat-value">' + k.value + '</div>' +
                '<div class="stat-detail"><span class="' + dirClass + '">' + arrow + ' ' + (k.change || '') + '</span> WoW</div>' +
                '</div>';
        });
        document.getElementById('homeKpis').innerHTML = kpiHtml;

        // Charts
        if (kpis.channelBreakdown) {
            ProductCOS.charts.createDoughnutChart('trafficChannelChart',
                kpis.channelBreakdown.labels,
                kpis.channelBreakdown.data
            );
        }

        if (kpis.carrierRevenue) {
            var c = ProductCOS.charts.getColors();
            ProductCOS.charts.createBarChart('revenueCarrierChart',
                kpis.carrierRevenue.labels,
                [{ label: 'Revenue (\u20AC)', data: kpis.carrierRevenue.data, backgroundColor: c.accent }],
                { horizontal: true }
            );
        }

        // Booking heatmap from performance data
        await renderBookingHeatmap();

        // Attention flags table
        var flagItems = flags.flags || [];
        document.getElementById('flagsMeta').textContent = flagItems.length + ' items';
        var tbody = document.getElementById('flagsTableBody');

        if (!flagItems.length) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px">No attention flags</td></tr>';
        } else {
            tbody.innerHTML = flagItems.map(function (f) {
                var sevCls = f.severity === 'high' ? 'badge-high' : f.severity === 'medium' ? 'badge-medium' : 'badge-low';
                var link = f.link ? '<a class="issue-key" href="' + JIRA_BASE + f.link + '" target="_blank">' + f.link + '</a>' : '&mdash;';
                return '<tr>' +
                    '<td><span class="badge ' + sevCls + '">' + f.severity + '</span></td>' +
                    '<td>' + esc(f.category) + '</td>' +
                    '<td><strong>' + esc(f.title) + '</strong></td>' +
                    '<td style="font-size:12px;color:var(--text-secondary)">' + esc(f.detail) + '</td>' +
                    '<td>' + link + '</td>' +
                    '</tr>';
            }).join('');
        }
    }

    async function renderBookingHeatmap() {
        var dailyData = await ProductCOS.data.load('bookings-daily');
        if (!dailyData || !dailyData.data || !dailyData.data.length) return;

        // Build date → bookings map from the full 2-year dataset
        var dayMap = {};
        dailyData.data.forEach(function (d) {
            dayMap[d.date] = d.bookings;
        });

        // Show the most recent year of data with YoY change
        // Find the latest date and go back ~365 days for the display window
        var allDates = Object.keys(dayMap).sort();
        var latestDate = allDates[allDates.length - 1];
        var oneYearAgo = shiftDate(latestDate, -364);

        // Filter to the display year only
        var displayDates = allDates.filter(function (d) { return d >= oneYearAgo; });

        // Compute YoY change for each day in the display window
        var yoyData = [];
        var totalChange = 0;
        var changeCount = 0;
        var positiveCount = 0;

        displayDates.forEach(function (date) {
            // Compare to the same date one year prior (365 days, or 366 for leap year)
            var priorDate = getYearAgoDate(date);
            var prior = dayMap[priorDate];
            // Try ±1 day if exact match missing (handles leap year boundary)
            if (prior == null) prior = dayMap[shiftDate(priorDate, -1)];
            if (prior == null) prior = dayMap[shiftDate(priorDate, 1)];

            if (prior != null && prior > 0) {
                var change = ((dayMap[date] - prior) / prior) * 100;
                yoyData.push({ date: date, value: change });
                totalChange += change;
                changeCount++;
                if (change > 0) positiveCount++;
            }
        });

        if (!yoyData.length) return;

        var avgChange = changeCount > 0 ? totalChange / changeCount : 0;
        var firstDate = yoyData[0].date;
        var lastDate = yoyData[yoyData.length - 1].date;
        var sign = avgChange >= 0 ? '+' : '';
        var summaryColor = avgChange >= 0 ? '#059669' : '#DC2626';
        var weeksCount = Math.ceil(yoyData.length / 7);

        // Today's date for the "now" gap marker
        var today = new Date();
        var todayStr = today.getFullYear() + '-' +
            (today.getMonth() < 9 ? '0' : '') + (today.getMonth() + 1) + '-' +
            (today.getDate() < 10 ? '0' : '') + today.getDate();

        ProductCOS.heatmap.create('homeHeatmap', {
            title: 'Bookings vs Same Period Last Year',
            subtitle: 'Daily YoY change \u00B7 ' + fmtDateShort(firstDate) + ' \u2014 ' + fmtDateShort(lastDate),
            summaryValue: sign + avgChange.toFixed(1) + '%',
            summaryLabel: 'avg. YoY change (' + weeksCount + 'w)',
            summaryColor: summaryColor,
            data: yoyData,
            colorMode: 'diverging',
            todayDate: todayStr,
            valueFormat: function (v) {
                var s = v >= 0 ? '+' : '';
                return s + v.toFixed(1) + '% YoY';
            },
            legend: { lowLabel: 'Decline', highLabel: 'Growth' },
        });
    }

    function getYearAgoDate(dateStr) {
        var parts = dateStr.split('-');
        var y = parseInt(parts[0], 10) - 1;
        var m = parseInt(parts[1], 10);
        var d = parseInt(parts[2], 10);
        // Handle Feb 29 → Feb 28 when prior year is not a leap year
        if (m === 2 && d === 29) {
            var isLeap = (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);
            if (!isLeap) d = 28;
        }
        return y + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
    }

    function shiftDate(dateStr, days) {
        var d = new Date(dateStr + 'T00:00:00');
        d.setDate(d.getDate() + days);
        var m = d.getMonth() + 1;
        var day = d.getDate();
        return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
    }

    function fmtDateShort(dateStr) {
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
    window.ProductCOS.pages.home = { init: init };
})();
