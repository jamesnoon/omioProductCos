/**
 * Theme toggle — dark/light mode with localStorage persistence.
 * Emits 'themechange' custom event so charts can redraw.
 */
(function () {
    const STORAGE_KEY = 'productcos-theme';

    function apply(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        updateButton(theme);
        window.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
    }

    function toggle() {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        localStorage.setItem(STORAGE_KEY, next);
        apply(next);
    }

    function updateButton(theme) {
        const icon = document.getElementById('themeIcon');
        const label = document.getElementById('themeLabel');
        if (!icon || !label) return;
        if (theme === 'dark') {
            icon.innerHTML = '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>';
            label.textContent = 'Light Mode';
        } else {
            icon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
            label.textContent = 'Dark Mode';
        }
    }

    function init() {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) apply(saved);
    }

    // Expose
    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.theme = { toggle, init };
})();
