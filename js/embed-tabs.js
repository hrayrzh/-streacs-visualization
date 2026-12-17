// Tabbed layout for ?embed=full
// The host page (ace.aua.am) cannot run scripts, so the iframe has a fixed height.
// Showing one section at a time keeps every view close to that height.

(function () {
    const root = document.documentElement;
    if (!root.classList.contains('embed-full')) return;

    const TABS = [
        { id: 'global', label: 'World Map' },
        { id: 'armenia', label: 'Armenia' },
        { id: 'intel', label: 'Armenia Market Data' },
        { id: 'compare', label: 'Compare Countries' },
        { id: 'scenarios', label: 'Scenarios' },
        // About (team, partners, EU funding) is shown on the host page below the iframe,
        // so inside the iframe this tab appears only in full screen
        { id: 'about', label: 'About', fullscreenOnly: true }
    ];

    let intelInitialized = false;

    // Re-fit the world map to the space left after the controls and legend are laid out
    function fitMap() {
        const map = window.worldMap;
        const box = document.getElementById('world-map');
        if (!map || !map.svg || !map.projection || !box || box.offsetParent === null) return;
        const w = box.clientWidth, h = box.clientHeight;
        if (!w || !h) return;
        const land = map.svg.selectAll('path').data().filter(f => f && f.properties && f.properties.name !== 'Antarctica');
        if (!land.length) return;
        // Antarctica carries no market data and wastes space in the compact frame
        map.svg.selectAll('path').filter(f => f && f.properties && f.properties.name === 'Antarctica').style('display', 'none');
        map.svg.attr('width', w).attr('height', h);
        map.projection.fitExtent([[6, 6], [w - 6, h - 6]], { type: 'FeatureCollection', features: land });
        map.svg.selectAll('path').attr('d', map.path);
    }

    // The map is built asynchronously: fit it once it exists
    function fitMapWhenReady(tries = 0) {
        if (window.worldMap && window.worldMap.svg && window.worldMap.svg.selectAll('path').size() > 0) {
            fitMap();
        } else if (tries < 60) {
            setTimeout(() => fitMapWhenReady(tries + 1), 250);
        }
    }

    function showTab(id) {
        root.dataset.tab = id;
        document.querySelectorAll('.embed-tabs__btn').forEach(btn => {
            const active = btn.dataset.tab === id;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });

        if (id === 'intel' && !intelInitialized && window.armeniaMarketIntelligence) {
            intelInitialized = true;
            window.armeniaMarketIntelligence.initialize();
        }

        window.scrollTo(0, 0);
        // Charts created while their tab was hidden have zero size: re-measure and redraw them
        requestAnimationFrame(() => {
            window.dispatchEvent(new Event('resize'));
            if (id === 'global') fitMap();
            if (window.Chart && Chart.instances) {
                Object.values(Chart.instances).forEach(chart => {
                    if (chart.canvas && chart.canvas.offsetParent !== null) {
                        chart.resize();
                        chart.update();
                    }
                });
            }
        });
    }

    function buildTabBar() {
        const bar = document.createElement('nav');
        bar.className = 'embed-tabs';
        bar.setAttribute('role', 'tablist');
        bar.setAttribute('aria-label', 'Portal sections');

        TABS.forEach(tab => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'embed-tabs__btn';
            btn.dataset.tab = tab.id;
            btn.setAttribute('role', 'tab');
            if (tab.fullscreenOnly) btn.classList.add('embed-tabs__btn--fullscreen-only');
            btn.textContent = tab.label;
            btn.addEventListener('click', () => showTab(tab.id));
            bar.appendChild(btn);
        });

        // Fullscreen toggle (falls back to a new tab where fullscreen is not available)
        const full = document.createElement('button');
        full.type = 'button';
        full.className = 'embed-tabs__fullscreen';
        full.addEventListener('click', toggleFullscreen);
        bar.appendChild(full);
        updateFullscreenLabel(full);
        document.addEventListener('fullscreenchange', () => updateFullscreenLabel(full));
        document.addEventListener('webkitfullscreenchange', () => updateFullscreenLabel(full));

        const open = document.createElement('a');
        open.className = 'embed-tabs__open';
        open.href = './';
        open.target = '_blank';
        open.rel = 'noopener';
        open.innerHTML = 'Full portal &#8599;';
        bar.appendChild(open);

        document.body.insertBefore(bar, document.body.firstChild);
    }

    function fullscreenElement() {
        return document.fullscreenElement || document.webkitFullscreenElement || null;
    }

    function updateFullscreenLabel(btn) {
        const on = !!fullscreenElement();
        btn.innerHTML = on ? '&#10005; Exit full screen' : '&#x26F6; Full screen';
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        root.classList.toggle('is-fullscreen', on);
        // Leaving full screen while on a full-screen-only tab: go back to the map
        if (!on && root.dataset.tab === 'about') showTab('global');
    }

    function toggleFullscreen() {
        const el = document.documentElement;
        if (fullscreenElement()) {
            (document.exitFullscreen || document.webkitExitFullscreen).call(document);
            return;
        }
        const request = el.requestFullscreen || el.webkitRequestFullscreen;
        const enabled = document.fullscreenEnabled || document.webkitFullscreenEnabled;
        if (request && enabled) {
            request.call(el).catch(() => window.open('./', '_blank', 'noopener'));
        } else {
            window.open('./', '_blank', 'noopener');
        }
    }

    // Entering or leaving full screen changes the frame size: re-fit the map
    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(fitMap, 150);
    });

    // Charts fill their box (the box height comes from the fixed iframe layout)
    if (window.Chart) {
        Chart.register({
            id: 'streacsEmbedFill',
            beforeInit(chart) {
                chart.options.maintainAspectRatio = false;
            }
        });
    }

    // Wrap every chart canvas in a box that can stretch inside the layout
    function wrapCanvases() {
        document.querySelectorAll('main canvas').forEach(canvas => {
            if (canvas.parentElement.classList.contains('embed-chart-box')) return;
            const box = document.createElement('div');
            box.className = 'embed-chart-box';
            canvas.parentNode.insertBefore(box, canvas);
            box.appendChild(canvas);
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        wrapCanvases();
        buildTabBar();
        showTab('global');
        fitMapWhenReady();

        // Existing in-page buttons switch tabs instead of swapping sections
        const toIntel = document.getElementById('show-market-intelligence');
        if (toIntel) toIntel.addEventListener('click', () => showTab('intel'));

        const back = document.getElementById('back-to-armenia-analysis');
        if (back) back.addEventListener('click', () => showTab('armenia'));
    });
})();
