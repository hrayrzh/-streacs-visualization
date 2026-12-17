// World Map Module

class WorldMap {
    constructor(containerId) {
        this.containerId = containerId;
        this.svg = null;
        this.projection = null;
        this.path = null;
        this.currentYear = 2024;
        this.playing = false;
        this.playInterval = null;
        this.dataMode = 'wholesale'; // 'wholesale', 'primary', or 'liberalization'
        this.highlightedCode = null; // active legend filter

        // Map TopoJSON country names to our data names
        this.nameMapping = {
            'United States of America': 'United States',
            'USA': 'United States',
            'Czechia': 'Czech Republic',
            'Czech Rep.': 'Czech Republic',
            'Bosnia and Herz.': 'Bosnia and Herzegovina',
            'Bosnia-Herzegovina': 'Bosnia and Herzegovina',
            'North Macedonia': 'Republic of North Macedonia',
            'Macedonia': 'Republic of North Macedonia',
            'Turkey': 'Turkiye',
            'Dem. Rep. Congo': 'Democratic Republic of the Congo',
            'Democratic Republic of Congo': 'Democratic Republic of the Congo',
            'Congo': 'Congo',
            'Republic of Congo': 'Congo',
            'Republic of the Congo': 'Congo',
            'Côte d\'Ivoire': 'Ivory Coast',
            'Cote d\'Ivoire': 'Ivory Coast',
            'Dominican Rep.': 'Dominican Republic',
            'Eq. Guinea': 'Equatorial Guinea',
            'Central African Rep.': 'Central African Republic',
            'S. Sudan': 'South Sudan',
            'Solomon Is.': 'Solomon Islands',
            'Lao PDR': 'Laos',
            'Timor-Leste': 'Timor Leste',
            'eSwatini': 'Eswatini',
            'Swaziland': 'Eswatini',
            'W. Sahara': null,
            'Western Sahara': null,
            'Antarctica': null,
            'Somaliland': null
        };
    }

    async initialize() {
        const container = document.getElementById(this.containerId);

        if (!container) {
            console.error(`Container #${this.containerId} not found`);
            return;
        }

        const width = container.clientWidth || 1200;
        const height = container.clientHeight || 600;

        // Create SVG
        this.svg = d3.select(`#${this.containerId}`)
            .append('svg')
            .attr('width', width)
            .attr('height', height);

        // Create projection
        this.projection = d3.geoMercator()
            .scale(width / 6.5)
            .translate([width / 2, height / 1.5]);

        this.path = d3.geoPath().projection(this.projection);

        // Add zoom behavior
        const zoom = d3.zoom()
            .scaleExtent([1, 8])
            .on('zoom', (event) => {
                this.svg.selectAll('path').attr('transform', event.transform);
            });

        this.svg.call(zoom);

        // Load and render map
        await this.loadMap();
        this.setupControls();
        this.createLegend();
    }

    async loadMap() {
        try {
            const worldData = await dataLoader.loadAll();
            const world = worldData.worldMap;

            if (!world) {
                throw new Error('World map data not loaded');
            }

            const countries = topojson.feature(world, world.objects.countries);

            // Tabbed embed: fit the whole map (without Antarctica) into the available box
            if (document.documentElement.classList.contains('embed-full')) {
                const box = document.getElementById(this.containerId);
                const w = box.clientWidth, h = box.clientHeight;
                if (w > 0 && h > 0) {
                    const land = { type: 'FeatureCollection', features: countries.features.filter(f => f.properties.name !== 'Antarctica') };
                    this.projection.fitExtent([[6, 6], [w - 6, h - 6]], land);
                }
            }

            this.svg.selectAll('path')
                .data(countries.features)
                .enter()
                .append('path')
                .attr('class', 'country')
                .attr('d', this.path)
                .attr('fill', d => this.getCountryColor(d.properties.name, this.currentYear))
                .attr('stroke', '#fff')
                .attr('stroke-width', 0.5)
                .on('click', (event, d) => this.onCountryClick(d))
                .on('mouseover', (event, d) => this.onCountryHover(event, d))
                .on('mouseout', () => this.onCountryOut())
                .append('title')
                .text(d => this.getCountryTooltip(d.properties.name, this.currentYear));

        } catch (error) {
            console.error('Error loading map:', error);
            document.getElementById(this.containerId).innerHTML =
                '<div class="loading">Error loading map data. Using VRE data visualization instead.</div>';
        }
    }

    normalizeName(countryName) {
        // Map TopoJSON names to our data names
        if (countryName in this.nameMapping) {
            return this.nameMapping[countryName]; // Can be null for Antarctica
        }
        return countryName;
    }

    getLiberalizationColor(year) {
        if (!year) return '#d0d0d0';
        if (year <= 1990) return '#053061';
        if (year <= 1995) return '#2166ac';
        if (year <= 2000) return '#4393c3';
        if (year <= 2005) return '#74add1';
        if (year <= 2010) return '#f4a442';
        if (year <= 2015) return '#f46d43';
        return '#d73027';
    }

    getCountryColor(countryName, year) {
        const normalizedName = this.normalizeName(countryName);
        if (!normalizedName) return CONFIG.marketColors['none'];

        if (this.dataMode === 'liberalization') {
            const libYear = dataLoader.getLiberalizationYear(normalizedName);
            return this.getLiberalizationColor(libYear);
        }

        const code = this.dataMode === 'primary'
            ? dataLoader.getMarketCodePrimary(normalizedName, year)
            : dataLoader.getMarketCode(normalizedName, year);
        if (this.highlightedCode && code !== this.highlightedCode) {
            return 'rgba(200,200,200,0.3)';
        }
        return HELPERS.getMarketColor(code);
    }

    getCountryTooltip(countryName, year) {
        const normalizedName = this.normalizeName(countryName);
        if (!normalizedName) return `${countryName}\nNo data available`;

        if (this.dataMode === 'liberalization') {
            const libYear = dataLoader.getLiberalizationYear(normalizedName);
            return libYear
                ? `${countryName}\nLiberalized: ${libYear}`
                : `${countryName}\nNot liberalized / no data`;
        }

        const code = this.dataMode === 'primary'
            ? dataLoader.getMarketCodePrimary(normalizedName, year)
            : dataLoader.getMarketCode(normalizedName, year);
        const label = HELPERS.getMarketLabel(code);
        return `${countryName}\n${year}: ${label}`;
    }

    onCountryClick(countryData) {
        const countryName = countryData.properties.name;
        const normalizedName = this.normalizeName(countryName);
        console.log('Country clicked:', countryName, '->', normalizedName);

        // Skip if no data (e.g., Antarctica, Somaliland)
        if (!normalizedName || normalizedName === null) {
            console.log('No data available for this territory:', countryName);
            return;
        }

        // In liberalization mode allow click if lib data exists, else check market data
        if (this.dataMode === 'liberalization') {
            const libYear = dataLoader.getLiberalizationYear(normalizedName);
            if (!libYear) return;
        } else {
            const hasData = dataLoader.getMarketCode(normalizedName, this.currentYear);
            if (!hasData) {
                console.log('No market data for:', normalizedName);
                return;
            }
        }

        // Open country modal
        if (window.countryModal) {
            window.countryModal.show(normalizedName);
        }
    }

    onCountryHover(event, countryData) {
        d3.select(event.target)
            .attr('stroke', '#063527')
            .attr('stroke-width', 2);
    }

    onCountryOut() {
        d3.selectAll('.country')
            .attr('stroke', '#fff')
            .attr('stroke-width', 0.5);
    }

    updateYear(year) {
        this.currentYear = parseInt(year);
        document.getElementById('current-year').textContent = this.currentYear;
        if (this.highlightedCode) this.showCountryList(this.highlightedCode);

        // Update country colors
        this.svg.selectAll('path.country')
            .transition()
            .duration(300)
            .attr('fill', d => this.getCountryColor(d.properties.name, this.currentYear))
            .select('title')
            .text(d => this.getCountryTooltip(d.properties.name, this.currentYear));
    }

    setupControls() {
        const slider = document.getElementById('year-slider');
        const playBtn = document.getElementById('play-btn');

        slider.addEventListener('input', (e) => {
            this.updateYear(e.target.value);
        });

        playBtn.addEventListener('click', () => {
            if (this.playing) {
                this.stopAnimation();
                playBtn.textContent = 'Play';
            } else {
                this.startAnimation();
                playBtn.textContent = 'Pause';
            }
        });

        // Mode toggle buttons
        const modeWholesale = document.getElementById('mode-wholesale');
        const modePrimary = document.getElementById('mode-primary');
        const modeLib = document.getElementById('mode-liberalization');
        const timelineControls = document.querySelector('.timeline-controls');
        const marketLegend = document.querySelector('.legend');

        const setMode = (mode) => {
            this.dataMode = mode;
            [modeWholesale, modePrimary, modeLib].forEach(btn => btn && btn.classList.remove('active'));
            const activeBtn = { wholesale: modeWholesale, primary: modePrimary, liberalization: modeLib }[mode];
            if (activeBtn) activeBtn.classList.add('active');

            const isLib = mode === 'liberalization';
            slider.style.visibility = isLib ? 'hidden' : '';
            playBtn.style.visibility = isLib ? 'hidden' : '';
            document.querySelector('.timeline-controls label').style.visibility = isLib ? 'hidden' : '';

            marketLegend.style.display = isLib ? 'none' : '';
            document.getElementById('lib-legend').style.display = isLib ? 'flex' : 'none';

            if (isLib) {
                this.stopAnimation();
                playBtn.textContent = 'Play';
            }
            this.updateYear(this.currentYear);
        };

        if (modeWholesale) modeWholesale.addEventListener('click', () => setMode('wholesale'));
        if (modePrimary) modePrimary.addEventListener('click', () => setMode('primary'));
        if (modeLib) modeLib.addEventListener('click', () => setMode('liberalization'));
    }

    startAnimation() {
        this.playing = true;
        const slider = document.getElementById('year-slider');

        this.playInterval = setInterval(() => {
            let year = parseInt(slider.value);
            year++;

            if (year > CONFIG.timeline.endYear) {
                year = CONFIG.timeline.startYear;
            }

            slider.value = year;
            this.updateYear(year);
        }, CONFIG.timeline.playSpeed);
    }

    stopAnimation() {
        this.playing = false;
        if (this.playInterval) {
            clearInterval(this.playInterval);
            this.playInterval = null;
        }
    }

    createLegend() {
        const legendContainer = document.getElementById('market-legend');

        const codes = dataLoader.data.codes || [];

        codes.forEach(codeData => {
            const item = document.createElement('div');
            item.className = 'legend-item';
            item.dataset.code = codeData.code;
            item.title = 'Click to highlight countries';

            const colorBox = document.createElement('div');
            colorBox.className = 'legend-color';
            colorBox.style.backgroundColor = HELPERS.getMarketColor(codeData.code);

            const label = document.createElement('div');
            label.className = 'legend-label';
            label.textContent = `${codeData.code}: ${codeData.label}`;

            item.appendChild(colorBox);
            item.appendChild(label);
            legendContainer.appendChild(item);

            item.addEventListener('click', () => this.onLegendClick(codeData.code));
        });
    }

    onLegendClick(code) {
        if (this.highlightedCode === code) {
            // Deselect
            this.highlightedCode = null;
            document.querySelectorAll('.legend-item').forEach(el => el.classList.remove('active', 'dimmed'));
            this.hideCountryList();
        } else {
            // Select
            this.highlightedCode = code;
            document.querySelectorAll('.legend-item').forEach(el => {
                el.classList.toggle('active', el.dataset.code === code);
                el.classList.toggle('dimmed', el.dataset.code !== code);
            });
            this.showCountryList(code);
        }
        this.updateYear(this.currentYear);
    }

    showCountryList(code) {
        const structure = this.dataMode === 'primary'
            ? dataLoader.data.marketStructurePrimary
            : dataLoader.data.marketStructure;

        const countries = Object.keys(structure || {})
            .filter(c => structure[c].years?.[String(this.currentYear)] === code)
            .sort();

        let panel = document.getElementById('legend-country-list');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'legend-country-list';
            document.querySelector('.legend').appendChild(panel);
        }

        const label = HELPERS.getMarketLabel(code);
        panel.innerHTML = `
            <div class="country-list-header">
                <span class="country-list-code" style="background:${HELPERS.getMarketColor(code)}">${code}</span>
                <strong>${label}</strong>
                <span class="country-list-count">${countries.length} countries in ${this.currentYear}</span>
                <button class="country-list-close">&times;</button>
            </div>
            <div class="country-list-names">${countries.map(c => `<span class="country-list-name" data-country="${c}">${c}</span>`).join('')}</div>
        `;
        panel.style.display = 'block';

        panel.querySelector('.country-list-close').addEventListener('click', () => {
            this.onLegendClick(this.highlightedCode);
        });

        panel.querySelectorAll('.country-list-name').forEach(el => {
            el.addEventListener('click', () => {
                if (window.countryModal) window.countryModal.show(el.dataset.country);
            });
        });
    }

    hideCountryList() {
        const panel = document.getElementById('legend-country-list');
        if (panel) panel.style.display = 'none';
    }
}

// Create global instance
let worldMap;
