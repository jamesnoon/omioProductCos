/**
 * Carrier Detail page — sub-page of Carriers.
 * Receives params.id from router, renders full detail for a single carrier.
 */
(function () {
    var carrierData = null;

    async function init(params) {
        carrierData = await ProductCOS.data.load('carriers');
        if (!carrierData || !carrierData.carriers || !carrierData.carriers.length) {
            showEmpty('No carrier data available.');
            return;
        }

        var carrierId = params && params.id;
        if (!carrierId) { showEmpty('No carrier specified.'); return; }

        var carriers = carrierData.carriers;
        var carrier = carriers.find(function (c) { return c.id === carrierId; });

        if (!carrier) {
            showEmpty('Carrier "' + esc(carrierId) + '" not found.');
            return;
        }

        // Set page title
        document.getElementById('carrDetailTitle').textContent = carrier.name;
        document.getElementById('carrDetailSubtitle').textContent =
            (carrier.alternativeName || '') +
            (carrier.mode ? ' \u00B7 ' + carrier.mode : '') +
            (carrier.ownership ? ' \u00B7 ' + carrier.ownership : '');

        // Prev / Next navigation
        var sorted = carriers.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
        var idx = sorted.findIndex(function (c) { return c.id === carrierId; });
        renderPrevNext(sorted, idx);

        // Render all sections
        renderInfoCard(carrier);
        renderDetailSales(carrier);
        renderSupplySection(carrier);
        renderHhiSection(carrier);
        renderInventorySection(carrier);
    }

    function showEmpty(message) {
        var title = document.getElementById('carrDetailTitle');
        if (title) title.textContent = 'Carrier Not Found';
        var subtitle = document.getElementById('carrDetailSubtitle');
        if (subtitle) subtitle.textContent = '';
        var infoCard = document.getElementById('carrInfoCard');
        if (infoCard) {
            infoCard.innerHTML =
                '<div style="text-align:center;padding:24px">' +
                '<div style="font-size:14px;color:var(--text-secondary);margin-bottom:12px">' + esc(message) + '</div>' +
                '<a href="#/carriers" style="color:var(--accent);text-decoration:none;font-weight:600">\u2190 Back to Carriers</a>' +
                '</div>';
        }
        // Hide remaining sections
        ['carrDetailKpis', 'carrDetailTrendRow', 'carrSupplyKpis', 'carrKeyRoutesList',
         'carrHhiGauge', 'carrHhiSummary', 'carrCompetitorsTable', 'carrAmenities', 'carrFareTypes'].forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.innerHTML = '';
        });
    }

    // ======================== PREV / NEXT ========================

    function renderPrevNext(sorted, idx) {
        var container = document.getElementById('carrPrevNext');
        if (!container) return;

        var html = '';
        if (idx > 0) {
            var prev = sorted[idx - 1];
            html += '<a href="#/carriers/' + encodeURIComponent(prev.id) + '" style="color:var(--accent);text-decoration:none;font-weight:500">\u2190 ' + esc(prev.name) + '</a>';
        }
        if (idx < sorted.length - 1) {
            var next = sorted[idx + 1];
            if (html) html += '<span style="color:var(--border)">|</span>';
            html += '<a href="#/carriers/' + encodeURIComponent(next.id) + '" style="color:var(--accent);text-decoration:none;font-weight:500">' + esc(next.name) + ' \u2192</a>';
        }
        container.innerHTML = html;
    }

    // ======================== INFO CARD ========================

    function renderInfoCard(carrier) {
        var links = '';
        if (carrier.notionUrl) {
            links += '<a href="' + esc(carrier.notionUrl) + '" target="_blank" rel="noopener" style="color:var(--accent);text-decoration:none;font-size:12px">Notion</a>';
        }
        if (carrier.wikipediaUrl) {
            if (links) links += ' &middot; ';
            links += '<a href="' + esc(carrier.wikipediaUrl) + '" target="_blank" rel="noopener" style="color:var(--accent);text-decoration:none;font-size:12px">Wikipedia</a>';
        }

        var keyRoutes = carrier.supply && carrier.supply.keyRoutes
            ? carrier.supply.keyRoutes.slice(0, 3).join(', ')
            : '';

        document.getElementById('carrInfoCard').innerHTML =
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">' +
                '<div>' +
                    '<div style="font-size:18px;font-weight:700;color:var(--text-primary)">' + esc(carrier.name) + '</div>' +
                    '<div style="font-size:13px;color:var(--text-secondary);margin-top:2px">' +
                        esc(carrier.alternativeName || '') +
                        (carrier.mode ? ' &middot; ' + esc(carrier.mode) : '') +
                        (carrier.ownership ? ' &middot; ' + esc(carrier.ownership) : '') +
                    '</div>' +
                    (keyRoutes ? '<div style="font-size:12px;color:var(--text-muted);margin-top:6px">Key routes: ' + esc(keyRoutes) + '</div>' : '') +
                '</div>' +
                '<div style="text-align:right">' +
                    (carrier.nationalGrouping ? '<span class="badge badge-status" style="margin-bottom:4px">' + esc(carrier.nationalGrouping) + '</span><br>' : '') +
                    links +
                '</div>' +
            '</div>';
    }

    // ======================== SALES DETAIL ========================

    function renderDetailSales(carrier) {
        var s = carrier.sales;
        var bookingsWow = wow(s.weekBookings, s.prevWeekBookings);
        var revenueWow = wow(s.weekRevenue, s.prevWeekRevenue);

        document.getElementById('carrDetailKpis').innerHTML =
            kpiCard('Week Bookings', fmtNum(s.weekBookings), bookingsWow, false) +
            kpiCard('Week Revenue', '\u00A3' + fmtNum(Math.round(s.weekRevenue)), revenueWow, false) +
            kpiCard('Avg Ticket Price', '\u00A3' + s.avgTicketPrice.toFixed(0), null, false) +
            kpiCard('Error Rate', s.errorRate.toFixed(1) + '%', null, true);

        var trendRow = document.getElementById('carrDetailTrendRow');
        if (s.dailyData && s.dailyData.length) {
            trendRow.style.display = '';
            var labels = s.dailyData.map(function (d) { return d.date.slice(5); });
            var c = ProductCOS.charts.getColors();

            ProductCOS.charts.createLineChart('carrDetailTrend', labels, [
                {
                    label: 'Bookings',
                    data: s.dailyData.map(function (d) { return d.bookings; }),
                    borderColor: c.accent,
                    backgroundColor: c.accentLight,
                    borderWidth: 2,
                    pointRadius: 2,
                    pointHoverRadius: 5,
                    fill: true,
                    tension: 0.3,
                },
                {
                    label: 'Revenue (\u00A3)',
                    data: s.dailyData.map(function (d) { return d.revenue; }),
                    borderColor: c.blue,
                    backgroundColor: 'transparent',
                    borderWidth: 2,
                    pointRadius: 1,
                    pointHoverRadius: 4,
                    tension: 0.3,
                    yAxisID: 'y1',
                },
            ], {
                scales: {
                    x: {
                        grid: { color: c.grid, drawBorder: false },
                        ticks: { color: c.text, font: { size: 11 }, maxTicksLimit: 15 },
                    },
                    y: {
                        beginAtZero: true,
                        position: 'left',
                        grid: { color: c.grid, drawBorder: false },
                        ticks: { color: c.text, font: { size: 11 } },
                    },
                    y1: {
                        beginAtZero: true,
                        position: 'right',
                        grid: { drawOnChartArea: false },
                        ticks: {
                            color: c.text, font: { size: 11 },
                            callback: function (v) { return '\u00A3' + (v / 1000).toFixed(0) + 'K'; },
                        },
                    },
                },
            });
        } else {
            trendRow.style.display = 'none';
            ProductCOS.charts.destroy('carrDetailTrend');
        }
    }

    // ======================== SUPPLY SECTION ========================

    function renderSupplySection(carrier) {
        var sup = carrier.supply || {};

        document.getElementById('carrSupplyKpis').innerHTML =
            kpiCard('Routes Served', sup.routesServed || '\u2014', null, false) +
            kpiCard('Weekly Services', fmtNum(sup.weeklyServices || 0), null, false) +
            kpiCard('Stations', fmtNum(sup.stationsServed || 0), null, false) +
            kpiCard('Network Miles', fmtNum(sup.networkMiles || 0), null, false);

        var routeList = document.getElementById('carrKeyRoutesList');
        routeList.innerHTML = (sup.keyRoutes || []).map(function (r) {
            return '<span class="badge badge-status">' + esc(r) + '</span>';
        }).join('');
    }

    // ======================== HHI COMPETITION SECTION ========================

    function renderHhiSection(carrier) {
        var comp = carrier.competition || {};
        var hhi = comp.avgHHI || 0;

        document.getElementById('carrHhiGauge').innerHTML =
            '<div style="display:inline-flex;align-items:center;gap:8px">' +
                hhiBadgeLarge(hhi) +
            '</div>';

        document.getElementById('carrHhiSummary').innerHTML =
            (comp.competitiveRoutes || 0) + ' competitive route' + (comp.competitiveRoutes !== 1 ? 's' : '') +
            ' &middot; ' +
            (comp.monopolyRoutes || 0) + ' monopoly route' + (comp.monopolyRoutes !== 1 ? 's' : '');

        var routeHHI = comp.routeHHI || [];
        if (routeHHI.length) {
            var c = ProductCOS.charts.getColors();
            var colors = routeHHI.map(function (r) {
                return r.hhi >= 10000 ? c.red : r.hhi > 2500 ? c.yellow : r.hhi > 1500 ? '#D97706' : c.green;
            });

            ProductCOS.charts.createBarChart('carrHhiBar',
                routeHHI.map(function (r) { return r.route; }),
                [{
                    label: 'HHI',
                    data: routeHHI.map(function (r) { return r.hhi; }),
                    backgroundColor: colors,
                    borderRadius: 4,
                }],
                {
                    horizontal: true,
                    chartOptions: {
                        scales: {
                            x: {
                                beginAtZero: true,
                                max: 10000,
                                grid: { color: c.grid, drawBorder: false },
                                ticks: {
                                    color: c.text, font: { size: 11 },
                                    callback: function (v) { return fmtNum(v); },
                                },
                            },
                            y: {
                                grid: { display: false },
                                ticks: { color: c.text, font: { size: 11 } },
                            },
                        },
                    },
                }
            );
        } else {
            ProductCOS.charts.destroy('carrHhiBar');
        }

        var ctBody = document.getElementById('carrCompetitorsTable');
        if (routeHHI.length) {
            ctBody.innerHTML = routeHHI.map(function (r) {
                var sharesHtml = (r.competitors || []).map(function (name, idx) {
                    var share = r.shares ? r.shares[idx] : 0;
                    return '<span style="display:inline-block;margin-right:8px"><strong>' + esc(name) + '</strong> ' + share + '%</span>';
                }).join('');
                return '<tr>' +
                    '<td>' + esc(r.route) + '</td>' +
                    '<td style="text-align:right">' + hhiBadgeHtml(r.hhi) + '</td>' +
                    '<td>' + (r.competitors || []).map(function (n) { return esc(n); }).join(', ') + '</td>' +
                    '<td>' + sharesHtml + '</td>' +
                    '</tr>';
            }).join('');
        } else {
            ctBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-muted)">No route-level competition data</td></tr>';
        }
    }

    // ======================== INVENTORY SECTION ========================

    function renderInventorySection(carrier) {
        var inv = carrier.inventory || {};

        var mix = inv.bookingMix || {};
        var c = ProductCOS.charts.getColors();
        if (mix.standard != null || mix.first != null) {
            var labels = [];
            var data = [];
            var colors = [];
            if (mix.standard) { labels.push('Standard'); data.push(mix.standard); colors.push(c.blue); }
            if (mix.first) { labels.push('First Class'); data.push(mix.first); colors.push(c.accent); }
            ProductCOS.charts.createDoughnutChart('carrInventoryMix', labels, data, colors);
        } else {
            ProductCOS.charts.destroy('carrInventoryMix');
        }

        document.getElementById('carrAmenities').innerHTML = (inv.amenities || []).map(function (a) {
            return '<span class="badge badge-done">' + esc(a) + '</span>';
        }).join('');

        document.getElementById('carrFareTypes').innerHTML = (inv.fareTypes || []).map(function (f) {
            return '<span class="badge badge-inprogress">' + esc(f) + '</span>';
        }).join('');
    }

    // ======================== HHI HELPERS ========================

    function hhiCategory(hhi) {
        if (hhi >= 10000) return { label: 'Monopoly', color: '#991B1B', bg: '#FEE2E2' };
        if (hhi > 2500) return { label: 'Concentrated', color: '#DC2626', bg: '#FEE2E2' };
        if (hhi > 1500) return { label: 'Moderate', color: '#D97706', bg: '#FEF3C7' };
        return { label: 'Competitive', color: '#059669', bg: '#D1FAE5' };
    }

    function hhiBadgeHtml(hhi) {
        var cat = hhiCategory(hhi);
        return '<span style="display:inline-block;padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600;background:' +
            cat.bg + ';color:' + cat.color + '">' + fmtNum(hhi) + '</span>';
    }

    function hhiBadgeLarge(hhi) {
        var cat = hhiCategory(hhi);
        return '<div style="display:inline-flex;flex-direction:column;align-items:center;padding:12px 20px;border-radius:10px;background:' +
            cat.bg + ';border:2px solid ' + cat.color + '">' +
            '<div style="font-size:24px;font-weight:700;color:' + cat.color + '">' + fmtNum(hhi) + '</div>' +
            '<div style="font-size:12px;font-weight:600;color:' + cat.color + '">' + cat.label + '</div>' +
            '</div>';
    }

    // ======================== SHARED HELPERS ========================

    function wow(current, previous) {
        if (!previous || previous === 0) return null;
        return ((current - previous) / previous) * 100;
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
                arrow + ' ' + sign + change.toFixed(1) + '%' +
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

    function esc(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.pages = window.ProductCOS.pages || {};
    window.ProductCOS.pages['carrier-detail'] = { init: init };
})();
