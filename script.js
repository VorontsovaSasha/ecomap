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

/* ====== ВСТРОЕННЫЙ АЛГОРИТМ ИЗГИБА ЛИНИЙ (КРИВАЯ БЕЗЬЕ) ====== */
function createCurvedPath(coords) {
    if (!coords || coords.length < 3) return coords;
    let result = [];
    // Вставляем по 15 промежуточных точек между каждым отрезком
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

            // Формула сплайна Catmull-Rom (создает красивый изгиб)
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

    // Превращаем прямые отрезки в изогнутую линию
    const curvedCoords = createCurvedPath(coords);

    // Белая «подложка»
    const halo = L.polyline(curvedCoords, {
        color: '#ffffff',
        weight: 7,
        opacity: 0.65,
        lineJoin: 'round',
        lineCap: 'round',
        interactive: false
    });
    
    // Сама зелёная линия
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

// 1. Добавляем на карту только обычную линию и редактирование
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

// 2. СОЗДАЕМ СВОЮ КНОПКУ ДЛЯ РИСОВАНИЯ ОТ РУКИ
const freehandBtn = L.DomUtil.create('button', 'leaflet-bar');
freehandBtn.innerHTML = '✏️ Рисовать от руки';
freehandBtn.style.cssText = 'background: white; border: 2px solid rgba(0,0,0,0.2); border-radius: 4px; padding: 8px 12px; cursor: pointer; font-weight: bold; font-size: 14px; box-shadow: 0 1px 5px rgba(0,0,0,0.4); margin-top: 10px; display: block;';

// Добавляем кнопку на карту (в левый верхний угол, под кнопки зума)
const customControl = L.Control.extend({
    options: { position: 'topleft' },
    onAdd: function () {
        const container = L.DomUtil.create('div');
        container.appendChild(freehandBtn);
        L.DomEvent.disableClickPropagation(container);
        return container;
    }
});
map.addControl(new customControl());

// 3. ЛОГИКА РАБОТЫ КНОПКИ
let isFreehandMode = false;

freehandBtn.onclick = function() {
    // Всегда сначала отключаем любые активные режимы рисования
    try {
        map.pm.disableDraw();
    } catch (e) {}

    isFreehandMode = !isFreehandMode;
    if (isFreehandMode) {
        freehandBtn.style.background = '#2e7d32';
        freehandBtn.style.color = 'white';

        try {
            // ПРИНУДИТЕЛЬНАЯ ИНИЦИАЛИЗАЦИЯ: если объект map.pm не существует, создаем его
            if (!map.pm) {
                console.log("Инициализируем Geoman вручную...");
                L.PM.addMap(map);
            }

            // Включаем режим рисования линии от руки
            map.pm.enableDraw('Freehand', {
                freehandOptions: { fill: false }, // false = линия
                pathOptions: { color: '#2e7d32', weight: 3.5 }
            });
            console.log('Режим Freehand включен');

        } catch (err) {
            console.error('Ошибка включения Freehand:', err);
            alert('Не удалось включить рисование. Ошибка: ' + err.message);
            isFreehandMode = false;
            freehandBtn.style.background = 'white';
            freehandBtn.style.color = 'black';
        }
    } else {
        freehandBtn.style.background = 'white';
        freehandBtn.style.color = 'black';
    }
};

// 4. КОГДА ЛИНИЯ НАРИСОВАНА
map.on('pm:create', function(e) {
    isFreehandMode = false;
    freehandBtn.style.background = 'white';
    freehandBtn.style.color = 'black';

    const layer = e.layer;
    const latlngs = layer.getLatLngs();
    
    // Формируем массив в нужном формате [lat, lng]
    const coordsArray = latlngs.map(function(pt) { 
        return [Number(pt.lat.toFixed(5)), Number(pt.lng.toFixed(5))]; 
    });
    
    console.log("=== КООРДИНАТЫ ДЛЯ data.js ===");
    console.log(JSON.stringify(coordsArray));
    
    alert("Линия нарисована! Координаты выведены в консоль (нажмите F12).");
});
