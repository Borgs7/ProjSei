/**
 * results-card.js — the click result card on the hazard map (map.html).
 *
 * Replaces the old Leaflet popups. Two independent map-click handlers report
 * into it — click-calculator.js (predicted shaking) and nearest-fault.js
 * (nearest fault) — and every update carries the clicked latlng, so a slow
 * answer from an earlier click can never overwrite the card for a newer one.
 *
 * Wiring (map.js, after the map is created):  ResultsCard.init(map);
 */
(function (global) {
    'use strict';

    const NEUTRAL = '#F4E4C4';   // --cream: band colour while calculating / for messages
    const KICKER = 'Predicted shaking (theoretical)';

    function formatCoords(latlng) {
        const lat = Math.abs(latlng.lat).toFixed(2) + '°' + (latlng.lat >= 0 ? 'N' : 'S');
        const lon = Math.abs(latlng.lng).toFixed(2) + '°' + (latlng.lng >= 0 ? 'E' : 'W');
        return lat + ', ' + lon;
    }

    // Write "238 cm/s²"-style values: number + small unit
    function setStat(dd, value, unit) {
        dd.textContent = value;
        if (unit) {
            const small = document.createElement('small');
            small.textContent = ' ' + unit;
            dd.append(small);
        }
    }

    function formatPga(value) {
        const v = Number(value);
        if (!isFinite(v)) return '—';
        return v >= 100 ? String(Math.round(v)) : v.toFixed(1);
    }

    function formatKm(value) {
        const v = Number(value);
        return isFinite(v) ? v.toFixed(1) : '—';
    }

    const ResultsCard = {
        _map: null,
        _key: null,
        _latlng: null,
        _ring: null,
        _els: null,

        init(map) {
            this._map = map;
            const $ = (id) => document.getElementById(id);
            this._els = {
                card: $('result-card'), band: $('rc-band'), kicker: $('rc-kicker'),
                title: $('rc-title'), scale: $('rc-scale'), coords: $('rc-coords'), pga: $('rc-pga'),
                pgaRange: $('rc-pga-range'), dist: $('rc-dist'),
                fault: $('rc-fault'), effRow: $('rc-eff-row'), effLabel: $('rc-eff-label'),
                eff: $('rc-eff'), note: $('rc-note'), src: $('rc-src'), scn: $('rc-scn'),
                close: $('rc-close')
            };
            this._els.close.addEventListener('click', () => this.close());
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && !this._els.card.hidden && !e.target.closest('.search')) this.close();
            });
        },

        _keyOf(latlng) {
            return latlng.lat.toFixed(6) + ',' + latlng.lng.toFixed(6);
        },

        isCurrent(latlng) {
            return this._key === this._keyOf(latlng);
        },

        /** The point the open card is about, or null when the card is closed. */
        currentLatLng() {
            return this._key ? this._latlng : null;
        },

        /**
         * Start a new result. Both click handlers call this first; only the
         * first call for a given click resets the card to "Calculating…".
         */
        open(latlng) {
            const key = this._keyOf(latlng);
            if (key === this._key) return;
            this._key = key;
            this._latlng = latlng;

            const els = this._els;
            this._setColour(NEUTRAL);
            els.kicker.textContent = KICKER;
            els.title.textContent = 'Calculating…';
            els.scale.hidden = true;
            els.coords.textContent = formatCoords(latlng);
            setStat(els.pga, '—');
            els.pgaRange.hidden = true;
            setStat(els.dist, '—');
            els.fault.textContent = 'Finding the nearest fault…';
            els.effRow.hidden = true;
            els.note.hidden = true;
            els.src.textContent = '';
            els.scn.textContent = '';
            this._placeRing(latlng);
            els.card.hidden = false;
        },

        /**
         * Predicted shaking (js/click-calculator.js). `data`: peis (from
         * PGAModel.pgaToPEIS: numeral, name, effects, color), pga, pgaLow, pgaHigh (cm/s²),
         * distanceKm (from the epicenter).
         * `scenario`: { magnitude, depthKm, ... } for the label at the bottom.
         */
        showResult(latlng, data, scenario) {
            if (!this.isCurrent(latlng)) return;
            const els = this._els;
            const peis = data.peis;

            // Colour from the shared PEIS table, so the card, map surface and legend always match
            this._setColour(peis.color);
            els.kicker.textContent = KICKER;
            els.title.textContent = `${peis.numeral} · ${peis.name}`;
            els.scale.hidden = false;
            setStat(els.pga, formatPga(data.pga), 'cm/s²');
            els.pgaRange.textContent = `±1σ: ${formatPga(data.pgaLow)}–${formatPga(data.pgaHigh)}`;
            els.pgaRange.hidden = false;
            setStat(els.dist, formatKm(data.distanceKm), 'km');
            // PHIVOLCS's effects for this level, one bullet each (exact text, via textContent)
            els.effLabel.textContent = `Intensity ${peis.numeral} effects (PHIVOLCS)`;
            const list = document.createElement('ul');
            peis.effects.forEach((text) => {
                const li = document.createElement('li');
                li.textContent = text;
                list.append(li);
            });
            els.eff.replaceChildren(list);
            els.effRow.hidden = false;
            els.note.hidden = false;
            els.src.textContent = 'F&T 1990 · Wald 1999';   // Fukushima & Tanaka, named in the note above
            els.scn.textContent = scenario ? `Mw ${scenario.magnitude.toFixed(1)} · ${scenario.depthKm} km deep` : '';
        },

        /** No scenario / outside the equation's range, shown in the same card. */
        showMessage(latlng, title, text, distanceKm) {
            if (!this.isCurrent(latlng)) return;
            const els = this._els;
            this._setColour(NEUTRAL);
            els.kicker.textContent = 'No prediction';
            els.title.textContent = title;
            els.scale.hidden = true;
            setStat(els.pga, '—');
            els.pgaRange.hidden = true;
            if (distanceKm != null) setStat(els.dist, formatKm(distanceKm), 'km');
            else setStat(els.dist, '—');
            els.effLabel.textContent = 'Details';
            els.eff.textContent = text;
            els.effRow.hidden = !text;
            els.note.hidden = true;
            els.src.textContent = '';
            els.scn.textContent = '';
        },

        /** Nearest-fault line of the card (from nearest-fault.js). */
        setFault(latlng, text) {
            if (!this.isCurrent(latlng)) return;
            this._els.fault.textContent = text;
        },

        close() {
            this._els.card.hidden = true;
            this._key = null;
            this._latlng = null;
            if (this._ring) {
                this._map.removeLayer(this._ring);
                this._ring = null;
            }
            if (global.NearestFault) NearestFault.clear();
        },

        _setColour(colour) {
            this._els.band.style.background = colour;
            const el = this._ring && this._ring.getElement();
            if (el) el.style.setProperty('--ring-fill', colour);
        },

        // Clicked-point marker; stays until the card is closed or the map is clicked again
        _placeRing(latlng) {
            if (this._ring) this._map.removeLayer(this._ring);
            this._ring = L.marker(latlng, {
                icon: L.divIcon({ className: 'click-ring', iconSize: [18, 18] }),
                interactive: false,
                keyboard: false
            }).addTo(this._map);
        }
    };

    global.ResultsCard = ResultsCard;
})(window);
