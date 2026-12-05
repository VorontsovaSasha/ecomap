// Версия данных
const DATA_VERSION = 'v14_precise_coords';
if (localStorage.getItem('filyEcoVersion') !== DATA_VERSION) {
    localStorage.removeItem('filyEcoData');
    localStorage.setItem('filyEcoData', JSON.stringify(initialEcoObjects));
    localStorage.setItem('filyEcoVersion', DATA_VERSION);
}

// Расширенные границы с запасом сверху, чтобы балуны северных точек не упирались в шапку
const filyBounds = L.latLngBounds(
    [55.7000, 37.3800],
    [55.8100, 37.5800]
);

const map = L.map('map', {
    attributionControl: false,
    center: [55.7490, 37.4850],
    zoom: 13,
    minZoom: 12,
    maxZoom: 18,
    maxBounds: filyBounds,
    maxBoundsViscosity: 0.2
});

// Рабочий слой карты
var tileHost = 'https://tile2.maps.2gis.com/tiles?x={x}&y={y}&z={z}';
L.tileLayer(tileHost, {
    maxZoom: 18
}).addTo(map);


setTimeout(function () {
    map.invalidateSize();
}, 200);

let markersLayer = L.layerGroup().addTo(map);
let ecoObjects = JSON.parse(localStorage.getItem('filyEcoData')) || initialEcoObjects;
let currentFilter = 'all';

function getCurrentUser() {
    const raw = localStorage.getItem('ecoCurrentUser')
        || localStorage.getItem('currentUser')
        || sessionStorage.getItem('ecoCurrentUser');
    if (!raw) return null;
    try {
        const user = JSON.parse(raw);
        if (user && !user.role) {
            user.role = (user.email || '').trim().toLowerCase() === 'htmlsaborks210@gmail.com' ? 'admin' : 'user';
            localStorage.setItem('ecoCurrentUser', JSON.stringify(user));
        }
        return user;
    } catch (e) {
        return null;
    }
}

let currentUser = getCurrentUser();

const categoryConfig = {
    batteries: { name: 'Приём батареек', emoji: '🔋', color: '#f57c00' },
    clothes: { name: 'Старая одежда', emoji: '👕', color: '#8e24aa' },
    recycle: { name: 'Вторсырьё', emoji: '♻️', color: '#0288d1' },
    trails: { name: 'Зелёная тропа', emoji: '🥾', color: '#2e7d32' }
};

const authBtn = document.getElementById('authBtn');
const startAddModeBtn = document.getElementById('startAddModeBtn');
const guestHintBtn = document.getElementById('guestHintBtn');

function updateHeaderAuth() {
    currentUser = getCurrentUser();
    if (currentUser) {
        const isAdmin = currentUser.role === 'admin';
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

updateHeaderAuth();
window.addEventListener('pageshow', updateHeaderAuth);
window.addEventListener('storage', function () {
    updateHeaderAuth();
    renderMarkers(currentFilter);
});

function getUserFavorites() {
    if (!currentUser) return [];
    const allFavs = JSON.parse(localStorage.getItem('ecoFavorites')) || {};
    return allFavs[currentUser.email] || [];
}

window.toggleFavorite = function (objId) {
    if (!currentUser) return;
    const allFavs = JSON.parse(localStorage.getItem('ecoFavorites')) || {};
    let userFavs = allFavs[currentUser.email] || [];

    if (userFavs.includes(objId)) {
        userFavs = userFavs.filter(function (id) { return id !== objId; });
    } else {
        userFavs.push(objId);
    }

    allFavs[currentUser.email] = userFavs;
    localStorage.setItem('ecoFavorites', JSON.stringify(allFavs));
    renderMarkers(currentFilter);
};

window.deleteObjectFromMap = function (objId) {
    if (!currentUser || currentUser.role !== 'admin') return;
    if (!confirm('Удалить этот объект с карты?')) return;

    ecoObjects = ecoObjects.filter(function (obj) { return obj.id !== objId; });
    localStorage.setItem('filyEcoData', JSON.stringify(ecoObjects));
    renderMarkers(currentFilter);
};

function createCustomIcon(catInfo) {
    return L.divIcon({
        className: 'custom-map-pin',
        html: '<div style="' +
            'width: 36px;' +
            'height: 36px;' +
            'background-color:' + catInfo.color + ';' +
            'border-radius: 50% 50% 50% 0;' +
            'transform: rotate(-45deg);' +
            'border: 2px solid #ffffff;' +
            'box-shadow: 0 3px 8px rgba(0,0,0,0.35);' +
            'display: flex;' +
            'align-items: center;' +
            'justify-content: center;' +
            'margin-left: -18px;' +
            'margin-top: -36px;' +
            '">' +
                '<div style="' +
                'width: 24px;' +
                'height: 24px;' +
                'background: #ffffff;' +
                'border-radius: 50%;' +
                'transform: rotate(45deg);' +
                'display: flex;' +
                'align-items: center;' +
                'justify-content: center;' +
                'font-size: 14px;' +
                '">' + catInfo.emoji + '</div>' +
            '</div>',
        iconSize: L.point(0, 0),
        iconAnchor: L.point(0, 0),
        popupAnchor: L.point(0, -38)
    });
}

function renderMarkers(categoryFilter) {
    currentFilter = categoryFilter || 'all';
    markersLayer.clearLayers();
    const userFavs = getUserFavorites();

    ecoObjects.forEach(function (obj) {
        if (obj.status === 'На проверке' || obj.status === 'Отклонено') {
            return;
        }

        if (currentFilter === 'all' || obj.category === currentFilter) {
            const catInfo = categoryConfig[obj.category] || { name: 'Объект', emoji: '📍', color: '#2e7d32' };

            const marker = L.marker([obj.lat, obj.lng], {
                icon: createCustomIcon(catInfo)
            });

            let actionButtonsHtml = '';
            if (currentUser) {
                const isFav = userFavs.includes(obj.id);
                const favText = isFav ? '❤️ В избранном' : '🤍 В избранное';
                const favClass = isFav ? 'popup-action-btn fav-active' : 'popup-action-btn';
                actionButtonsHtml += '<button onclick="toggleFavorite(' + obj.id + ')" class="' + favClass + '">' + favText + '</button>';

                if (currentUser.role === 'admin') {
                    actionButtonsHtml += '<button onclick="deleteObjectFromMap(' + obj.id + ')" class="popup-action-btn btn-del-mini">🗑️ Удалить</button>';
                }
            }

            const lengthHtml = obj.length
                ? '<div class="popup-text"><b>Протяжённость:</b> ' + obj.length + '</div>'
                : '';

            const popupContent =
                '<div class="popup-title">' + obj.name + '</div>' +
                '<span class="popup-badge" style="background:' + catInfo.color + '">' + catInfo.name + '</span>' +
                '<div class="popup-text"><b>Локация:</b> ' + obj.address + '</div>' +
                lengthHtml +
                '<div class="popup-text"><b>Статус:</b> ' + (obj.status || 'Проверено') + '</div>' +
                '<div class="popup-text">' + obj.description + '</div>' +
                (actionButtonsHtml ? '<div class="popup-actions">' + actionButtonsHtml + '</div>' : '');

            marker.bindPopup(popupContent, {
                autoPan: false,
                maxWidth: 320,
                minWidth: 250
            });

            marker.on('click', function () {
                const targetPoint = map.project(marker.getLatLng(), map.getZoom());
                targetPoint.y -= 150;
                map.panTo(map.unproject(targetPoint, map.getZoom()), {
                    animate: true,
                    duration: 0.35
                });
            });

            markersLayer.addLayer(marker);
        }
    });
}

renderMarkers('all');

const filterButtons = document.querySelectorAll('.filter-btn');
filterButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
        filterButtons.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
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
const mapContainer = document.getElementById('map');

function enablePickMode() {
    isPickMode = true;
    pickModeBanner.classList.remove('hidden');
    mapContainer.style.cursor = 'crosshair';
}

function disablePickMode() {
    isPickMode = false;
    pickModeBanner.classList.add('hidden');
    mapContainer.style.cursor = '';
    if (tempMarker) {
        map.removeLayer(tempMarker);
        tempMarker = null;
    }
}

startAddModeBtn.onclick = enablePickMode;
cancelPickModeBtn.onclick = disablePickMode;

closeModalBtn.onclick = function () {
    modal.classList.add('hidden');
    disablePickMode();
};

map.on('click', function (e) {
    if (!isPickMode) return;

    selectedCoords = {
        lat: parseFloat(e.latlng.lat.toFixed(5)),
        lng: parseFloat(e.latlng.lng.toFixed(5))
    };

    if (tempMarker) map.removeLayer(tempMarker);
    tempMarker = L.marker([selectedCoords.lat, selectedCoords.lng]).addTo(map);

    modal.classList.remove('hidden');
});

addForm.addEventListener('submit', function (e) {
    e.preventDefault();
    currentUser = getCurrentUser();
    if (!selectedCoords || !currentUser) return;

    const isAdmin = currentUser.role === 'admin';
    const category = document.getElementById('objCategory').value;
    const lengthVal = document.getElementById('objLength').value.trim();

        const newObject = {
        id: Date.now(),
        name: document.getElementById('objName').value,
        category: category,
        address: document.getElementById('objAddress').value,
        length: category === 'trails' && lengthVal ? lengthVal : undefined,
        lat: selectedCoords.lat,
        lng: selectedCoords.lng,
        status: isAdmin ? 'Проверено' : 'На проверке',
        description: document.getElementById('objDesc').value,
        authorName: currentUser.name,
        authorEmail: currentUser.email
    };

    ecoObjects.push(newObject);
    localStorage.setItem('filyEcoData', JSON.stringify(ecoObjects));

    renderMarkers(currentFilter);
    addForm.reset();
    modal.classList.add('hidden');
    disablePickMode();

    if (isAdmin) {
        alert('Объект успешно добавлен на карту!');
    } else {
        alert('Заявка отправлена администратору! Объект появится на карте после проверки.');
    }
});

        