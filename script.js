const SUPABASE_URL = 'https://' + 'qcoqommtcutnncovztez' + '.supabase.co';
const SUPABASE_KEY = 'sb_publishable_iIlWLW5C4sW_uzuu_byj-A_KrB3OkSm';
const ADMIN_EMAIL = 'htmlsaborks210@gmail.com';

async function sbFetch(path, options) {
    options = options || {};
    const headers = Object.assign({
        'apikey': SUPABASE_KEY,
        'Authorization': 'Bearer ' + SUPABASE_KEY,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation'
    }, options.headers || {});
    const res = await fetch(SUPABASE_URL + '/rest/v1/' + path, Object.assign({}, options, { headers: headers }));
    if (!res.ok) throw new Error(await res.text());
    const text = await res.text();
    return text ? JSON.parse(text) : new Array();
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

/* ====== АЛГОРИТМ СГЛАЖИВАНИЯ (СПЛАЙН КАТМУЛЛА-РОМА) ====== */
/* Превращает угловатые линии в плавные кривые, не требуя внешних библиотек */
function smoothPath(coords, iterations) {
    if (!coords || coords.length < 3) return coords;
    let pts = coords.map(function(c) { return [c[0], c[1]]; });
    
    for (let k = 0; k < iterations; k++) {
        let newPts = [pts[0]];
        for (let i = 0; i < pts.length - 1; i++) {
            let p0 = pts[Math.max(0, i - 1)];
            let p1 = pts[i];
            let p2 = pts[i + 1];
            let p3 = pts[Math.min(pts.length - 1, i + 2)];
            
            let q1 = [
                0.75 * p1[0] + 0.25 * p2[0],
                0.75 * p1[1] + 0.25 * p2[1]
            ];
            let q2 = [
                0.25 * p1[0] + 0.75 * p2[0],
                0.25 * p1[1] + 0.75 * p2[1]
            ];
            newPts.push(q1);
            newPts.push(q2);
        }
        newPts.push(pts[pts.length - 1]);
        pts = newPts;
    }
    return pts;
}

function showTrailPath(obj) {
    const coords = trailPaths[obj.name];
    if (!coords) return;
    hideTrailPath();

    // Применяем сглаживание (2 итерации достаточно для плавности без потери формы)
    const smoothCoords = smoothPath(coords, 2);

    // Белая «подложка», чтобы линия читалась на любом фоне
    const halo = L.polyline(smoothCoords, {
        color: '#ffffff',
        weight: 7,
        opacity: 0.65,
        lineJoin: 'round',
        lineCap: 'round',
        interactive: false
    });
    
    // Сама тонкая зелёная линия маршрута
    const line = L.polyline(smoothCoords, {
        color: '#2e7d32',
        weight: 3.5,
        opacity: 0.95,
        lineJoin: 'round',
        lineCap: 'round'
    });

    /* 
    // ЕСЛИ ВЫ ХОТИТЕ ИСПОЛЬЗОВАТЬ ПЛАГИН LEAFLET-SPLINE ВМЕСТО ВСТРОЕННОЙ ФУНКЦИИ:
    // Раскомментируйте код ниже и закомментируйте два блока L.polyline выше.
    const halo = L.polyline(coords, { color: '#ffffff', weight: 7, opacity: 0.65, interactive: false });
    const line = L.spline(coords, { color: '#2e7d32', weight: 3.5, opacity: 0.95, smoothing: 0.1 });
    */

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
        if (currentFilter === 'all' || obj.category === currentFilter) {
            const info = (obj.category === 'batteries') ? categoryConfig.batteries :
                         (obj.category === 'clothes') ? categoryConfig.clothes :
                         (obj.category === 'recycle') ? categoryConfig.recycle :
                         (obj.category === 'trails') ? categoryConfig.trails :
                         { name: 'Объект', emoji: '📍', color: '#2e7d32' };

            const marker = L.marker(L.latLng(obj.lat, obj.lng), { icon: createCustomIcon(info) });

            let actionButtonsHtml = '';
            if (currentUser) {
                const isFav = userFavs.includes(obj.id);
                actionButtonsHtml += '<button onclick="toggleFavorite(' + obj.id + ')" class="' + (isFav ? 'popup-action-btn fav-active' : 'popup-action-btn') + '">' + (isFav ? '❤️ В избранном' : '🤍 В избранное') + '</button>';
            }
            // Кнопка показа маршрута — доступна всем, даже гостям
            if (obj.category === 'trails' && trailPaths[obj.name]) {
                actionButtonsHtml += '<button onclick="toggleTrailPath(' + obj.id + ')" class="popup-action-btn">🥾 Показать/скрыть маршрут</button>';
            }
            if (currentUser && isAdmin) {
                actionButtonsHtml += '<button onclick="deleteObjectFromMap(' + obj.id + ')" class="popup-action-btn btn-del-mini">🗑️ Удалить</button>';
            }

            const lengthHtml = obj.length ? '<div class="popup-text"><b>Протяжённость:</b> ' + obj.length + '</div>' : '';
            const popupContent = '<div class="popup-title">' + obj.name + '</div><span class="popup-badge" style="background:' + info.color + '">' + info.name + '</span><div class="popup-text"><b>Локация:</b> ' + obj.address + '</div>' + lengthHtml + '<div class="popup-text"><b>Статус:</b> ' + (obj.status || 'Проверено') + '</div><div class="popup-text">' + (obj.description || '') + '</div>' + (actionButtonsHtml ? '<div class="popup-actions">' + actionButtonsHtml + '</div>' : '');

            marker.bindPopup(popupContent, { autoPan: true, autoPanPadding: [30, 30], maxWidth: 280, minWidth: 240, autoClose: true, closeOnClick: true });

            marker.on('click', function () {
                // Для тропы — рисуем/скрываем зелёную линию и подстраиваем вид
                if (obj.category === 'trails' && trailPaths[obj.name]) {
                    if (activeTrailId === obj.id) {
                        hideTrailPath();
                    } else {
                        showTrailPath(obj);
                    }
                    return;
                }
                const targetPoint = map.project(marker.getLatLng(), map.getZoom());
                targetPoint.y -= 150;
                map.panTo(map.unproject(targetPoint, map.getZoom()), { animate: true, duration: 0.35 });
            });
            markersLayer.addLayer(marker);
        }
    });
}

loadCloudObjects();

const filterButtons = document.querySelectorAll('.filter-btn');
filterButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
        filterButtons.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        hideTrailPath();
        renderMarkers(btn.getAttribute('data-category'));
    });
});

let isPickMode = false;
let selectedCoords = null;
let tempMarker = null;

const pickModeBanner = document.getElementById('pickModeBanner');
const cancelPickModeBtn = document.getElementById('cancelPickModeBtn');
const modal = document.getElementById('modal');
const closeModalBtn = document.getElementById('closeModalBtn');
const addForm = document.getElementById('addObjectForm');
const objCategorySelect = document.getElementById('objCategory');
const objLengthInput = document.getElementById('objLength');
if (objCategorySelect && objLengthInput) {
    objCategorySelect.addEventListener('change', function () {
        objLengthInput.classList.toggle('hidden', objCategorySelect.value !== 'trails');
    });
}
const mapContainer = document.getElementById('map');

function enablePickMode() { isPickMode = true; pickModeBanner.classList.remove('hidden'); mapContainer.style.cursor = 'crosshair'; }
function disablePickMode() {
    isPickMode = false;
    pickModeBanner.classList.add('hidden');
    mapContainer.style.cursor = '';
    if (tempMarker) { map.removeLayer(tempMarker); tempMarker = null; }
}

startAddModeBtn.onclick = enablePickMode;
cancelPickModeBtn.onclick = disablePickMode;
closeModalBtn.onclick = function () { modal.classList.add('hidden'); disablePickMode(); };

map.on('click', function (e) {
    if (!isPickMode) {
        // Клик по пустой карте скрывает активную линию тропы
        if (activeTrailLayer) hideTrailPath();
        return;
    }
    selectedCoords = { lat: parseFloat(e.latlng.lat.toFixed(5)), lng: parseFloat(e.latlng.lng.toFixed(5)) };
    if (tempMarker) map.removeLayer(tempMarker);
    tempMarker = L.marker(L.latLng(selectedCoords.lat, selectedCoords.lng)).addTo(map);
    modal.classList.remove('hidden');
});

addForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    currentUser = JSON.parse(localStorage.getItem('ecoCurrentUser'));
    if (!selectedCoords || !currentUser) return;

    const isAdmin = currentUser.role === 'admin' || (currentUser.email || '').trim().toLowerCase() === ADMIN_EMAIL;
    const category = document.getElementById('objCategory').value;
    const lengthVal = document.getElementById('objLength').value.trim();

    const payload = {
        name: document.getElementById('objName').value,
        category: category,
        address: document.getElementById('objAddress').value,
        length: category === 'trails' && lengthVal ? lengthVal : null,
        lat: selectedCoords.lat,
        lng: selectedCoords.lng,
        status: isAdmin ? 'Проверено' : 'На проверке',
        description: document.getElementById('objDesc').value,
        author_name: currentUser.name,
        author_email: currentUser.email
    };

    try {
        const created = await sbFetch('eco_objects', { method: 'POST', body: JSON.stringify(payload) });
        if (created && created.length > 0) ecoObjects.push(created.at(0));
        renderMarkers(currentFilter);
        addForm.reset();
        if (objLengthInput) objLengthInput.classList.add('hidden');
        modal.classList.add('hidden');
        disablePickMode();
        alert(isAdmin ? 'Объект успешно добавлен на карту!' : 'Заявка отправлена администратору! Объект появится на карте после проверки.');
    } catch (err) {
        alert('Не удалось сохранить объект: ' + err.message);
    }
});

/* =========================================
   ИНСТРУМЕНТ ДЛЯ РИСОВАНИЯ ТРОП (Geoman)
   ========================================= */
map.pm.addControls({
    position: 'topleft',
    drawMarker: false,
    drawCircle: false,
    drawPolygon: false,
    drawRectangle: false,
    drawCircleMarker: false,
    drawText: false,
    drawPolyline: true,
    editMode: true,
    dragMode: false,
    cutPolygon: false,
    removalMode: true,
});

map.on('pm:create', function(e) {
    const layer = e.layer;
    const latlngs = layer.getLatLngs();
    
    // Формируем массив в нужном формате [lat, lng]
    const coordsArray = latlngs.map(function(pt) { 
        return [Number(pt.lat.toFixed(5)), Number(pt.lng.toFixed(5))]; 
    });
    
    // Выводим в консоль (F12 -> Console), чтобы скопировать в data.js
    console.log("=== КООРДИНАТЫ ДЛЯ data.js ===");
    console.log(JSON.stringify(coordsArray));
    
    alert("Линия готова! Координаты в консоли (нажмите F12).");
});
