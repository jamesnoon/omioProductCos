/**
 * Accreditation page — flow diagrams, status tracking, event timelines.
 * Uses data/accreditation/accreditation.json.
 */
(function () {

    async function init() {
        var data = await ProductCOS.data.load('accreditation');
        if (!data || !data.accreditations) {
            document.getElementById('accredList').innerHTML =
                '<div class="empty-state"><h3>No accreditation data</h3><p>Ensure accreditation.json exists in data/accreditation/.</p></div>';
            return;
        }

        var accreditations = data.accreditations || [];

        // Subtitle
        var sub = document.getElementById('accredSubtitle');
        if (sub && data.weekMeta) {
            sub.textContent = 'Week ' + data.weekMeta.weekNumber + ', ' + data.weekMeta.year + ' \u00B7 UK regulatory tracker';
        }

        // Summary stats
        var total = accreditations.length;
        var complete = accreditations.filter(function (a) { return a.result === 'pass' || a.result === 'complete'; }).length;
        var pending = accreditations.filter(function (a) { return a.result === 'pending'; }).length;
        var inProgress = accreditations.filter(function (a) {
            return a.flow && a.flow.steps && a.flow.steps.some(function (s) { return s.status === 'in_progress'; });
        }).length;
        var blocked = accreditations.filter(function (a) {
            return a.flow && a.flow.steps && a.flow.steps.some(function (s) { return s.status === 'blocked'; });
        }).length;

        var statsHtml = '';
        statsHtml += statCard('Total', total, '');
        statsHtml += statCard('In Progress', inProgress, 'inprogress');
        statsHtml += statCard('Complete', complete, 'done');
        statsHtml += statCard('Pending', pending, '');
        if (blocked > 0) statsHtml += statCard('Blocked', blocked, 'blocked');
        document.getElementById('accredStats').innerHTML = statsHtml;

        // AI Analysis
        if (data.aiAnalysis) {
            document.getElementById('accredAI').innerHTML =
                '<div class="narrative-card" style="margin-bottom:24px">' +
                '<div style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.04em;color:var(--text-muted);margin-bottom:8px">AI Analysis</div>' +
                '<p style="margin:0;line-height:1.6;color:var(--text-secondary)">' + esc(data.aiAnalysis) + '</p>' +
                '</div>';
        }

        // Accreditation cards
        var listHtml = '';
        accreditations.forEach(function (acc, idx) {
            listHtml += renderAccCard(acc, idx + 1);
        });
        document.getElementById('accredList').innerHTML = listHtml;
    }

    function statCard(label, value, variant) {
        var cls = variant ? ' stat-card-' + variant : '';
        return '<div class="stat-card' + cls + '">' +
            '<div class="stat-label">' + label + '</div>' +
            '<div class="stat-value">' + value + '</div>' +
            '</div>';
    }

    function renderAccCard(acc, num) {
        var statusClass = 'acc-status-' + (acc.result || 'pending');
        var statusText = acc.result === 'pass' ? '\u2714 Passed'
            : acc.result === 'complete' ? '\u2714 Complete'
            : acc.result === 'fail' ? '\u2716 Failed'
            : acc.result === 'changes_requested' ? '\u26A0 Changes Requested'
            : '\u2022 Pending';

        var channelsHtml = (acc.channels || []).map(function (ch) {
            return '<span class="acc-channel">' + esc(ch) + '</span>';
        }).join('');

        var html = '<div class="acc-card">';

        // Header
        html += '<div class="acc-header">';
        html += '<span class="acc-num">' + num + '</span>';
        html += '<div class="acc-title">' + esc(acc.title) + '</div>';
        html += '<span class="acc-status ' + statusClass + '">' + statusText + '</span>';
        html += '</div>';

        // Meta
        html += '<div class="acc-meta">';
        if (acc.team) html += '<span>' + esc(acc.team) + '</span>';
        if (acc.startDate) html += '<span>Started ' + shortDate(acc.startDate) + '</span>';
        if (acc.estimatedResultDate) html += '<span>Est. ' + shortDate(acc.estimatedResultDate) + '</span>';
        html += '</div>';

        // Description
        if (acc.description) {
            html += '<div class="acc-desc">' + esc(acc.description) + '</div>';
        }

        // Channels
        if (channelsHtml) {
            html += '<div class="acc-channels">' + channelsHtml + '</div>';
        }

        // Flow diagram
        html += renderFlow(acc);

        // Event timeline
        html += renderEvents(acc);

        html += '</div>';
        return html;
    }

    function renderFlow(acc) {
        if (!acc.flow || !acc.flow.steps || !acc.flow.lanes) return '';

        var lanes = acc.flow.lanes;
        var steps = acc.flow.steps;

        // Group steps by lane
        var laneSteps = {};
        lanes.forEach(function (lane) { laneSteps[lane.id] = []; });
        steps.forEach(function (step) {
            if (laneSteps[step.lane]) {
                laneSteps[step.lane].push(step);
            }
        });

        var html = '<div class="flow-diagram">';

        lanes.forEach(function (lane) {
            var stepsInLane = laneSteps[lane.id];

            html += '<div class="flow-lane">';
            html += '<div class="flow-lane-label">' + esc(lane.label) + '</div>';
            html += '<div class="flow-steps">';

            if (!stepsInLane.length) {
                html += '<div class="flow-lane-empty"></div>';
            } else {
                stepsInLane.forEach(function (step, stepIdx) {
                    var hasNext = stepIdx < stepsInLane.length - 1;
                    var connectorClass = step.status === 'complete' ? ' complete' : '';

                    html += '<div class="flow-step">';
                    html += '<div class="flow-circle ' + step.status + '"></div>';
                    if (hasNext) {
                        html += '<div class="flow-connector' + connectorClass + '"></div>';
                    }
                    html += '<div class="flow-label">' + esc(step.title);
                    if (step.date) html += '<div class="flow-date">' + shortDate(step.date) + '</div>';
                    html += '</div>';
                    html += '</div>';
                });
            }

            html += '</div>'; // flow-steps
            html += '</div>'; // flow-lane
        });

        html += '</div>';
        return html;
    }

    function renderEvents(acc) {
        if (!acc.events || !acc.events.length) return '';

        var html = '<div class="acc-events">';
        html += '<div class="acc-events-title">Timeline</div>';
        // Show newest first
        var sorted = acc.events.slice().reverse();
        sorted.forEach(function (ev) {
            html += '<div class="acc-event">';
            html += '<span class="acc-event-date">' + shortDate(ev.date) + '</span>';
            html += esc(ev.text);
            html += '</div>';
        });
        html += '</div>';
        return html;
    }

    function shortDate(dateStr) {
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
    window.ProductCOS.pages.accreditation = { init: init };
})();
