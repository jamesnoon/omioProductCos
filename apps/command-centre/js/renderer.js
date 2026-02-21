/**
 * Template renderer.
 * - loadTemplate(path): fetch + cache HTML fragment
 * - render(html, data): {{token}} substitution, data-repeat, data-if
 * - loadPartial(name): load from templates/partials/
 */
(function () {
    const templateCache = {};

    async function loadTemplate(path) {
        if (templateCache[path]) return templateCache[path];
        const res = await fetch(path);
        if (!res.ok) throw new Error('Template not found: ' + path);
        const html = await res.text();
        templateCache[path] = html;
        return html;
    }

    async function loadPartial(name) {
        return loadTemplate('templates/partials/' + name + '.html');
    }

    /**
     * Replace {{token}} with data[token].
     * Supports nested: {{foo.bar}} → data.foo.bar
     */
    function interpolate(html, data) {
        return html.replace(/\{\{(\w[\w.]*)\}\}/g, function (match, key) {
            var val = resolve(data, key);
            return val !== undefined && val !== null ? val : '';
        });
    }

    function resolve(obj, path) {
        return path.split('.').reduce(function (acc, part) {
            return acc != null ? acc[part] : undefined;
        }, obj);
    }

    /**
     * Process data-if="key": show element only if data[key] is truthy.
     * Process data-repeat="items": clone element for each item in data.items array.
     */
    function render(html, data) {
        // Process data-if (simple removal via regex for performance)
        html = html.replace(/<([a-z][a-z0-9]*)\s+data-if="(\w[\w.]*)"([\s\S]*?)<\/\1>/gi,
            function (match, tag, key, rest) {
                var val = resolve(data, key);
                return val ? '<' + tag + rest + '</' + tag + '>' : '';
            }
        );

        // Process data-repeat
        html = html.replace(/<([a-z][a-z0-9]*)\s+data-repeat="(\w[\w.]*)"([\s\S]*?)<\/\1>/gi,
            function (match, tag, key, rest) {
                var arr = resolve(data, key);
                if (!Array.isArray(arr)) return '';
                return arr.map(function (item, idx) {
                    var itemData = Object.assign({}, data, item, { _index: idx });
                    var inner = '<' + tag + rest + '</' + tag + '>';
                    return interpolate(inner, itemData);
                }).join('\n');
            }
        );

        return interpolate(html, data);
    }

    window.ProductCOS = window.ProductCOS || {};
    window.ProductCOS.renderer = { loadTemplate, loadPartial, render };
})();
