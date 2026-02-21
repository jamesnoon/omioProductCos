/**
 * Board page — Sprint health from existing ptl-team data.
 */
(function () {
    var JIRA_BASE = 'https://omio.atlassian.net/browse/';

    // Status category from config
    var STATUS_MAP = {
        'To Do': 'todo', 'Open': 'todo', 'Backlog': 'todo', 'New': 'todo', 'TO REFINE': 'todo',
        'In Progress': 'inProgress', 'In Review': 'inProgress', 'In Development': 'inProgress',
        'BLOCKED': 'blocked', 'BLOCKED BY PROVIDER': 'blocked',
        'Done': 'done', 'Closed': 'done', 'Resolved': 'done', "WON'T DO": 'done',
    };

    function categorise(status) {
        return STATUS_MAP[status] || 'todo';
    }

    function badgeForCategory(cat) {
        switch (cat) {
            case 'done': return 'badge-done';
            case 'inProgress': return 'badge-inprogress';
            case 'blocked': return 'badge-blocked';
            default: return 'badge-todo';
        }
    }

    function daysSince(dateStr) {
        if (!dateStr) return 0;
        var d = new Date(dateStr);
        var now = new Date();
        return Math.floor((now - d) / (1000 * 60 * 60 * 24));
    }

    async function init() {
        var sprintData = await ProductCOS.data.load('sprint-issues');
        var indexData = await ProductCOS.data.load('sprint-index');

        if (!sprintData || !sprintData.items) {
            document.getElementById('app').innerHTML =
                '<div class="empty-state"><h3>No Sprint Data</h3><p>Run <code>/ptl-team pull</code> to fetch sprint data.</p></div>';
            return;
        }

        var items = Object.values(sprintData.items);
        var sprintName = sprintData.sprintName || 'Current Sprint';

        // Subtitle
        if (indexData && indexData.activeSprint) {
            var s = indexData.activeSprint;
            var start = new Date(s.startDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
            var end = new Date(s.endDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
            document.getElementById('boardSubtitle').textContent = sprintName + ' \u00B7 ' + start + ' \u2013 ' + end;
        } else {
            document.getElementById('boardSubtitle').textContent = sprintName;
        }

        // Compute stats
        var totalSP = 0, doneSP = 0, inProgressSP = 0, blockedSP = 0, todoSP = 0;
        var blockedItems = [];

        items.forEach(function (item) {
            var sp = item.storyPoints || 0;
            var cat = item.statusCategory || categorise(item.status);
            totalSP += sp;
            if (cat === 'done') doneSP += sp;
            else if (cat === 'inProgress' && (item.status === 'BLOCKED' || item.status === 'BLOCKED BY PROVIDER')) {
                blockedSP += sp;
                blockedItems.push(item);
            } else if (cat === 'inProgress') inProgressSP += sp;
            else todoSP += sp;

            // Also catch explicit BLOCKED statusCategory
            if (item.status === 'BLOCKED' || item.status === 'BLOCKED BY PROVIDER') {
                if (!blockedItems.includes(item)) blockedItems.push(item);
            }
        });

        var completionPct = totalSP > 0 ? Math.round((doneSP / totalSP) * 100) : 0;

        // Render stat cards
        document.getElementById('boardStats').innerHTML =
            statCard('Total SP', totalSP, items.length + ' issues') +
            statCard('Done', doneSP, completionPct + '% complete', true) +
            statCard('In Progress', inProgressSP, '') +
            statCard('Blocked', blockedSP + ' SP', blockedItems.length + ' issues') +
            statCard('To Do', todoSP, '');

        document.getElementById('boardTableMeta').textContent = items.length + ' issues';

        // Sort: blocked first, then in-progress, then todo, then done; by SP desc
        var sortOrder = { blocked: 0, inProgress: 1, todo: 2, done: 3 };
        var sorted = items.slice().sort(function (a, b) {
            var catA = getCatForSort(a), catB = getCatForSort(b);
            var oa = sortOrder[catA] !== undefined ? sortOrder[catA] : 9;
            var ob = sortOrder[catB] !== undefined ? sortOrder[catB] : 9;
            if (oa !== ob) return oa - ob;
            return (b.storyPoints || 0) - (a.storyPoints || 0);
        });

        // Render table
        var tbody = document.getElementById('boardTableBody');
        var html = '';
        sorted.forEach(function (item) {
            var cat = getCatForSort(item);
            var badgeCls = badgeForCategory(cat);
            html += '<tr>' +
                '<td><a class="issue-key" href="' + JIRA_BASE + item.key + '" target="_blank" rel="noopener">' + item.key + '</a></td>' +
                '<td class="issue-summary" title="' + esc(item.summary) + '">' + esc(item.summary) + '</td>' +
                '<td>' + (item.assignee || '<span style="color:var(--text-muted)">Unassigned</span>') + '</td>' +
                '<td class="sp-cell">' + (item.storyPoints || '&mdash;') + '</td>' +
                '<td><span class="badge ' + badgeCls + '">' + item.status + '</span></td>' +
                '<td style="font-size:12px;color:var(--text-muted)">' + (item.epicSummary || '&mdash;') + '</td>' +
                '</tr>';
        });

        // Totals
        html += '<tr class="totals-row">' +
            '<td colspan="2"><strong>Totals</strong></td>' +
            '<td></td>' +
            '<td class="sp-cell"><strong>' + totalSP + '</strong></td>' +
            '<td colspan="2">' +
            '<span class="badge badge-done">' + doneSP + ' SP done</span>&nbsp;' +
            '<span class="badge badge-inprogress">' + inProgressSP + ' SP in progress</span>&nbsp;' +
            '<span class="badge badge-blocked">' + blockedSP + ' SP blocked</span>' +
            '</td></tr>';

        tbody.innerHTML = html;

        // Workload chart
        renderWorkloadChart(items);

        // Status distribution chart
        renderStatusChart(todoSP, inProgressSP, doneSP, blockedSP);

        // Blockers section
        renderBlockers(blockedItems);
    }

    function getCatForSort(item) {
        if (item.status === 'BLOCKED' || item.status === 'BLOCKED BY PROVIDER') return 'blocked';
        return item.statusCategory || categorise(item.status);
    }

    function renderWorkloadChart(items) {
        var engineers = {};
        items.forEach(function (item) {
            var name = item.assignee || 'Unassigned';
            if (!engineers[name]) engineers[name] = { done: 0, inProgress: 0, todo: 0, blocked: 0 };
            var sp = item.storyPoints || 0;
            var cat = getCatForSort(item);
            if (cat === 'done') engineers[name].done += sp;
            else if (cat === 'blocked') engineers[name].blocked += sp;
            else if (cat === 'inProgress') engineers[name].inProgress += sp;
            else engineers[name].todo += sp;
        });

        // Remove unassigned if empty, sort by total
        var names = Object.keys(engineers).sort(function (a, b) {
            var ta = engineers[a].done + engineers[a].inProgress + engineers[a].todo + engineers[a].blocked;
            var tb = engineers[b].done + engineers[b].inProgress + engineers[b].todo + engineers[b].blocked;
            return tb - ta;
        });

        var c = ProductCOS.charts.getColors();
        ProductCOS.charts.createBarChart('workloadChart', names, [
            { label: 'Done', data: names.map(function (n) { return engineers[n].done; }), backgroundColor: c.green },
            { label: 'In Progress', data: names.map(function (n) { return engineers[n].inProgress; }), backgroundColor: c.blue },
            { label: 'To Do', data: names.map(function (n) { return engineers[n].todo; }), backgroundColor: c.text + '40' },
            { label: 'Blocked', data: names.map(function (n) { return engineers[n].blocked; }), backgroundColor: c.red },
        ], { stacked: true });
    }

    function renderStatusChart(todo, inProgress, done, blocked) {
        var c = ProductCOS.charts.getColors();
        ProductCOS.charts.createDoughnutChart('statusChart',
            ['Done', 'In Progress', 'To Do', 'Blocked'],
            [done, inProgress, todo, blocked],
            [c.green, c.blue, c.text + '60', c.red]
        );
    }

    function renderBlockers(blockedItems) {
        var section = document.getElementById('blockersSection');
        if (!blockedItems.length) {
            section.innerHTML = '';
            return;
        }
        var html = '<div class="blockers-section"><h2>Blocked Items (' + blockedItems.length + ')</h2>';
        blockedItems.forEach(function (item) {
            var age = daysSince(item.updated);
            html += '<div class="blocker-item">' +
                '<div class="blocker-info">' +
                '<a class="issue-key" href="' + JIRA_BASE + item.key + '" target="_blank">' + item.key + '</a>' +
                '<span class="blocker-summary">' + esc(item.summary) + '</span>' +
                '</div>' +
                '<div class="blocker-meta">' +
                (item.assignee || 'Unassigned') + ' &middot; ' +
                (item.storyPoints || 0) + ' SP &middot; ' +
                '<span class="badge badge-blocked">' + item.status + '</span>' +
                '</div></div>';
        });
        html += '</div>';
        section.innerHTML = html;
    }

    function statCard(label, value, detail, accent) {
        return '<div class="stat-card">' +
            '<div class="stat-label">' + label + '</div>' +
            '<div class="stat-value' + (accent ? ' accent' : '') + '">' + value + '</div>' +
            (detail ? '<div class="stat-detail">' + detail + '</div>' : '') +
            '</div>';
    }

    function esc(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.pages = window.ProductCOS.pages || {};
    window.ProductCOS.pages.board = { init: init };
})();
