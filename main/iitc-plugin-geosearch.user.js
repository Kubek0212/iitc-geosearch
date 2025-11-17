// ==UserScript==
// @id             iitc-plugin-geosearch
// @name           IITC Plugin: GeoSearch
// @category       Controls
// @version        1.0
// @namespace      https://github.com/Kubek0212/iitc-geosearch
// @description    Adds search bar for searching for locations (uses Nominatim OpenStreetMap).
// @updateURL      https://github.com/Kubek0212/iitc-geosearch/raw/refs/heads/main/main/iitc-plugin-geosearch.user.js
// @downloadURL    https://github.com/Kubek0212/iitc-geosearch/raw/refs/heads/main/main/iitc-plugin-geosearch.user.js
// @include        https://intel.ingress.com/*
// @match          https://intel.ingress.com/*
// @grant          none
// ==/UserScript==

function wrapper(plugin_info) {
	// Ensure plugin namespace
	if (typeof window.plugin !== 'function') window.plugin = function() {};

	plugin_info.buildName = 'geosearch';
	plugin_info.pluginId = 'geosearch';

	function setup() {
	
		var GeoSearchControl = L.Control.extend({
			options: { position: 'bottomright' },
			
			onAdd: function(map) {
				var container = L.DomUtil.create('div', 'leaflet-bar geosearch-container');
				container.style.background = 'white';
				container.style.padding = '4px';
				container.style.display = 'flex';
				container.style.alignItems = 'center';
				container.style.gap = '4px';

				var input = L.DomUtil.create('input', 'geosearch-input', container);
				input.type = 'text';
				input.style.background = 'white';
				input.style.color = 'black';
				input.placeholder = 'Search for location...';
				input.style.width = '140px';
				input.style.border = '1px solid #aaa';
				input.style.borderRadius = '3px';
				input.style.padding = '2px';

				var btn = L.DomUtil.create('button', 'geosearch-btn', container);
				btn.innerText = '🔍';
				btn.style.cursor = 'pointer';
				btn.style.border = '1px solid #aaa';
				btn.style.borderRadius = '3px';
				btn.style.padding = '2px 6px';
				btn.style.background = '#f8f8f8';

				L.DomEvent.disableClickPropagation(container);

				L.DomEvent.on(btn, 'click', function(evt) {
					L.DomEvent.stopPropagation(evt);
					L.DomEvent.preventDefault(evt);
					var query = input.value.trim();
					if (query) {
						geocodeAndGo(query);
					}
				});
			// highlight text when clicking on input
			input.addEventListener('focus', function () {
  				this.select();
			});
			// enter key support inside input
				L.DomEvent.on(input, 'keydown', function(evt) {
					if (evt.key === 'Enter') {
						L.DomEvent.stopPropagation(evt);
						L.DomEvent.preventDefault(evt);
						var query = input.value.trim();
						if (query) {
							geocodeAndGo(query);
						}
					}
				});
				return container;
			}
		});

		// add control to map
		var ctrl = new GeoSearchControl();
		map.addControl(ctrl);

		// main function: geocode location and move to it
		function geocodeAndGo(query) {
			const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(query);
			fetch(url, { headers: { 'User-Agent': 'iitc-plugin-geosearch/1.0 (https://github.com/Kubek0212/iitc-geosearch)' }})
			.then(response => response.json())
			.then(results => {
				if (results && results.length > 0) {
					const loc = results[0];
					const lat = parseFloat(loc.lat);
					const lon = parseFloat(loc.lon);

					// Move view
					map.setView([lat, lon], map.getZoom());

					// Delete old marker if it exists
					if (window.plugin.geosearchMarker) {
						map.removeLayer(window.plugin.geosearchMarker);
						window.plugin.geosearchMarker = null;
					}

					// Add new marker with popup
					const marker = L.marker([lat, lon], { title: loc.display_name })
					.addTo(map)
					.bindPopup('<b>' + loc.display_name + '</b>')
					.openPopup();

					// Delete marker if popup cloeses
					marker.on('popupclose', function() {
						map.removeLayer(marker);
						window.plugin.geosearchMarker = null;
					});

				  // safe reference to marker
				  window.plugin.geosearchMarker = marker;
				}
				else {
					alert('Couldn\'t find locaiton: ' + query);
				}
			})
			.catch(err => {
				console.error('Geocode error:', err);
				alert('The geosearch has been stopped due to problems.');
			});
		}
	}

	setup.info = plugin_info;
	if (!window.bootPlugins) window.bootPlugins = [];
	window.bootPlugins.push(setup);
	if (window.iitcLoaded) setup();
}

// Injecting plugin into the page context
var script = document.createElement('script');
script.appendChild(document.createTextNode('(' + wrapper.toString() + ')(window.plugin_info = {});'));
(document.body || document.head || document.documentElement).appendChild(script);
