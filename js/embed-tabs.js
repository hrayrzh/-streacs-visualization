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
        { id: 'about', label: 'About' }
    ];

    let intelInitialized = false;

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
            btn.textContent = tab.label;
            btn.addEventListener('click', () => showTab(tab.id));
            bar.appendChild(btn);
        });

        const open = document.createElement('a');
        open.className = 'embed-tabs__open';
        open.href = './';
        open.target = '_blank';
        open.rel = 'noopener';
        open.innerHTML = 'Full portal &#8599;';
        bar.appendChild(open);

        document.body.insertBefore(bar, document.body.firstChild);
    }

    document.addEventListener('DOMContentLoaded', () => {
        buildTabBar();
        showTab('global');

        // Existing in-page buttons switch tabs instead of swapping sections
        const toIntel = document.getElementById('show-market-intelligence');
        if (toIntel) toIntel.addEventListener('click', () => showTab('intel'));

        const back = document.getElementById('back-to-armenia-analysis');
        if (back) back.addEventListener('click', () => showTab('armenia'));
    });
})();
