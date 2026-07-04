/* ============================================================
   SkyCast – app.js
   Weather app using Open-Meteo (free, no API key required)
   APIs: Geocoding + Weather Forecast
============================================================ */

'use strict';

// ============================================================
const API_KEY = "1a943df83abb397a962db11c1fddcc9b";
// ============================================================
const state = {
  unit: 'C',
  lastQuery: '',
  lastCoords: null,
  history: [],
  acTimeout: null,
  acResults: [],
  acHighlight: -1,
};

(function loadState() {
  try {
    const unit = localStorage.getItem('skycast-unit');
    if (unit === 'C' || unit === 'F') state.unit = unit;
    const hist = JSON.parse(localStorage.getItem('skycast-history') || '[]');
    if (Array.isArray(hist)) state.history = hist.slice(0, 6);
  } catch (_) { }
})();

// ============================================================
//  DOM REFS
// ============================================================
const $ = id => document.getElementById(id);
const body = $('app-body');
const cityInput = $('city-input');
const clearBtn = $('clear-btn');
const geoBtn = $('geo-btn');
const geoBtnFb = $('geo-btn-fallback');
const unitC = $('unit-c');
const unitF = $('unit-f');
const acList = $('autocomplete-list');
const recentSec = $('recent-section');
const recentTags = $('recent-tags');
const quickPicks = $('quick-picks');
const retryBtn = $('retry-btn');
const stateWelcome = $('state-welcome');
const stateLoading = $('state-loading');
const stateError = $('state-error');
const stateWeather = $('state-weather');
const cityNameEl = $('city-name');
const cityCountry = $('city-country');
const weatherTime = $('weather-time');
const tempValue = $('temp-value');
const tempSymbol = $('temp-symbol');
const weatherDesc = $('weather-desc');
const feelsLike = $('feels-like');
const tempMax = $('temp-max');
const tempMin = $('temp-min');
const iconWrap = $('weather-icon-wrap');
const humidityVal = $('humidity-val');
const humidityBar = $('humidity-bar');
const windVal = $('wind-val');
const windDirVal = $('wind-dir-val');
const uvVal = $('uv-val');
const uvLabelEl = $('uv-label');
const cloudVal = $('cloud-val');
const cloudBar = $('cloud-bar');
const precipVal = $('precip-val');
const precipLabel = $('precip-label');
const visibilityValEl = $('visibility-val');
const visibilityLabelEl = $('visibility-label');
const forecastGrid = $('forecast-grid');
const errorEmoji = $('error-emoji');
const errorTitle = $('error-title');
const errorMsg = $('error-message');

// ============================================================
//  WMO CODE MAP
// ============================================================
const WMO_MAP = {
  0: { desc: 'Clear Sky', emoji: '☀️', theme: 'clear' },
  1: { desc: 'Mainly Clear', emoji: '🌤', theme: 'partly-cloudy' },
  2: { desc: 'Partly Cloudy', emoji: '⛅', theme: 'partly-cloudy' },
  3: { desc: 'Overcast', emoji: '☁️', theme: 'cloudy' },
  45: { desc: 'Foggy', emoji: '🌫', theme: 'foggy' },
  48: { desc: 'Rime Fog', emoji: '🌫', theme: 'foggy' },
  51: { desc: 'Light Drizzle', emoji: '🌦', theme: 'rainy' },
  53: { desc: 'Moderate Drizzle', emoji: '🌦', theme: 'rainy' },
  55: { desc: 'Dense Drizzle', emoji: '🌧', theme: 'rainy' },
  61: { desc: 'Slight Rain', emoji: '🌧', theme: 'rainy' },
  63: { desc: 'Moderate Rain', emoji: '🌧', theme: 'rainy' },
  65: { desc: 'Heavy Rain', emoji: '🌧', theme: 'rainy' },
  66: { desc: 'Light Freezing Rain', emoji: '🌨', theme: 'snowy' },
  67: { desc: 'Heavy Freezing Rain', emoji: '🌨', theme: 'snowy' },
  71: { desc: 'Slight Snowfall', emoji: '❄️', theme: 'snowy' },
  73: { desc: 'Moderate Snowfall', emoji: '🌨', theme: 'snowy' },
  75: { desc: 'Heavy Snowfall', emoji: '❄️', theme: 'snowy' },
  77: { desc: 'Snow Grains', emoji: '🌨', theme: 'snowy' },
  80: { desc: 'Slight Rain Showers', emoji: '🌦', theme: 'rainy' },
  81: { desc: 'Moderate Rain Showers', emoji: '🌦', theme: 'rainy' },
  82: { desc: 'Violent Rain Showers', emoji: '⛈', theme: 'stormy' },
  85: { desc: 'Slight Snow Showers', emoji: '🌨', theme: 'snowy' },
  86: { desc: 'Heavy Snow Showers', emoji: '❄️', theme: 'snowy' },
  95: { desc: 'Thunderstorm', emoji: '⛈', theme: 'stormy' },
  96: { desc: 'Thunderstorm w/ Hail', emoji: '⛈', theme: 'stormy' },
  99: { desc: 'Thunderstorm + Heavy Hail', emoji: '⛈', theme: 'stormy' },
};
function getWmo(code) { return WMO_MAP[code] || { desc: 'Unknown', emoji: '🌡', theme: 'clear' }; }

// ============================================================
//  HELPERS
// ============================================================
function toF(c) { return Math.round(c * 9 / 5 + 32); }
function displayTemp(c) {
  return state.unit === 'F'
    ? { val: toF(c), sym: '°F' }
    : { val: Math.round(c), sym: '°C' };
}
function formatTemp(c) {
  if (c === null || c === undefined || isNaN(c)) return '—';
  const { val, sym } = displayTemp(c);
  return `${val}${sym}`;
}
function windDirName(deg) {
  if (deg == null) return '—';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}
function uvIndexLabel(uv) {
  if (uv == null) return '—';
  if (uv <= 2) return 'Low';
  if (uv <= 5) return 'Moderate';
  if (uv <= 7) return 'High';
  if (uv <= 10) return 'Very High';
  return 'Extreme';
}
function getVisibilityLabel(km) {
  if (km == null) return '—';
  if (km >= 10) return 'Excellent';
  if (km >= 5) return 'Good';
  if (km >= 2) return 'Moderate';
  return 'Poor';
}
function precipDesc(mm, code) {
  if (mm == null) return '—';
  if (mm === 0) return 'None';
  if (code >= 95) return 'Thunderstorm';
  if (code >= 71) return 'Snow';
  return mm < 0.5 ? 'Light Rain' : mm < 4 ? 'Moderate Rain' : 'Heavy Rain';
}
function formatLocalTime() {
  return new Date().toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit', hour12: true });
}
function formatDay(dateStr) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' });
}
function countryFlag(code) {
  if (!code) return '🌍';
  return code.toUpperCase().replace(/./g, c => String.fromCodePoint(0x1F1E6 + c.charCodeAt(0) - 65));
}

// ============================================================
//  THEME
// ============================================================
const ALL_THEMES = ['clear-day', 'clear-night', 'partly-cloudy', 'cloudy', 'foggy', 'rainy', 'snowy', 'stormy'];
function setTheme(base, isDay) {
  ALL_THEMES.forEach(t => body.classList.remove(`theme-${t}`));
  const theme = base === 'clear' ? (isDay ? 'clear-day' : 'clear-night') : base;
  body.classList.add(`theme-${theme}`);
}

// ============================================================
//  STATE MANAGEMENT
// ============================================================
function showState(which) {
  stateWelcome.hidden = which !== 'welcome';
  stateLoading.hidden = which !== 'loading';
  stateError.hidden = which !== 'error';
  stateWeather.hidden = which !== 'weather';
  quickPicks.style.display = which === 'welcome' ? 'flex' : 'none';
}

// ============================================================
//  API
// ============================================================
async function fetchJSON(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

async function geocode(query) {
  const data = await fetchJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`);
  return data.results || [];
}

async function fetchWeather(lat, lon, timezone) {
  const tz = encodeURIComponent(timezone || 'auto');
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,precipitation,visibility&daily=weather_code,temperature_2m_max,temperature_2m_min,uv_index_max,precipitation_sum&timezone=${tz}&forecast_days=5`;
  return fetchJSON(url);
}

// ============================================================
//  AUTOCOMPLETE
// ============================================================
function renderAutocomplete(results) {
  acList.innerHTML = '';
  state.acResults = results;
  state.acHighlight = -1;
  if (!results.length) { closeAutocomplete(); return; }

  results.forEach((r, i) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'option');
    li.setAttribute('id', `ac-opt-${i}`);
    li.innerHTML = `<span class="ac-flag">${countryFlag(r.country_code)}</span><span class="ac-info"><strong>${r.name}</strong><span>${[r.admin1, r.country].filter(Boolean).join(', ')}</span></span>`;
    li.addEventListener('mousedown', e => { e.preventDefault(); selectLocation(r); });
    acList.appendChild(li);
  });

  acList.classList.add('open');
  cityInput.setAttribute('aria-expanded', 'true');
}

function closeAutocomplete() {
  acList.classList.remove('open');
  acList.innerHTML = '';
  cityInput.setAttribute('aria-expanded', 'false');
  state.acHighlight = -1;
}

function highlightAc(dir) {
  const items = acList.querySelectorAll('li');
  if (!items.length) return;
  state.acHighlight = (state.acHighlight + dir + items.length) % items.length;
  items.forEach((el, i) => el.setAttribute('aria-selected', i === state.acHighlight ? 'true' : 'false'));
  cityInput.setAttribute('aria-activedescendant', `ac-opt-${state.acHighlight}`);
}

// ============================================================
//  SEARCH
// ============================================================
async function handleInput() {
  const q = cityInput.value.trim();
  clearBtn.hidden = q.length === 0;
  clearTimeout(state.acTimeout);
  if (q.length < 2) { closeAutocomplete(); return; }
  state.acTimeout = setTimeout(async () => {
    try { renderAutocomplete(await geocode(q)); } catch (_) { closeAutocomplete(); }
  }, 320);
}

async function selectLocation(loc) {
  cityInput.value = loc.name;
  clearBtn.hidden = false;
  closeAutocomplete();
  state.lastCoords = { lat: loc.latitude, lon: loc.longitude, name: loc.name, country: loc.country || '', timezone: loc.timezone || 'auto' };
  state.lastQuery = loc.name;
  addToHistory({ name: loc.name, country: loc.country || '', lat: loc.latitude, lon: loc.longitude, timezone: loc.timezone || 'auto' });
  renderRecent();
  await loadWeather();
}

async function searchFromInput() {
  const q = cityInput.value.trim();
  if (!q) return;
  closeAutocomplete();
  if (state.acResults.length > 0) {
    const idx = state.acHighlight >= 0 ? state.acHighlight : 0;
    await selectLocation(state.acResults[idx]);
    return;
  }
  showState('loading');
  try {
    const results = await geocode(q);
    if (!results.length) { showError('🔍', 'City Not Found', `No results for "${q}". Try a different spelling or nearby city.`); return; }
    await selectLocation(results[0]);
  } catch (err) { handleFetchError(err); }
}

// ============================================================
//  WEATHER LOADING
// ============================================================
async function loadWeather() {
  if (!state.lastCoords) return;
  showState('loading');
  const { lat, lon, name, country, timezone } = state.lastCoords;
  try {
    const data = await fetchWeather(lat, lon, timezone);
    renderWeather(data, name, country);
  } catch (err) { handleFetchError(err); }
}

function renderWeather(data, cityName, country) {
  const cur = data.current;
  const daily = data.daily;
  const code = cur.weather_code;
  const isDay = cur.is_day === 1;
  const wmo = getWmo(code);
  const tempC = cur.temperature_2m;
  const feelsC = cur.apparent_temperature;
  const hum = cur.relative_humidity_2m;
  const windSpd = cur.wind_speed_10m;
  const windDeg = cur.wind_direction_10m;
  const precip = cur.precipitation;
  const cloud = cur.cloud_cover;
  const vis = cur.visibility;
  const visKm = vis != null ? +(vis / 1000).toFixed(1) : null;
  const uvMax = daily?.uv_index_max?.[0] ?? null;
  const maxC = daily?.temperature_2m_max?.[0] ?? null;
  const minC = daily?.temperature_2m_min?.[0] ?? null;

  setTheme(wmo.theme, isDay);

  cityNameEl.textContent = cityName;
  cityCountry.textContent = country;
  weatherTime.textContent = formatLocalTime();

  const { val, sym } = displayTemp(tempC);
  tempValue.textContent = val;
  tempSymbol.textContent = sym;
  weatherDesc.textContent = wmo.desc;
  feelsLike.textContent = `Feels like ${formatTemp(feelsC)}`;
  tempMax.textContent = maxC != null ? formatTemp(maxC) : '—';
  tempMin.textContent = minC != null ? formatTemp(minC) : '—';

  iconWrap.innerHTML = `<div class="wi-emoji">${wmo.emoji}</div>`;

  humidityVal.textContent = hum != null ? `${hum}%` : '—';
  humidityBar.style.width = hum != null ? `${hum}%` : '0%';

  windVal.textContent = windSpd != null ? `${Math.round(windSpd)} km/h` : '—';
  windDirVal.textContent = windDeg != null ? `Direction: ${windDirName(windDeg)}` : '—';

  uvVal.textContent = uvMax != null ? Math.round(uvMax) : '—';
  uvLabelEl.textContent = uvMax != null ? uvIndexLabel(Math.round(uvMax)) : '—';

  cloudVal.textContent = cloud != null ? `${cloud}%` : '—';
  cloudBar.style.width = cloud != null ? `${cloud}%` : '0%';

  precipVal.textContent = precip != null ? `${precip} mm` : '—';
  precipLabel.textContent = precipDesc(precip, code);

  visibilityValEl.textContent = visKm != null ? `${visKm} km` : '—';
  visibilityLabelEl.textContent = visKm != null ? getVisibilityLabel(visKm) : '—';

  renderForecast(daily);
  showState('weather');
}

function renderForecast(daily) {
  forecastGrid.innerHTML = '';
  if (!daily?.time) return;
  daily.time.forEach((dateStr, i) => {
    const wmo = getWmo(daily.weather_code[i]);
    const label = i === 0 ? 'Today' : formatDay(dateStr);
    const item = document.createElement('div');
    item.className = 'forecast-item glass-panel';
    item.setAttribute('role', 'listitem');
    item.innerHTML = `
      <span class="fc-day">${label}</span>
      <span class="fc-icon">${wmo.emoji}</span>
      <span class="fc-max">${formatTemp(daily.temperature_2m_max[i])}</span>
      <span class="fc-min">${formatTemp(daily.temperature_2m_min[i])}</span>
      <span class="fc-desc">${wmo.desc}</span>`;
    forecastGrid.appendChild(item);
  });
}

// ============================================================
//  ERRORS
// ============================================================
function showError(emoji, title, msg) {
  errorEmoji.textContent = emoji;
  errorTitle.textContent = title;
  errorMsg.textContent = msg;
  showState('error');
}
function handleFetchError(err) {
  if (!navigator.onLine || err.name === 'AbortError') {
    showError('📡', 'No Connection', 'It looks like you\'re offline. Check your internet connection and try again.');
  } else {
    showError('⚠️', 'Something Went Wrong', 'Unable to load weather data right now. Please try again in a moment.');
  }
}

// ============================================================
//  HISTORY
// ============================================================
function addToHistory(entry) {
  state.history = state.history.filter(h => h.name.toLowerCase() !== entry.name.toLowerCase());
  state.history.unshift(entry);
  state.history = state.history.slice(0, 6);
  try { localStorage.setItem('skycast-history', JSON.stringify(state.history)); } catch (_) { }
}
function renderRecent() {
  if (!state.history.length) { recentSec.hidden = true; return; }
  recentSec.hidden = false;
  recentTags.innerHTML = '';
  state.history.forEach(h => {
    const btn = document.createElement('button');
    btn.className = 'recent-tag';
    btn.textContent = h.name;
    btn.setAttribute('role', 'listitem');
    btn.addEventListener('click', () => {
      cityInput.value = h.name;
      clearBtn.hidden = false;
      state.lastCoords = { lat: h.lat, lon: h.lon, name: h.name, country: h.country, timezone: h.timezone };
      loadWeather();
    });
    recentTags.appendChild(btn);
  });
}

// ============================================================
//  GEOLOCATION
// ============================================================
function useGeolocation() {
  if (!navigator.geolocation) {
    showError('📍', 'Geolocation Unavailable', 'Your browser does not support geolocation. Please search manually.');
    return;
  }
  geoBtn.classList.add('pulsing');
  showState('loading');
  navigator.geolocation.getCurrentPosition(
    async pos => {
      geoBtn.classList.remove('pulsing');
      const { latitude: lat, longitude: lon } = pos.coords;
      try {
        const weatherData = await fetchWeather(lat, lon, 'auto');
        const tz = weatherData.timezone || '';
        const city = tz.includes('/') ? tz.split('/').pop().replace(/_/g, ' ') : 'My Location';
        const countryPart = tz.split('/')[0] || '';
        state.lastCoords = { lat, lon, name: city, country: countryPart, timezone: tz };
        cityInput.value = city;
        clearBtn.hidden = false;
        addToHistory({ name: city, country: countryPart, lat, lon, timezone: tz });
        renderRecent();
        renderWeather(weatherData, city, countryPart);
      } catch (err) {
        geoBtn.classList.remove('pulsing');
        handleFetchError(err);
      }
    },
    err => {
      geoBtn.classList.remove('pulsing');
      const msgs = { 1: 'Location access was denied. Please search manually.', 2: 'Location unavailable. Please try again.', 3: 'Location request timed out.' };
      showError('📍', 'Location Error', msgs[err.code] || 'Could not determine location.');
    },
    { timeout: 10000 }
  );
}

// ============================================================
//  UNIT TOGGLE
// ============================================================
function switchUnit(unit) {
  if (state.unit === unit) return;
  state.unit = unit;
  try { localStorage.setItem('skycast-unit', unit); } catch (_) { }
  unitC.classList.toggle('active', unit === 'C');
  unitF.classList.toggle('active', unit === 'F');
  unitC.setAttribute('aria-pressed', unit === 'C');
  unitF.setAttribute('aria-pressed', unit === 'F');
  if (!stateWeather.hidden && state.lastCoords) loadWeather();
}

// ============================================================
//  EVENT LISTENERS
// ============================================================
cityInput.addEventListener('input', handleInput);
cityInput.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { e.preventDefault(); highlightAc(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); highlightAc(-1); }
  else if (e.key === 'Enter') { e.preventDefault(); searchFromInput(); }
  else if (e.key === 'Escape') { closeAutocomplete(); }
});
cityInput.addEventListener('blur', () => setTimeout(closeAutocomplete, 150));

clearBtn.addEventListener('click', () => {
  cityInput.value = '';
  clearBtn.hidden = true;
  closeAutocomplete();
  cityInput.focus();
  showState('welcome');
});

geoBtn.addEventListener('click', useGeolocation);
geoBtnFb.addEventListener('click', useGeolocation);
unitC.addEventListener('click', () => switchUnit('C'));
unitF.addEventListener('click', () => switchUnit('F'));
retryBtn.addEventListener('click', () => { if (state.lastCoords) loadWeather(); else showState('welcome'); });

document.querySelectorAll('.quick-btn').forEach(btn => {
  btn.addEventListener('click', async () => {
    const city = btn.dataset.city;
    cityInput.value = city;
    clearBtn.hidden = false;
    showState('loading');
    try {
      const results = await geocode(city);
      if (!results.length) { showError('🔍', 'Not Found', `Could not find "${city}".`); return; }
      await selectLocation(results[0]);
    } catch (err) { handleFetchError(err); }
  });
});

document.addEventListener('click', e => { if (!e.target.closest('.search-wrapper')) closeAutocomplete(); });

// ============================================================
//  INIT
// ============================================================
(function init() {
  unitC.classList.toggle('active', state.unit === 'C');
  unitF.classList.toggle('active', state.unit === 'F');
  unitC.setAttribute('aria-pressed', state.unit === 'C');
  unitF.setAttribute('aria-pressed', state.unit === 'F');
  renderRecent();
  showState('welcome');
})();
