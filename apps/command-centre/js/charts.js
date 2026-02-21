/**
 * Chart.js factory functions. Theme-aware — recreates on themechange event.
 */
(function () {
    const instances = {};

    function getColors() {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        return {
            accent: '#FF6B35',
            accentLight: isDark ? 'rgba(255,107,53,0.25)' : 'rgba(255,107,53,0.1)',
            ideal: isDark ? '#A5B4FC' : '#1A1A2E',
            scope: isDark ? 'rgba(100,100,140,0.2)' : 'rgba(200,200,200,0.3)',
            scopeBorder: isDark ? 'rgba(100,100,140,0.5)' : 'rgba(180,180,180,0.6)',
            grid: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
            text: isDark ? '#9CA3AF' : '#6B7280',
            green: '#059669',
            greenLight: isDark ? 'rgba(5,150,105,0.25)' : 'rgba(5,150,105,0.1)',
            yellow: '#D97706',
            yellowLight: isDark ? 'rgba(217,119,6,0.25)' : 'rgba(217,119,6,0.1)',
            red: '#DC2626',
            redLight: isDark ? 'rgba(220,38,38,0.25)' : 'rgba(220,38,38,0.1)',
            blue: '#3B82F6',
            blueLight: isDark ? 'rgba(59,130,246,0.25)' : 'rgba(59,130,246,0.1)',
            purple: '#8B5CF6',
            indigo: '#6366F1',
            palette: isDark
                ? ['#FF6B35', '#3B82F6', '#8B5CF6', '#059669', '#D97706', '#EC4899', '#14B8A6']
                : ['#FF6B35', '#3B82F6', '#8B5CF6', '#059669', '#D97706', '#EC4899', '#14B8A6'],
        };
    }

    function destroy(id) {
        if (instances[id]) {
            instances[id].destroy();
            delete instances[id];
        }
    }

    function tooltipDefaults() {
        return {
            backgroundColor: 'rgba(26, 26, 46, 0.95)',
            titleColor: '#fff',
            bodyColor: '#D1D5DB',
            titleFont: { weight: '600', size: 13 },
            bodyFont: { size: 12 },
            padding: 12,
            cornerRadius: 8,
            displayColors: true,
        };
    }

    function createDoughnutChart(canvasId, labels, data, colors) {
        destroy(canvasId);
        var ctx = document.getElementById(canvasId);
        if (!ctx) return null;
        var c = getColors();
        instances[canvasId] = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: colors || c.palette,
                    borderWidth: 0,
                    hoverOffset: 4,
                }],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '65%',
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: c.text, padding: 16, font: { size: 12 } },
                    },
                    tooltip: tooltipDefaults(),
                },
            },
        });
        return instances[canvasId];
    }

    function createBarChart(canvasId, labels, datasets, opts) {
        destroy(canvasId);
        var ctx = document.getElementById(canvasId);
        if (!ctx) return null;
        var c = getColors();
        var options = Object.assign({
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: (opts && opts.horizontal) ? 'y' : 'x',
            plugins: {
                legend: {
                    display: datasets.length > 1,
                    position: 'bottom',
                    labels: { color: c.text, padding: 16, font: { size: 12 } },
                },
                tooltip: tooltipDefaults(),
            },
            scales: {
                x: {
                    stacked: opts && opts.stacked,
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 } },
                },
                y: {
                    stacked: opts && opts.stacked,
                    beginAtZero: true,
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 } },
                },
            },
            animation: { duration: 600, easing: 'easeOutQuart' },
        }, opts && opts.chartOptions || {});

        instances[canvasId] = new Chart(ctx, {
            type: 'bar',
            data: { labels: labels, datasets: datasets },
            options: options,
        });
        return instances[canvasId];
    }

    function createLineChart(canvasId, labels, datasets, opts) {
        destroy(canvasId);
        var ctx = document.getElementById(canvasId);
        if (!ctx) return null;
        var c = getColors();
        var options = Object.assign({
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: {
                    display: datasets.length > 1,
                    position: 'bottom',
                    labels: { color: c.text, padding: 16, font: { size: 12 } },
                },
                tooltip: tooltipDefaults(),
            },
            scales: {
                x: {
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 } },
                },
                y: {
                    beginAtZero: true,
                    grid: { color: c.grid, drawBorder: false },
                    ticks: { color: c.text, font: { size: 11 } },
                },
            },
            animation: { duration: 800, easing: 'easeOutQuart' },
        }, opts || {});

        instances[canvasId] = new Chart(ctx, {
            type: 'line',
            data: { labels: labels, datasets: datasets },
            options: options,
        });
        return instances[canvasId];
    }

    // Redraw all charts on theme change
    window.addEventListener('themechange', function () {
        // Pages re-init their own charts via their init() method
    });

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.charts = {
        getColors, destroy, tooltipDefaults, createDoughnutChart, createBarChart, createLineChart, instances
    };
})();
