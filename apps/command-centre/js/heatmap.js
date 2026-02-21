/**
 * Reusable GitHub-style contribution heatmap.
 *
 * ProductCOS.heatmap.create(containerId, options)
 *
 * options:
 *   title           — string, main heading
 *   subtitle        — string, secondary line
 *   summaryValue    — string, big stat top-right
 *   summaryLabel    — string, label under stat
 *   summaryColor    — string, CSS color for stat (auto-detected if omitted)
 *   data            — array of { date: 'YYYY-MM-DD', value: number }
 *   colorMode       — 'diverging' (red↔green, zero-centered) | 'sequential' (light→dark)
 *   colorHue        — for sequential mode: 'green'|'blue'|'orange' (default 'green')
 *   valueFormat     — function(value) → string shown in tooltip
 *   legend          — { lowLabel, highLabel } (default 'Less'/'More' or 'Decline'/'Growth')
 *   showDayLabels   — boolean, show Mon/Wed/Fri labels (default true)
 *   todayDate       — string 'YYYY-MM-DD', inserts a visual gap after this week
 */
(function () {

    // ======================== COLOUR PALETTES ========================

    var PALETTES = {
        diverging: {
            // 9 steps: 4 red, 1 neutral, 4 green
            light: [
                '#d73027', '#f46d43', '#fdae61', '#fee08b',
                '#e8e8e8',
                '#b7e1b0', '#74c476', '#31a354', '#006d2c'
            ],
            dark: [
                '#c0392b', '#e05a3a', '#e8985a', '#d4b96a',
                '#3a3a50',
                '#3a7a4a', '#2d8e44', '#1f7a3a', '#0d5e26'
            ],
        },
        sequential: {
            green: {
                light: ['#ebedf0', '#c6e48b', '#7bc96f', '#239a3b', '#196127'],
                dark:  ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'],
            },
            blue: {
                light: ['#ebedf0', '#c0ddf9', '#73b3f3', '#3b82f6', '#1d4ed8'],
                dark:  ['#161b22', '#0c2d6b', '#1e40af', '#3b82f6', '#60a5fa'],
            },
            orange: {
                light: ['#ebedf0', '#fed8b1', '#fdac53', '#e8751a', '#c2410c'],
                dark:  ['#161b22', '#5c2d0e', '#9a3412', '#ea580c', '#fb923c'],
            },
        },
    };

    var MONTH_NAMES = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    var DAY_LABELS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

    // ======================== COMPONENT ========================

    function create(containerId, opts) {
        var container = document.getElementById(containerId);
        if (!container) return;

        opts = opts || {};
        var data = opts.data || [];
        var colorMode = opts.colorMode || 'sequential';
        var colorHue = opts.colorHue || 'green';
        var showDayLabels = opts.showDayLabels !== false;
        var valueFormat = opts.valueFormat || function (v) { return v.toFixed(1); };
        var legend = opts.legend || (colorMode === 'diverging'
            ? { lowLabel: 'Decline', highLabel: 'Growth' }
            : { lowLabel: 'Less', highLabel: 'More' });

        // Build date→value map
        var valueMap = {};
        data.forEach(function (d) { valueMap[d.date] = d.value; });

        // Determine date range
        var dates = data.map(function (d) { return d.date; }).sort();
        if (!dates.length) { container.innerHTML = ''; return; }
        var startDate = parseDate(dates[0]);
        var endDate = parseDate(dates[dates.length - 1]);

        // Align to Monday of start week and Sunday of end week
        var gridStart = mondayOf(startDate);
        var gridEnd = sundayOf(endDate);

        // Build grid cells
        var cells = [];
        var d = new Date(gridStart);
        while (d <= gridEnd) {
            var ds = fmt(d);
            var hasValue = valueMap.hasOwnProperty(ds);
            cells.push({
                date: ds,
                value: hasValue ? valueMap[ds] : null,
                empty: !hasValue,
                dayOfWeek: (d.getDay() + 6) % 7, // 0=Mon, 6=Sun
            });
            d.setDate(d.getDate() + 1);
        }

        var numWeeks = Math.ceil(cells.length / 7);

        // Build display order — optionally rotate weeks so the "now" gap
        // falls in the interior rather than at the invisible far-right edge.
        // Weeks after the split go first (chronological bulk), then gap,
        // then the split week(s) from the start of the range (last year).
        var weekOrder = []; // week indices in display order
        var gapPosition = -1; // insert gap after this index in weekOrder

        if (opts.todayDate) {
            var todayParsed = parseDate(opts.todayDate);

            // Find the week containing todayDate (or closest)
            var nowWeekIdx = numWeeks - 1;
            for (var ci = 0; ci < cells.length; ci += 7) {
                var ws = parseDate(cells[ci].date);
                var we = parseDate(cells[Math.min(ci + 6, cells.length - 1)].date);
                if (todayParsed >= ws && todayParsed <= we) {
                    nowWeekIdx = Math.floor(ci / 7);
                    break;
                }
            }

            // Find the week containing the same date one year ago
            var yearAgo = new Date(todayParsed);
            yearAgo.setFullYear(yearAgo.getFullYear() - 1);
            var splitWeekIdx = 0;
            for (var ci = 0; ci < cells.length; ci += 7) {
                var ws = parseDate(cells[ci].date);
                var we = parseDate(cells[Math.min(ci + 6, cells.length - 1)].date);
                if (yearAgo >= ws && yearAgo <= we) {
                    splitWeekIdx = Math.floor(ci / 7);
                    break;
                }
            }

            // Display order: [splitWeekIdx+1 ... end] | GAP | [0 ... splitWeekIdx]
            for (var w = splitWeekIdx + 1; w < numWeeks; w++) weekOrder.push(w);
            gapPosition = weekOrder.length - 1;
            for (var w = 0; w <= splitWeekIdx; w++) weekOrder.push(w);
        } else {
            for (var w = 0; w < numWeeks; w++) weekOrder.push(w);
        }

        // Compute colour scale
        var palette = getPalette(colorMode, colorHue);
        var colorFn = buildColorFn(colorMode, palette, data);

        // ---- Render HTML ----
        var html = '';

        // Header
        html += '<div class="heatmap-header">';
        html += '<div>';
        if (opts.title) html += '<div class="heatmap-title">' + esc(opts.title) + '</div>';
        if (opts.subtitle) html += '<div class="heatmap-subtitle">' + esc(opts.subtitle) + '</div>';
        html += '</div>';
        if (opts.summaryValue != null) {
            var sColor = opts.summaryColor || 'var(--text-primary)';
            html += '<div class="heatmap-summary">';
            html += '<div class="heatmap-summary-value" style="color:' + sColor + '">' + esc(String(opts.summaryValue)) + '</div>';
            if (opts.summaryLabel) html += '<div class="heatmap-summary-label">' + esc(opts.summaryLabel) + '</div>';
            html += '</div>';
        }
        html += '</div>';

        // Month labels
        html += renderMonthLabels(cells, weekOrder, gapPosition);

        // Body: optional day labels + grid
        html += '<div class="heatmap-body">';

        if (showDayLabels) {
            html += '<div class="heatmap-day-labels">';
            for (var i = 0; i < 7; i++) {
                html += '<span>' + (i % 2 === 0 ? DAY_LABELS[i] : '') + '</span>';
            }
            html += '</div>';
        }

        html += '<div class="heatmap-body-grid">';
        html += '<div class="heatmap-grid">';
        weekOrder.forEach(function (weekIdx, displayIdx) {
            for (var day = 0; day < 7; day++) {
                var cellIdx = weekIdx * 7 + day;
                if (cellIdx >= cells.length) {
                    html += '<div class="heatmap-cell heatmap-cell-empty"></div>';
                    continue;
                }
                var cell = cells[cellIdx];
                if (cell.empty) {
                    html += '<div class="heatmap-cell heatmap-cell-empty"></div>';
                } else {
                    var bg = colorFn(cell.value);
                    var tip = formatDate(cell.date) + ': ' + valueFormat(cell.value);
                    html += '<div class="heatmap-cell" style="background:' + bg + '" data-tip="' + esc(tip) + '"></div>';
                }
            }
            // Insert gap column after the designated position
            if (displayIdx === gapPosition) {
                for (var s = 0; s < 7; s++) {
                    html += '<div class="heatmap-cell-now-gap"></div>';
                }
            }
        });
        html += '</div>';
        html += '</div>'; // body-grid
        html += '</div>'; // body

        // Legend
        html += '<div class="heatmap-legend">';
        html += '<span>' + esc(legend.lowLabel) + '</span>';
        html += '<div class="heatmap-legend-cells">';
        palette.forEach(function (c) {
            html += '<div class="heatmap-legend-cell" style="background:' + c + '"></div>';
        });
        html += '</div>';
        html += '<span>' + esc(legend.highLabel) + '</span>';
        html += '<span class="heatmap-legend-spacer"></span>';
        html += '<span class="heatmap-legend-meta">Hover for details \u00B7 Each cell = 1 day</span>';
        html += '</div>';

        container.innerHTML = html;
    }

    // ======================== COLOUR FUNCTIONS ========================

    function getPalette(mode, hue) {
        var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        if (mode === 'diverging') {
            return isDark ? PALETTES.diverging.dark : PALETTES.diverging.light;
        }
        var seqHue = PALETTES.sequential[hue] || PALETTES.sequential.green;
        return isDark ? seqHue.dark : seqHue.light;
    }

    function buildColorFn(mode, palette, data) {
        var values = data.filter(function (d) { return d.value != null; }).map(function (d) { return d.value; });
        if (!values.length) return function () { return palette[0]; };

        if (mode === 'diverging') {
            // Signed square-root scale: compresses outliers while preserving
            // visible gradient across the range. Any positive → green, any
            // negative → red. Grey only for values within ±deadZone.
            var deadZone = 1; // ±1% treated as neutral
            var mid = Math.floor(palette.length / 2); // index of neutral

            // Find max √|v| for normalisation
            var maxSqrt = 0;
            values.forEach(function (v) {
                var s = Math.sqrt(Math.abs(v));
                if (s > maxSqrt) maxSqrt = s;
            });
            if (maxSqrt === 0) maxSqrt = 1;

            return function (val) {
                if (val == null) return palette[mid];
                // Dead zone: near-zero → neutral
                if (Math.abs(val) <= deadZone) return palette[mid];
                // Signed sqrt normalisation → -1..+1
                var sign = val > 0 ? 1 : -1;
                var norm = sign * Math.sqrt(Math.abs(val)) / maxSqrt;
                norm = Math.max(-1, Math.min(1, norm));
                // Map to palette index, skipping the neutral step for non-zero values
                var idx;
                if (norm < 0) {
                    // -1 → 0, approaching 0 → mid-1
                    idx = Math.round((1 + norm) * (mid - 1));
                    idx = Math.min(idx, mid - 1); // never land on neutral
                } else {
                    // approaching 0 → mid+1, +1 → palette.length-1
                    idx = mid + 1 + Math.round(norm * (palette.length - 1 - mid - 1));
                    idx = Math.max(idx, mid + 1); // never land on neutral
                }
                return palette[Math.max(0, Math.min(palette.length - 1, idx))];
            };
        }

        // Sequential: linear mapping from min..max onto palette indices
        var min = Math.min.apply(null, values);
        var max = Math.max.apply(null, values);
        var range = max - min || 1;
        var steps = palette.length;

        return function (val) {
            if (val == null) return palette[0];
            var norm = (val - min) / range; // 0..1
            var idx = Math.round(norm * (steps - 1));
            return palette[Math.max(0, Math.min(steps - 1, idx))];
        };
    }

    // ======================== MONTH LABELS ========================

    function renderMonthLabels(cells, weekOrder, gapPosition) {
        // Walk weeks in display order to find where each month starts
        var months = [];
        var lastMonth = -1;
        var displayCol = 1; // 1-based grid column

        weekOrder.forEach(function (weekIdx, displayIdx) {
            // Check the first non-empty cell in this week for the month
            for (var day = 0; day < 7; day++) {
                var cellIdx = weekIdx * 7 + day;
                if (cellIdx >= cells.length) continue;
                var cell = cells[cellIdx];
                if (cell.empty) continue;
                var m = parseInt(cell.date.slice(5, 7), 10) - 1;
                if (m !== lastMonth) {
                    months.push({ month: m, col: displayCol, year: cell.date.slice(0, 4) });
                    lastMonth = m;
                }
                break; // only need the first non-empty cell per week
            }
            displayCol++;
            // Account for the gap column
            if (displayIdx === gapPosition) displayCol++;
        });

        // Deduplicate: if the same month name appears more than once,
        // keep the occurrence with the most span (widest column range).
        var totalCols = weekOrder.length + (gapPosition >= 0 ? 1 : 0);
        var byName = {};
        months.forEach(function (m, idx) {
            var name = MONTH_NAMES[m.month];
            var nextCol = (idx < months.length - 1) ? months[idx + 1].col : totalCols + 1;
            var span = nextCol - m.col;
            if (!byName[name] || span > byName[name].span) {
                byName[name] = { entry: m, span: span };
            }
        });
        // Rebuild in display-column order
        var deduped = [];
        var seen = {};
        months.forEach(function (m) {
            var name = MONTH_NAMES[m.month];
            if (seen[name]) return;
            seen[name] = true;
            deduped.push(byName[name].entry);
        });

        var html = '<div class="heatmap-months" style="padding-left:36px">';
        deduped.forEach(function (m, idx) {
            var span = (idx < deduped.length - 1)
                ? deduped[idx + 1].col - m.col
                : totalCols - m.col + 1;
            // Skip labels that are too narrow to display without overlap
            if (span < 2) return;
            html += '<span class="heatmap-month-label" style="grid-column:' + m.col + '/span ' + span + '">' +
                MONTH_NAMES[m.month] + '</span>';
        });
        html += '</div>';
        return html;
    }

    // ======================== DATE HELPERS ========================

    function parseDate(str) {
        var parts = str.split('-');
        return new Date(+parts[0], +parts[1] - 1, +parts[2]);
    }

    function fmt(d) {
        var m = d.getMonth() + 1;
        var day = d.getDate();
        return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
    }

    function mondayOf(d) {
        var r = new Date(d);
        var dow = r.getDay();
        var diff = (dow === 0 ? -6 : 1) - dow; // Monday=1
        r.setDate(r.getDate() + diff);
        return r;
    }

    function sundayOf(d) {
        var r = new Date(d);
        var dow = r.getDay();
        if (dow !== 0) r.setDate(r.getDate() + (7 - dow));
        return r;
    }

    function formatDate(dateStr) {
        var d = parseDate(dateStr);
        var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        var days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
        return days[d.getDay()] + ' ' + d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
    }

    function esc(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // ======================== EXPOSE ========================

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.heatmap = { create: create };
})();
