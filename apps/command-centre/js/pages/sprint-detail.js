/**
 * Sprint Detail page — full burndown report for a single sprint.
 * Receives params.id from router, loads sprint JSON, renders stats + chart + table.
 */
(function () {
    async function init(params) {
        var sprintId = params && params.id;
        if (!sprintId) { showEmpty('No sprint specified.'); return; }

        var data = null;
        try {
            var res = await fetch('data/sprints/' + encodeURIComponent(sprintId) + '.json');
            if (!res.ok) { showEmpty('Sprint "' + esc(sprintId) + '" not found.'); return; }
            data = await res.json();
        } catch (e) {
            showEmpty('Failed to load sprint data.'); return;
        }

        // Header
        document.getElementById('sprintDetailTitle').textContent = data.name;
        document.getElementById('sprintDetailSubtitle').textContent =
            formatDateRange(data.startDate, data.endDate) + ' \u00B7 ' + (data.squad || '');

        var statusClass = data.status === 'completed' ? 'badge-done'
            : data.status === 'active' ? 'badge-inprogress' : 'badge-status';
        document.getElementById('sprintDetailBadge').innerHTML =
            '<span class="badge ' + statusClass + '">' + esc(data.status) + '</span>';

        renderStatCards(data.stats);
        renderBurndownChart(data.burndown);
        renderIssuesTable(data.issues, data.jiraBaseUrl || '');

        document.getElementById('sprintFooter').textContent =
            'Generated on ' + (data.generatedDate || '') + ' \u00B7 Data sourced from Jira (Sprint: ' + data.name + ')';
    }

    function showEmpty(message) {
        document.getElementById('sprintDetailTitle').textContent = 'Sprint Not Found';
        document.getElementById('sprintDetailSubtitle').textContent = '';
        document.getElementById('sprintStatCards').innerHTML =
            '<div style="text-align:center;padding:24px;grid-column:1/-1">' +
            '<div style="font-size:14px;color:var(--text-secondary);margin-bottom:12px">' + esc(message) + '</div>' +
            '<a href="#/sprints" style="color:var(--accent);text-decoration:none;font-weight:600">\u2190 Back to Sprints</a>' +
            '</div>';
    }

    // ======================== STAT CARDS ========================

    function renderStatCards(stats) {
        if (!stats) return;
        var container = document.getElementById('sprintStatCards');
        var order = ['committed', 'completed', 'completionRate', 'scopeChanges', 'carriedOver'];
        var html = '';

        order.forEach(function (key) {
            var s = stats[key];
            if (!s) return;
            var valueClass = s.accent ? 'stat-value accent' : 'stat-value';
            var detailHtml = '';
            if (s.detail) {
                if (s.detailClass) {
                    detailHtml = '<div class="stat-detail"><span class="' + s.detailClass + '">' + esc(s.detail) + '</span>' + (s.detailSuffix || '') + '</div>';
                } else {
                    detailHtml = '<div class="stat-detail">' + esc(s.detail) + '</div>';
                }
            }
            html += '<div class="stat-card">' +
                '<div class="stat-label">' + esc(s.label) + '</div>' +
                '<div class="' + valueClass + '">' + esc(s.value) + '</div>' +
                detailHtml +
                '</div>';
        });

        container.innerHTML = html;
    }

    // ======================== BURNDOWN CHART ========================

    function renderBurndownChart(burndown) {
        if (!burndown) return;
        var c = ProductCOS.charts.getColors();

        // Compute ideal burndown line
        var initial = burndown.initialCommitted;
        var len = burndown.dates.length;
        var idealBurndown = burndown.dates.map(function (_, i) {
            return Math.round(Math.max(0, initial - (initial / (len - 1)) * i) * 10) / 10;
        });

        ProductCOS.charts.createLineChart('sprintBurndownChart', burndown.dates, [
            {
                label: 'Total Scope',
                data: burndown.dailyScope,
                backgroundColor: c.scope,
                borderColor: c.scopeBorder,
                borderWidth: 1.5,
                borderDash: [4, 4],
                fill: true,
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0,
                order: 3,
            },
            {
                label: 'Ideal Burndown',
                data: idealBurndown,
                borderColor: c.ideal,
                borderWidth: 2,
                borderDash: [6, 4],
                fill: false,
                pointRadius: 0,
                pointHoverRadius: 4,
                tension: 0,
                order: 2,
            },
            {
                label: 'Actual Remaining',
                data: burndown.dailyRemaining,
                borderColor: c.accent,
                backgroundColor: 'rgba(255, 107, 53, 0.08)',
                borderWidth: 3,
                fill: false,
                pointRadius: 4,
                pointBackgroundColor: c.accent,
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                pointHoverRadius: 6,
                tension: 0.1,
                order: 1,
            },
        ], {
            plugins: {
                legend: { display: false },
                tooltip: Object.assign({}, ProductCOS.charts.tooltipDefaults(), {
                    callbacks: {
                        label: function (context) {
                            return context.dataset.label + ': ' + context.parsed.y + ' SP';
                        },
                        afterBody: function (tooltipItems) {
                            var idx = tooltipItems[0].dataIndex;
                            var done = burndown.dailyDone[idx];
                            return ['\nCompleted: ' + done + ' SP'];
                        },
                    },
                }),
            },
            scales: {
                x: {
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 } },
                },
                y: {
                    beginAtZero: true,
                    max: Math.ceil(Math.max.apply(null, burndown.dailyScope) / 10) * 10 + 10,
                    grid: { color: c.grid, drawBorder: false },
                    ticks: {
                        color: c.text,
                        font: { size: 11 },
                        stepSize: 10,
                        callback: function (value) { return value + ' SP'; },
                    },
                },
            },
        });
    }

    // ======================== ISSUES TABLE ========================

    function renderIssuesTable(issues, jiraBase) {
        if (!issues || !issues.length) return;

        document.getElementById('sprintTableMeta').textContent = issues.length + ' issues';

        // Sort: Carried Over first, then Completed; within group by SP desc
        var sortOrder = { 'Carried Over': 0, 'Completed': 1, 'Removed': 2 };
        var sorted = issues.slice().sort(function (a, b) {
            var oa = sortOrder[a.outcome] != null ? sortOrder[a.outcome] : 9;
            var ob = sortOrder[b.outcome] != null ? sortOrder[b.outcome] : 9;
            if (oa !== ob) return oa - ob;
            return b.sp - a.sp;
        });

        var totalSp = 0, completedSp = 0, carriedSp = 0;
        var completedCount = 0, carriedCount = 0;
        var html = '';

        sorted.forEach(function (issue) {
            totalSp += issue.sp;
            if (issue.outcome === 'Completed') { completedSp += issue.sp; completedCount++; }
            if (issue.outcome === 'Carried Over') { carriedSp += issue.sp; carriedCount++; }

            var badgeClass = issue.outcome === 'Completed' ? 'badge-done'
                : issue.outcome === 'Carried Over' ? 'badge-carried' : 'badge-removed';

            html += '<tr>' +
                '<td><a class="issue-key" href="' + esc(jiraBase) + esc(issue.key) + '" target="_blank" rel="noopener">' + esc(issue.key) + '</a></td>' +
                '<td class="issue-summary" title="' + esc(issue.summary) + '">' + esc(issue.summary) + '</td>' +
                '<td>' + esc(issue.assignee) + '</td>' +
                '<td class="sp-cell">' + (issue.sp || '\u2014') + '</td>' +
                '<td><span class="badge badge-status">' + esc(issue.status) + '</span></td>' +
                '<td><span class="badge ' + badgeClass + '">' + esc(issue.outcome) + '</span></td>' +
                '</tr>';
        });

        // Totals row
        html += '<tr class="totals-row">' +
            '<td colspan="2"><strong>Totals</strong></td>' +
            '<td></td>' +
            '<td class="sp-cell"><strong>' + totalSp + '</strong></td>' +
            '<td colspan="2">' +
                '<span class="badge badge-done">' + completedSp + ' SP done (' + completedCount + ')</span> ' +
                '<span class="badge badge-carried">' + carriedSp + ' SP carried (' + carriedCount + ')</span>' +
            '</td>' +
            '</tr>';

        document.getElementById('sprintIssueTableBody').innerHTML = html;
    }

    // ======================== HELPERS ========================

    function formatDateRange(start, end) {
        var s = new Date(start + 'T00:00:00');
        var e = new Date(end + 'T00:00:00');
        var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        return s.getDate() + ' ' + months[s.getMonth()] + ' \u2013 ' + e.getDate() + ' ' + months[e.getMonth()] + ' ' + e.getFullYear();
    }

    function esc(str) {
        if (str == null) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.pages = window.ProductCOS.pages || {};
    window.ProductCOS.pages['sprint-detail'] = { init: init };
})();
