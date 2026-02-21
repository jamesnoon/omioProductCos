/**
 * Backlog page — unified view of all backlog items and epics.
 * Reads data/ptl-team/backlog.json and epics.json.
 * Features: label summary, multi-select label filtering.
 */
(function () {
    var JIRA_BASE = 'https://omio.atlassian.net/browse/';

    // State
    var allItems = [];
    var activeLabels = []; // currently selected label filters
    var sortCol = null;    // current sort column key
    var sortAsc = true;    // sort direction

    function daysSince(dateStr) {
        if (!dateStr) return 0;
        var d = new Date(dateStr);
        var now = new Date();
        return Math.floor((now - d) / (1000 * 60 * 60 * 24));
    }

    function formatAge(days) {
        if (days < 1) return 'Today';
        if (days < 7) return days + 'd';
        if (days < 30) return Math.floor(days / 7) + 'w';
        if (days < 365) return Math.floor(days / 30) + 'mo';
        return Math.floor(days / 365) + 'y';
    }

    function priorityBadgeClass(priority) {
        if (!priority) return 'badge-status';
        var p = priority.toLowerCase();
        if (p.indexOf('critical') >= 0 || p.indexOf('p1') >= 0 || p === 'highest') return 'badge-high';
        if (p === 'high') return 'badge-behind';
        if (p === 'medium') return 'badge-status';
        if (p === 'low' || p === 'lowest') return 'badge-on-track';
        return 'badge-status';
    }

    function statusBadgeClass(statusCat) {
        if (!statusCat) return 'badge-todo';
        if (statusCat === 'done') return 'badge-done';
        if (statusCat === 'inProgress') return 'badge-inprogress';
        return 'badge-todo';
    }

    var PRIO_ORDER = { 'Critical (P1)': 0, 'Highest': 1, 'High': 2, 'Medium': 3, 'Low': 4, 'Lowest': 5 };
    var STATUS_ORDER = { 'BLOCKED': 0, 'BLOCKED BY PROVIDER': 0, 'In Progress': 1, 'In Review': 1, 'In Development': 1, 'New': 2, 'To Do': 2, 'TO REFINE': 2, 'Open': 2, 'Backlog': 2, 'Done': 3, 'Closed': 3, 'Resolved': 3 };

    function defaultSort(items) {
        return items.slice().sort(function (a, b) {
            var aBlocked = a.status === 'BLOCKED' || a.status === 'BLOCKED BY PROVIDER' ? 0 : 1;
            var bBlocked = b.status === 'BLOCKED' || b.status === 'BLOCKED BY PROVIDER' ? 0 : 1;
            if (aBlocked !== bBlocked) return aBlocked - bBlocked;
            var catOrder = { inProgress: 0, todo: 1, done: 2 };
            var ca = catOrder[a.statusCategory] !== undefined ? catOrder[a.statusCategory] : 9;
            var cb = catOrder[b.statusCategory] !== undefined ? catOrder[b.statusCategory] : 9;
            if (ca !== cb) return ca - cb;
            var pa = PRIO_ORDER[a.priority] !== undefined ? PRIO_ORDER[a.priority] : 9;
            var pb = PRIO_ORDER[b.priority] !== undefined ? PRIO_ORDER[b.priority] : 9;
            if (pa !== pb) return pa - pb;
            return new Date(b.dateForSort || 0) - new Date(a.dateForSort || 0);
        });
    }

    function columnSort(items, col, asc) {
        var dir = asc ? 1 : -1;
        return items.slice().sort(function (a, b) {
            var va, vb;
            switch (col) {
                case 'key':
                    va = a.key || ''; vb = b.key || '';
                    return dir * va.localeCompare(vb);
                case 'summary':
                    va = (a.summary || '').toLowerCase(); vb = (b.summary || '').toLowerCase();
                    return dir * va.localeCompare(vb);
                case 'type':
                    va = a.type || ''; vb = b.type || '';
                    return dir * va.localeCompare(vb);
                case 'status':
                    va = STATUS_ORDER[a.status] !== undefined ? STATUS_ORDER[a.status] : 9;
                    vb = STATUS_ORDER[b.status] !== undefined ? STATUS_ORDER[b.status] : 9;
                    return dir * (va - vb);
                case 'priority':
                    va = PRIO_ORDER[a.priority] !== undefined ? PRIO_ORDER[a.priority] : 9;
                    vb = PRIO_ORDER[b.priority] !== undefined ? PRIO_ORDER[b.priority] : 9;
                    return dir * (va - vb);
                case 'assignee':
                    va = (a.assignee || '\uffff').toLowerCase(); vb = (b.assignee || '\uffff').toLowerCase();
                    return dir * va.localeCompare(vb);
                case 'age':
                    va = daysSince(a.created); vb = daysSince(b.created);
                    return dir * (va - vb);
                default:
                    return 0;
            }
        });
    }

    function sortItems(items) {
        if (!sortCol) return defaultSort(items);
        return columnSort(items, sortCol, sortAsc);
    }

    async function init() {
        activeLabels = [];
        sortCol = null;
        sortAsc = true;

        var backlogData = await ProductCOS.data.load('backlog');
        var epicsData = await ProductCOS.data.load('epics');

        var backlogItems = backlogData && backlogData.items ? Object.values(backlogData.items) : [];
        var epicItems = epicsData && epicsData.items ? Object.values(epicsData.items) : [];

        if (!backlogItems.length && !epicItems.length) {
            document.getElementById('app').innerHTML =
                '<div class="empty-state"><h3>No Backlog Data</h3>' +
                '<p>Run <code>/ptl-team pull</code> to fetch backlog and epic data.</p></div>';
            return;
        }

        // Normalise into a single list
        allItems = [];

        backlogItems.forEach(function (item) {
            allItems.push({
                key: item.key,
                summary: item.summary,
                status: item.status,
                statusCategory: item.statusCategory || 'todo',
                type: 'Story',
                assignee: item.assignee,
                priority: item.priority,
                labels: item.labels || [],
                created: item.created,
                updated: item.updated,
                dateForSort: item.created || item.updated,
            });
        });

        epicItems.forEach(function (epic) {
            allItems.push({
                key: epic.key,
                summary: epic.summary,
                status: epic.status,
                statusCategory: epic.statusCategory || 'todo',
                type: 'Epic',
                assignee: epic.assignee,
                priority: epic.priority,
                labels: epic.labels || [],
                created: epic.updated, // epics don't have created, use updated
                updated: epic.updated,
                dateForSort: epic.updated,
            });
        });

        // Deduplicate by key (in case an item appears in both files)
        var seen = {};
        allItems = allItems.filter(function (item) {
            if (seen[item.key]) return false;
            seen[item.key] = true;
            return true;
        });

        // Stats
        var totalItems = allItems.length;
        var epicCount = allItems.filter(function (i) { return i.type === 'Epic'; }).length;
        var storyCount = allItems.filter(function (i) { return i.type === 'Story'; }).length;
        var blocked = allItems.filter(function (i) {
            return i.status === 'BLOCKED' || i.status === 'BLOCKED BY PROVIDER';
        }).length;
        var inProgress = allItems.filter(function (i) { return i.statusCategory === 'inProgress'; }).length;
        var unassigned = allItems.filter(function (i) { return !i.assignee; }).length;

        document.getElementById('backlogStats').innerHTML =
            statCard('Total Items', totalItems, epicCount + ' epics, ' + storyCount + ' stories') +
            statCard('In Progress', inProgress, '') +
            statCard('Blocked', blocked, '', blocked > 0) +
            statCard('Unassigned', unassigned, Math.round((unassigned / totalItems) * 100) + '% of backlog');

        // Charts
        renderPriorityChart(allItems);
        renderAgeChart(allItems);

        // Label summary
        renderLabelSummary(allItems);

        // Wire up clear button
        document.getElementById('clearFiltersBtn').addEventListener('click', function () {
            activeLabels = [];
            applyFilters();
        });

        // Wire sortable column headers
        wireSortHeaders();

        // Initial table render
        renderBacklogTable(allItems);
    }

    function wireSortHeaders() {
        var headRow = document.getElementById('backlogSortHead');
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
                applyFilters();
            });
        });
    }

    function updateSortIndicators() {
        var headRow = document.getElementById('backlogSortHead');
        if (!headRow) return;
        headRow.querySelectorAll('th.sortable').forEach(function (th) {
            var col = th.getAttribute('data-sort');
            // Remove old indicator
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

    // ======================== LABEL SUMMARY ========================

    function buildLabelCounts(items) {
        var counts = {};
        items.forEach(function (item) {
            (item.labels || []).forEach(function (label) {
                counts[label] = (counts[label] || 0) + 1;
            });
        });
        // Sort by count desc
        var sorted = Object.keys(counts).sort(function (a, b) {
            return counts[b] - counts[a];
        });
        return { counts: counts, sorted: sorted };
    }

    function renderLabelSummary(items) {
        var result = buildLabelCounts(items);
        var counts = result.counts;
        var sorted = result.sorted;

        document.getElementById('labelSummaryMeta').textContent = sorted.length + ' labels';

        var container = document.getElementById('labelSummaryContainer');
        if (!sorted.length) {
            container.innerHTML = '<span style="color:var(--text-muted);font-size:13px">No labels found</span>';
            return;
        }

        var html = '<div class="label-pills">';
        sorted.forEach(function (label) {
            var isActive = activeLabels.indexOf(label) >= 0;
            html += '<button class="label-pill' + (isActive ? ' label-pill-active' : '') + '" data-label="' + esc(label) + '">' +
                esc(label) +
                '<span class="label-pill-count">' + counts[label] + '</span>' +
                '</button>';
        });
        html += '</div>';
        container.innerHTML = html;

        // Wire click handlers
        container.querySelectorAll('.label-pill').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var label = btn.getAttribute('data-label');
                toggleLabel(label);
            });
        });
    }

    function toggleLabel(label) {
        var idx = activeLabels.indexOf(label);
        if (idx >= 0) {
            activeLabels.splice(idx, 1);
        } else {
            activeLabels.push(label);
        }
        applyFilters();
    }

    function applyFilters() {
        // Update pill active states
        document.querySelectorAll('.label-pill').forEach(function (btn) {
            var label = btn.getAttribute('data-label');
            btn.classList.toggle('label-pill-active', activeLabels.indexOf(label) >= 0);
        });

        // Show/hide filter bar
        var filterBar = document.getElementById('labelFilterBar');
        if (activeLabels.length > 0) {
            filterBar.style.display = '';
            var html = '';
            activeLabels.forEach(function (label) {
                html += '<span class="filter-tag">' + esc(label) +
                    '<button class="filter-tag-remove" data-label="' + esc(label) + '">&times;</button>' +
                    '</span>';
            });
            document.getElementById('activeFilters').innerHTML = html;

            // Wire remove buttons
            document.querySelectorAll('.filter-tag-remove').forEach(function (btn) {
                btn.addEventListener('click', function () {
                    toggleLabel(btn.getAttribute('data-label'));
                });
            });
        } else {
            filterBar.style.display = 'none';
        }

        // Filter items
        var filtered;
        if (activeLabels.length === 0) {
            filtered = allItems;
        } else {
            filtered = allItems.filter(function (item) {
                // Item must have at least one of the selected labels
                return activeLabels.some(function (label) {
                    return (item.labels || []).indexOf(label) >= 0;
                });
            });
        }

        renderBacklogTable(filtered);
    }

    // ======================== CHARTS ========================

    function renderPriorityChart(items) {
        var counts = {};
        items.forEach(function (item) {
            var p = item.priority || 'Unset';
            counts[p] = (counts[p] || 0) + 1;
        });

        var labels = Object.keys(counts);
        var data = labels.map(function (l) { return counts[l]; });
        var c = ProductCOS.charts.getColors();

        var colors = labels.map(function (l) {
            var p = l.toLowerCase();
            if (p.indexOf('critical') >= 0 || p.indexOf('p1') >= 0) return c.red;
            if (p === 'high' || p === 'highest') return c.yellow;
            if (p === 'medium') return c.blue;
            if (p === 'low' || p === 'lowest') return c.green;
            return c.text + '60';
        });

        ProductCOS.charts.createDoughnutChart('backlogPriorityChart', labels, data, colors);
    }

    function renderAgeChart(items) {
        var buckets = { '< 1w': 0, '1-4w': 0, '1-3mo': 0, '3-6mo': 0, '6-12mo': 0, '> 1y': 0 };
        items.forEach(function (item) {
            var age = daysSince(item.created);
            if (age < 7) buckets['< 1w']++;
            else if (age < 30) buckets['1-4w']++;
            else if (age < 90) buckets['1-3mo']++;
            else if (age < 180) buckets['3-6mo']++;
            else if (age < 365) buckets['6-12mo']++;
            else buckets['> 1y']++;
        });

        var labels = Object.keys(buckets);
        var data = labels.map(function (l) { return buckets[l]; });
        var c = ProductCOS.charts.getColors();

        ProductCOS.charts.createBarChart('backlogAgeChart', labels, [
            { label: 'Items', data: data, backgroundColor: c.accent }
        ]);
    }

    // ======================== TABLE ========================

    function renderBacklogTable(items) {
        var sorted = sortItems(items);

        document.getElementById('backlogTableMeta').textContent = sorted.length + ' items' +
            (activeLabels.length ? ' (filtered)' : '');

        var tbody = document.getElementById('backlogTableBody');

        if (!sorted.length) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:24px">' +
                'No items match the selected labels</td></tr>';
            return;
        }

        tbody.innerHTML = sorted.map(function (item) {
            var age = daysSince(item.created);
            var isBlocked = item.status === 'BLOCKED' || item.status === 'BLOCKED BY PROVIDER';
            var statusCls = isBlocked ? 'badge-blocked' : statusBadgeClass(item.statusCategory);
            var typeCls = item.type === 'Epic' ? 'badge-inprogress' : 'badge-status';

            var labelHtml = (item.labels || []).map(function (l) {
                var isFiltered = activeLabels.indexOf(l) >= 0;
                return '<span class="badge badge-status label-in-table' +
                    (isFiltered ? ' label-in-table-active' : '') +
                    '" style="font-size:10px;margin:2px 3px;cursor:pointer;font-family:\'SF Mono\',\'Cascadia Code\',\'Fira Code\',Menlo,Consolas,monospace" data-label="' + esc(l) + '">' +
                    esc(l) + '</span>';
            }).join('');

            return '<tr>' +
                '<td><a class="issue-key" href="' + JIRA_BASE + item.key + '" target="_blank" rel="noopener">' + item.key + '</a></td>' +
                '<td class="issue-summary" title="' + esc(item.summary) + '">' + esc(item.summary) + '</td>' +
                '<td><span class="badge ' + typeCls + '" style="font-size:10px">' + item.type + '</span></td>' +
                '<td><span class="badge ' + statusCls + '">' + item.status + '</span></td>' +
                '<td><span class="badge ' + priorityBadgeClass(item.priority) + '">' + (item.priority || '') + '</span></td>' +
                '<td>' + (item.assignee || '<span style="color:var(--text-muted)">Unassigned</span>') + '</td>' +
                '<td>' + (labelHtml || '<span style="color:var(--text-muted)">&mdash;</span>') + '</td>' +
                '<td style="font-size:12px;color:var(--text-muted);white-space:nowrap" title="Created ' + (item.created || '').slice(0, 10) + '">' + formatAge(age) + '</td>' +
                '</tr>';
        }).join('');

        // Wire label clicks in the table to also toggle filters
        tbody.querySelectorAll('.label-in-table').forEach(function (el) {
            el.addEventListener('click', function () {
                toggleLabel(el.getAttribute('data-label'));
            });
        });
    }

    // ======================== HELPERS ========================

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
    window.ProductCOS.pages.backlog = { init: init };
})();
