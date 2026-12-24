const SUPABASE_URL = 'https://' + 'qcoqommtcutnncovztez' + '.supabase.co';
const SUPABASE_KEY = 'sb_publishable_iIlWLW5C4sW_uzuu_byj-A_KrB3OkSm';
const ADMIN_EMAIL = 'htmlsaborks210@gmail.com';

async function sbFetch(path, options) {
    options = options || {};
    const controller = new AbortController();
    const timeoutId = setTimeout(function () { controller.abort(); }, 5000);

    const headers = Object.assign({
        'apikey': SUPABASE_KEY,
        'Authorization': 'Bearer ' + SUPABASE_KEY,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation'
    }, options.headers || {});

    try {
        const res = await fetch(SUPABASE_URL + '/rest/v1/' + path, Object.assign({}, options, {
            headers: headers,
            signal: controller.signal
        }));
        clearTimeout(timeoutId);
        if (!res.ok) throw new Error(await res.text());
        const text = await res.text();
        return text ? JSON.parse(text) : new Array();
    } catch (err) {
        clearTimeout(timeoutId);
        throw err;
    }
}

const filyBounds = L.latLngBounds(L.latLng(55.7000, 37.3800), L.latLng(55.8100, 37.5800));

const map = L.map('map', {
    attributionControl: false,
    center: L.latLng(55.7490, 37.4850),
    zoom: 13,
    minZoom: 13,
    maxZoom: 18,
    maxBounds: filyBounds,
    maxBoundsViscosity: 0.2
});

var tileHost = 'https://' + 'tile2.maps.' + '2gis' + '.com/tiles?x={x}&y={y}&z={z}';
L.tileLayer(tileHost, { maxZoom: 18 }).addTo(map);
setTimeout(function () { map.invalidateSize(); }, 200);

let markersLayer = L.layerGroup().addTo(map);
let ecoObjects = typeof initialEcoObjects !== 'undefined' ? initialEcoObjects.slice() : new Array();
let currentUser = JSON.parse(localStorage.getItem('ecoCurrentUser'));
let currentFilter = 'all';

const categoryConfig = {
    batteries: { name: 'Приём батареек', emoji: '🔋', color: '#f57c00' },
    clothes: { name: 'Старая одежда', emoji: '👕', color: '#8e24aa' },
    recycle: { name: 'Вторсырьё', emoji: '♻️', color: '#0288d1' },
    trails: { name: 'Зелёный маршрут', emoji: '🥾', color: '#2e7d32' }
};

/* ====== ГЕОМЕТРИЯ ЭКОТРОП ====== */
const trailPaths = {};
if (typeof initialEcoObjects !== 'undefined') {
    initialEcoObjects.forEach(function (o) {
        if (o.category === 'trails' && Array.isArray(o.path) && o.path.length > 1) {
            trailPaths[o.name] = o.path;
        }
    });
}

let activeTrailLayer = null;
let activeTrailId = null;

function hideTrailPath() {
    if (activeTrailLayer) {
        map.removeLayer(activeTrailLayer);
        activeTrailLayer = null;
    }
    activeTrailId = null;
}

/* ====== ВСТРОЕННЫЙ АЛГОРИТМ ИЗГИБА ЛИНИЙ (КРИВАЯ БЕЗЬЕ) ====== */
function createCurvedPath(coords) {
    if (!coords || coords.length < 3) return coords;
    let result = [];
    let steps = 15; 
    for (let i = 0; i < coords.length - 1; i++) {
        let p0 = coords[Math.max(0, i - 1)];
        let p1 = coords[i];
        let p2 = coords[i + 1];
        let p3 = coords[Math.min(coords.length - 1, i + 2)];

        for (let j = 0; j < steps; j++) {
            let t = j / steps;
            let t2 = t * t;
            let t3 = t2 * t;

            let lat = 0.5 * ((2 * p1[0]) +
                (-p0[0] + p2[0]) * t +
                (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
                (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);

            let lng = 0.5 * ((2 * p1[1]) +
                (-p0[1] + p2[1]) * t +
                (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
                (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);

            result.push([lat, lng]);
        }
    }
    result.push(coords[coords.length - 1]);
    return result;
}

function showTrailPath(obj) {
    const coords = trailPaths[obj.name];
    if (!coords) return;
    hideTrailPath();

    const curvedCoords = coords;

    const halo = L.polyline(curvedCoords, {
        color: '#ffffff',
        weight: 7,
        opacity: 0.65,
        lineJoin: 'round',
        lineCap: 'round',
        interactive: false
    });
    
    const line = L.polyline(curvedCoords, {
        color: '#2e7d32',
        weight: 3.5,
        opacity: 0.95,
        lineJoin: 'round',
        lineCap: 'round'
    });

    activeTrailLayer = L.layerGroup([halo, line]).addTo(map);
    activeTrailId = obj.id;
}

window.toggleTrailPath = function (objId) {
    const obj = ecoObjects.find(function (o) { return o.id === objId; });
    if (!obj) return;
    if (activeTrailId === objId) {
        hideTrailPath();
    } else {
        showTrailPath(obj);
    }
};

const authBtn = document.getElementById('authBtn');
const startAddModeBtn = document.getElementById('startAddModeBtn');
const guestHintBtn = document.getElementById('guestHintBtn');

function updateHeaderUI() {
    currentUser = JSON.parse(localStorage.getItem('ecoCurrentUser'));
    if (currentUser) {
        const isAdmin = currentUser.role === 'admin' || (currentUser.email || '').trim().toLowerCase() === ADMIN_EMAIL;
        if (isAdmin && currentUser.role !== 'admin') {
            currentUser.role = 'admin';
            localStorage.setItem('ecoCurrentUser', JSON.stringify(currentUser));
        }
        authBtn.textContent = isAdmin ? '🛡️ ' + currentUser.name : '👤 ' + currentUser.name;
        startAddModeBtn.textContent = isAdmin ? '+ Добавить объект' : '+ Предложить объект';
        startAddModeBtn.classList.remove('hidden');
        guestHintBtn.classList.add('hidden');
    } else {
        authBtn.textContent = 'Войти';
        startAddModeBtn.classList.add('hidden');
        guestHintBtn.classList.remove('hidden');
    }
}

updateHeaderUI();
window.addEventListener('pageshow', updateHeaderUI);

async function loadCloudObjects() {
    const baseList = typeof initialEcoObjects !== 'undefined' ? initialEcoObjects.slice() : new Array();
    ecoObjects = baseList.slice();
    renderMarkers(currentFilter);

    try {
        let dbObjects = await sbFetch('eco_objects?select=*&order=id.asc');
        if (Array.isArray(dbObjects)) {
            if (dbObjects.length === 0 && baseList.length > 0) {
                const payload = baseList.map(function (o) {
                    return {
                        name: o.name,
                        category: o.category,
                        address: o.address,
                        length: o.length || null,
                        lat: o.lat,
                        lng: o.lng,
                        status: o.status || 'Проверено',
                        description: o.description || ''
                    };
                });
                const inserted = await sbFetch('eco_objects', { method: 'POST', body: JSON.stringify(payload) });
                if (Array.isArray(inserted) && inserted.length > 0) ecoObjects = inserted;
            } else if (dbObjects.length > 0) {
                const cloudNames = new Set(dbObjects.map(function (item) { return item.name; }));
                const missingBase = baseList.filter(function (item) { return !cloudNames.has(item.name); });
                ecoObjects = missingBase.concat(dbObjects);
            }
            renderMarkers(currentFilter);
        }
    } catch (e) {
        console.warn('Используются локальные точки:', e);
    }
}

window.toggleFavorite = async function (objId) {
    if (!currentUser) return;
    let userFavs = currentUser.favorites || new Array();
    if (userFavs.includes(objId)) {
        userFavs = userFavs.filter(function (id) { return id !== objId; });
    } else {
        userFavs.push(objId);
    }
    currentUser.favorites = userFavs;
    localStorage.setItem('ecoCurrentUser', JSON.stringify(currentUser));
    renderMarkers(currentFilter);
    try {
        await sbFetch('eco_users?email=eq.' + encodeURIComponent(currentUser.email), { method: 'PATCH', body: JSON.stringify({ favorites: userFavs }) });
    } catch (e) {}
};

window.deleteObjectFromMap = async function (objId) {
    if (!currentUser) return;
    const isAdmin = currentUser.role === 'admin' || (currentUser.email || '').trim().toLowerCase() === ADMIN_EMAIL;
    if (!isAdmin || !confirm('Удалить этот объект с карты?')) return;
    try { await sbFetch('eco_objects?id=eq.' + objId, { method: 'DELETE' }); } catch (e) {}
    if (activeTrailId === objId) hideTrailPath();
    ecoObjects = ecoObjects.filter(function (obj) { return obj.id !== objId; });
    renderMarkers(currentFilter);
};

function createCustomIcon(catInfo) {
    return L.divIcon({
        className: 'custom-map-pin',
        html: '<div style="width:36px;height:36px;background-color:' + catInfo.color + ';border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid #ffffff;box-shadow:0 3px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;margin-left:-18px;margin-top:-36px;"><div style="width:24px;height:24px;background:#ffffff;border-radius:50%;transform:rotate(45deg);display:flex;align-items:center;justify-content:center;font-size:14px;">' + catInfo.emoji + '</div></div>',
        iconSize: L.point(0, 0),
        iconAnchor: L.point(0, 0),
        popupAnchor: L.point(0, -38)
    });
}

function renderMarkers(categoryFilter) {
    currentFilter = categoryFilter || 'all';
    markersLayer.clearLayers();
    const userFavs = (currentUser && currentUser.favorites) ? currentUser.favorites : new Array();
    const isAdmin = currentUser && (currentUser.role === 'admin' || (currentUser.email || '').trim().toLowerCase() === ADMIN_EMAIL);

    ecoObjects.forEach(function (obj) {
        if (obj.status === 'На проверке' || obj.status === 'Отклонено') return;
        м
