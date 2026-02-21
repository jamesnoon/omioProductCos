/**
 * Sprints list page — shows all sprint burndown reports.
 * Links to individual sprint detail pages.
 */
(function () {
    async function init() {
        var data = await ProductCOS.data.load('sprints-index');
        if (!data || !data.sprints || !data.sprints.length) {
            document.getElementById('sprintsList').innerHTML =
                '<div class="empty-state"><h3>No Sprint Data</h3><p>Add sprint JSON files to data/sprints/.</p></div>';
            return;
        }

        var sprints = data.sprints;
        document.getElementById('sprintsSubtitle').textContent =
            sprints.length + ' sprint' + (sprints.length !== 1 ? 's' : '');

        var html = '<div class="table-card"><div class="table-wrapper"><table>' +
            '<thead><tr>' +
            '<th>Sprint</th>' +
            '<th>Dates</th>' +
            '<th>Status</th>' +
            '<th style="text-align:right">Committed</th>' +
            '<th style="text-align:right">Completed</th>' +
            '<th style="text-align:right">Issues</th>' +
            '<th>Progress</th>' +
            '</tr></thead><tbody>';

        sprints.forEach(function (s) {
            var pct = s.finalScope > 0
                ? Math.round((s.completedPoints / s.finalScope) * 100)
                : 0;
            var statusClass = s.status === 'completed' ? 'badge-done'
                : s.status === 'active' ? 'badge-inprogress'
                : 'badge-status';

            html += '<tr>' +
                '<td><a href="#/sprints/' + encodeURIComponent(s.id) + '" style="color:var(--accent);text-decoration:none;font-weight:600">' + esc(s.name) + '</a></td>' +
                '<td style="white-space:nowrap;font-size:12px;color:var(--text-secondary)">' + formatDate(s.startDate) + ' \u2013 ' + formatDate(s.endDate) + '</td>' +
                '<td><span class="badge ' + statusClass + '">' + esc(s.status) + '</span></td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + s.committedPoints + ' SP</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + s.completedPoints + ' SP</td>' +
                '<td style="text-align:right;font-variant-numeric:tabular-nums">' + s.totalIssues + '</td>' +
                '<td style="min-width:140px">' +
                    '<div class="sprint-progress">' +
                        '<div class="sprint-progress-bar" style="width:' + pct + '%"></div>' +
                    '</div>' +
                    '<div style="font-size:11px;color:var(--text-muted);margin-top:2px">' + pct + '% of scope</div>' +
                '</td>' +
                '</tr>';
        });

        html += '</tbody></table></div></div>';
        document.getElementById('sprintsList').innerHTML = html;
    }

    function formatDate(dateStr) {
        var d = new Date(dateStr + 'T00:00:00');
        var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        return d.getDate() + ' ' + months[d.getMonth()];
    }

    function esc(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.pages = window.ProductCOS.pages || {};
    window.ProductCOS.pages.sprints = { init: init };
})();
