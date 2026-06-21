// ==UserScript==
// @id             iitc-plugin-geosearch
// @name           IITC Plugin: GeoSearch
// @category       Controls
// @version        1.2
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

		// Track in-flight request to prevent race conditions and duplicate requests
		var isSearching = false;
		// Keep reference to btn outside onAdd so geocodeAndGo can update its state
		var searchBtn;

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

				// Expose btn reference so geocodeAndGo can manage loading state
				searchBtn = btn;

				L.DomEvent.disableClickPropagation(container);

				L.DomEvent.on(btn, 'click', function(evt) {
					L.DomEvent.stopPropagation(evt);
					L.DomEvent.preventDefault(evt);
					var query = input.value.trim();
					if (query) {
						geocodeAndGo(query);
					}
				});

				// Highlight text when clicking on input
				input.addEventListener('focus', function() {
					this.select();
				});

				// Enter key support inside input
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

		// Add control to map
		var ctrl = new GeoSearchControl();
		map.addControl(ctrl);

		// Main function: geocode location and move to it
		function geocodeAndGo(query) {
			// Prevent race conditions - ignore new requests while one is in flight
			if (isSearching) return;
			isSearching = true;

			// Show loading state on button
			if (searchBtn) {
				searchBtn.disabled = true;
				searchBtn.innerText = '⏳';
				searchBtn.style.cursor = 'not-allowed';
			}

			// polygon_geojson=1 makes Nominatim return the full boundary geometry
			// for administrative objects (cities, districts, countries, etc.)
			var url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&polygon_geojson=1&q=' + encodeURIComponent(query);

			fetch(url)
				// Validate HTTP status before parsing JSON
				.then(function(response) {
					if (!response.ok) throw new Error('HTTP error: ' + response.status);
					return response.json();
				})
				.then(function(results) {
					if (results && results.length > 0) {
						var loc = results[0];

						// Validate that coordinates are real numbers within valid ranges
						var lat = parseFloat(loc.lat);
						var lon = parseFloat(loc.lon);
						if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
							alert('Received invalid coordinates for: ' + query);
							return;
						}

						// Remove old marker if it exists
						if (window.plugin.geosearchMarker) {
							map.removeLayer(window.plugin.geosearchMarker);
							window.plugin.geosearchMarker = null;
						}

						// Remove old polygon layer if it exists
						if (window.plugin.geosearchPolygon) {
							map.removeLayer(window.plugin.geosearchPolygon);
							window.plugin.geosearchPolygon = null;
						}

						// Draw polygon boundary if Nominatim returned a GeoJSON geometry.
						// Works for administrative objects: cities, districts, countries, etc.
						// Point/MultiPoint are skipped - those are single locations with no boundary.
						var hasPolygon = loc.geojson &&
							loc.geojson.type &&
							loc.geojson.type !== 'Point' &&
							loc.geojson.type !== 'MultiPoint';

						if (hasPolygon) {
							var polygonLayer = L.geoJSON(loc.geojson, {
								style: {
									color: '#e74c3c',
									weight: 2,
									opacity: 0.9,
									fillColor: '#e74c3c',
									fillOpacity: 0.08
								}
							}).addTo(map);

							// Fit map to the polygon's actual bounds
							map.fitBounds(polygonLayer.getBounds());

							window.plugin.geosearchPolygon = polygonLayer;

						} else {
							// Fallback: no polygon available (street, POI, address, etc.)
							// Use boundingbox for zoom, or setView if that's also missing
							if (loc.boundingbox && loc.boundingbox.length === 4) {
								var bb = loc.boundingbox.map(parseFloat);
								// boundingbox order: [south, north, west, east]
								map.fitBounds([[bb[0], bb[2]], [bb[1], bb[3]]]);
							} else {
								map.setView([lat, lon], 16);
							}
						}

						// Build popup using DOM methods to prevent XSS from Nominatim data
						var popupDiv = document.createElement('div');
						var bold = document.createElement('b');
						bold.textContent = loc.display_name; // textContent escapes HTML automatically
						popupDiv.appendChild(bold);

						// Add new marker with safe popup
						var marker = L.marker([lat, lon], { title: loc.display_name })
							.addTo(map)
							.bindPopup(popupDiv)
							.openPopup();

						// Remove marker AND polygon when popup is closed
						marker.on('popupclose', function() {
							map.removeLayer(marker);
							window.plugin.geosearchMarker = null;

							if (window.plugin.geosearchPolygon) {
								map.removeLayer(window.plugin.geosearchPolygon);
								window.plugin.geosearchPolygon = null;
							}
						});

						// Safe reference to marker
						window.plugin.geosearchMarker = marker;

					} else {
						alert('Couldn\'t find location: ' + query);
					}
				})
				.catch(function(err) {
					console.error('Geocode error:', err);
					alert('The geosearch has been stopped due to problems.');
				})
				// Always restore button state after request completes (success or failure)
				.finally(function() {
					isSearching = false;
					if (searchBtn) {
						searchBtn.disabled = false;
						searchBtn.innerText = '🔍';
						searchBtn.style.cursor = 'pointer';
					}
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
// Use a dedicated local object instead of overwriting window.plugin_info
var pluginInfo = {};
script.appendChild(document.createTextNode('(' + wrapper.toString() + ')(' + JSON.stringify(pluginInfo) + ');'));
(document.body || document.head || document.documentElement).appendChild(script);
