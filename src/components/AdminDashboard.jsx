import React, { useState, useEffect, useRef, useMemo } from 'react';
import logo from '../assets/logo.png';
import { MapContainer, TileLayer, Marker, Popup, useMap, Polyline, CircleMarker } from 'react-leaflet';
import L from 'leaflet';
import { Capacitor, CapacitorHttp } from '@capacitor/core';

// Helper: GET nativo en Android (evita redireccionamientos de CORS en WebView)
const nativeGet = async (url) => {
  if (Capacitor.isNativePlatform()) {
    const resp = await CapacitorHttp.get({ url });
    return resp.data; // Ya es el objeto parseado
  } else {
    const resp = await fetch(url);
    return resp.json();
  }
};

// Función matemática para calcular el rumbo (bearing) en grados (0 a 360)
function calculateBearing(lat1, lng1, lat2, lng2) {
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const lat1Rad = lat1 * Math.PI / 180;
  const lat2Rad = lat2 * Math.PI / 180;

  const y = Math.sin(dLng) * Math.cos(lat2Rad);
  const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) -
            Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLng);

  let brng = Math.atan2(y, x) * 180 / Math.PI;
  return (brng + 360) % 360;
}

// Icono camión de vista superior (top-down) con rotación dinámica en SVG
const createTruckIcon = (bearing) => {
  return L.divIcon({
    html: `
      <div style="transform: rotate(${bearing}deg); transition: transform 0.5s ease-in-out; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Sombra del camión -->
          <rect x="6" y="5" width="20" height="24" rx="4" fill="rgba(0,0,0,0.15)" />
          
          <!-- Llantas izquierdas -->
          <rect x="3" y="6" width="3" height="5" rx="1" fill="#1e293b" />
          <rect x="3" y="21" width="3" height="5" rx="1" fill="#1e293b" />
          
          <!-- Llantas derechas -->
          <rect x="26" y="6" width="3" height="5" rx="1" fill="#1e293b" />
          <rect x="26" y="21" width="3" height="5" rx="1" fill="#1e293b" />
          
          <!-- Cabina (frontal, mira hacia el norte/arriba) -->
          <rect x="6" y="4" width="20" height="9" rx="2" fill="#1e3a8a" />
          <!-- Parabrisas -->
          <path d="M8 5.5 H24 L21 8.5 H11 L8 5.5 Z" fill="#60a5fa" />
          
          <!-- Remolque/Caja (Rojo Neopack) -->
          <rect x="5" y="12" width="22" height="16" rx="2" fill="#ef4444" stroke="#b91c1c" stroke-width="0.5" />
          
          <!-- Detalles en el techo del remolque -->
          <line x1="9" y1="16" x2="23" y2="16" stroke="#f87171" stroke-width="1.5" />
          <line x1="9" y1="20" x2="23" y2="20" stroke="#f87171" stroke-width="1.5" />
          <line x1="9" y1="24" x2="23" y2="24" stroke="#f87171" stroke-width="1.5" />
        </svg>
      </div>
    `,
    className: 'custom-truck-icon',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16]
  });
};

// Icono inicio de ruta (verde)
const startIcon = new L.Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/1483/1483336.png',
  iconSize: [28, 28], iconAnchor: [14, 28], popupAnchor: [0, -28],
});
// Icono fin de ruta (rojo)
const endIcon = new L.Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/1483/1483356.png',
  iconSize: [28, 28], iconAnchor: [14, 28], popupAnchor: [0, -28],
});

// Componente para re-centrar el mapa al cargar todos los marcadores
function BoundsUpdater({ markers }) {
  const map = useMap();
  useEffect(() => {
    if (markers.length > 0) {
      const bounds = L.latLngBounds(markers.map(m => [m.lat, m.lng]));
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    }
  }, [markers, map]);
  return null;
}

export default function AdminDashboard({ onLogout, gasUrl }) {
  const [fleet, setFleet] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(new Date());

  // Refs para tracking de coordenadas previas y rumbos de unidades
  const prevCoordsRef = useRef({});
  const bearingsRef = useRef({});

  // Estado para el modo Historial
  const [viewMode, setViewMode] = useState('live');
  const [vehiclesList, setVehiclesList] = useState([]);
  const [historyFilter, setHistoryFilter] = useState({
    vehiculo: '',
    fecha: new Date().toLocaleDateString('en-CA')
  });
  const [historyRoute, setHistoryRoute] = useState([]);
  const [historyStatus, setHistoryStatus] = useState('');

  // Timeline player
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [timeFrom, setTimeFrom] = useState('');
  const [timeTo, setTimeTo] = useState('');
  const playRef = useRef(null);

  // Cargar lista de vehículos al inicio
  useEffect(() => {
    if (gasUrl) {
      nativeGet(gasUrl + '?action=getVehicles')
        .then(data => { if (data.success && data.vehiculos.length > 0) setVehiclesList(data.vehiculos); })
        .catch(err => console.error('Error cargando vehículos:', err));
    }
  }, [gasUrl]);

  // Lista combinada de vehículos para dropdown
  const vehiclesForDropdown = useMemo(() => {
    const fromFleet = fleet.map(u => u.vehiculo).filter(Boolean);
    return [...new Set([...vehiclesList, ...fromFleet])].sort();
  }, [vehiclesList, fleet]);

  // Ruta filtrada por rango horario
  const filteredRoute = useMemo(() => {
    if (!timeFrom && !timeTo) return historyRoute;
    return historyRoute.filter(p => {
      // timestamp: "06/05/2026, 23:08:18"
      const parts = p.timestamp.split(', ');
      const hhmm = parts.length > 1 ? parts[1].substring(0, 5) : p.timestamp.substring(0, 5);
      if (timeFrom && hhmm < timeFrom) return false;
      if (timeTo && hhmm > timeTo) return false;
      return true;
    });
  }, [historyRoute, timeFrom, timeTo]);

  // Segmentos de polyline: azul=recorrido, gris=restante
  const pastSegment = useMemo(() => filteredRoute.slice(0, selectedIdx + 1).map(p => [p.lat, p.lng]), [filteredRoute, selectedIdx]);
  const futureSegment = useMemo(() => filteredRoute.slice(selectedIdx).map(p => [p.lat, p.lng]), [filteredRoute, selectedIdx]);
  const currentPoint = filteredRoute[selectedIdx];

  // Rumbo actual en base al trayecto del historial
  const currentBearing = useMemo(() => {
    if (filteredRoute.length < 2 || selectedIdx === undefined || selectedIdx === null) return 0;
    let p1, p2;
    if (selectedIdx < filteredRoute.length - 1) {
      p1 = filteredRoute[selectedIdx];
      p2 = filteredRoute[selectedIdx + 1];
    } else {
      p1 = filteredRoute[selectedIdx - 1];
      p2 = filteredRoute[selectedIdx];
    }
    return calculateBearing(p1.lat, p1.lng, p2.lat, p2.lng);
  }, [filteredRoute, selectedIdx]);

  // Reproducción automática
  useEffect(() => {
    if (isPlaying) {
      playRef.current = setInterval(() => {
        setSelectedIdx(prev => {
          if (prev >= filteredRoute.length - 1) { setIsPlaying(false); return prev; }
          return prev + 1;
        });
      }, 400);
    } else {
      clearInterval(playRef.current);
    }
    return () => clearInterval(playRef.current);
  }, [isPlaying, filteredRoute.length]);

  // Resetear al cargar nueva ruta
  useEffect(() => {
    setSelectedIdx(0);
    setIsPlaying(false);
    setTimeFrom('');
    setTimeTo('');
  }, [historyRoute]);

  const fetchFleetStatus = async () => {
    if (!gasUrl) { setLoading(false); return; }
    try {
      const data = await nativeGet(gasUrl + '?action=getFleetStatus');

      if (data.success) {
        const validFleet = data.fleet.filter(v =>
          v.lat && v.lng &&
          v.status !== 'Fin de turno' &&
          v.status !== 'Inactivo'
        );

        // Calcular y actualizar rumbos
        const newBearings = { ...bearingsRef.current };
        const currentCoords = {};

        validFleet.forEach(unit => {
          const plate = unit.vehiculo;
          const prev = prevCoordsRef.current[plate];
          currentCoords[plate] = { lat: unit.lat, lng: unit.lng };

          if (prev) {
            const latDiff = Math.abs(prev.lat - unit.lat);
            const lngDiff = Math.abs(prev.lng - unit.lng);
            // Ignorar pequeños ruidos del GPS (cambios menores a ~5-10m)
            if (latDiff > 0.00005 || lngDiff > 0.00005) {
              newBearings[plate] = calculateBearing(prev.lat, prev.lng, unit.lat, unit.lng);
            }
          } else {
            if (newBearings[plate] === undefined) {
              newBearings[plate] = 0; // Apuntar al norte por defecto
            }
          }
        });

        prevCoordsRef.current = currentCoords;
        bearingsRef.current = newBearings;

        setFleet(validFleet);
        setError(false);
      } else {
        setError(true);
      }
    } catch (err) {
      console.error("Error fetching fleet", err);
      setError(true);
    }
    setLoading(false);
    setLastUpdate(new Date());
  };


  const handleClearMap = async () => {
    if (!window.confirm("¿Estás seguro de limpiar todas las unidades del mapa? Esto borrará el registro actual en la base de datos.")) return;

    setLoading(true);
    try {
      if (Capacitor.isNativePlatform()) {
        await CapacitorHttp.post({
          url: gasUrl,
          headers: { 'Content-Type': 'text/plain' },
          data: JSON.stringify({ action: 'clearFleetStatus' })
        });
      } else {
        await fetch(gasUrl, { method: 'POST', body: JSON.stringify({ action: 'clearFleetStatus' }) });
      }
      fetchFleetStatus();
    } catch (err) {
      console.error(err);
      setError(true);
      setLoading(false);
    }
  };

  const fetchHistory = async () => {
    if (!historyFilter.vehiculo || !historyFilter.fecha) return;
    setLoading(true);
    setHistoryStatus('Buscando...');
    setHistoryRoute([]);
    try {
      // Formatear de YYYY-MM-DD a DD/MM/YYYY para Sheets
      const [year, month, day] = historyFilter.fecha.split('-');
      const formattedDate = `${day}/${month}/${year}`;

      const url = `${gasUrl}?action=getHistory&vehiculo=${encodeURIComponent(historyFilter.vehiculo)}&fecha=${encodeURIComponent(formattedDate)}`;
      console.log('Fetching history:', url);
      const data = await nativeGet(url);
      console.log('History response:', JSON.stringify(data));

      if (data.success) {
        const validPoints = data.history.filter(p => p.lat && p.lng);
        setHistoryRoute(validPoints);
        if (validPoints.length === 0) {
          setHistoryStatus(`⚠️ El servidor devolvió 0 puntos para ${historyFilter.vehiculo} el ${formattedDate}.`);
        } else {
          setHistoryStatus(`✅ ${validPoints.length} puntos encontrados`);
        }
      } else {
        setHistoryStatus(`❌ Error del servidor: ${data.error || 'desconocido'}`);
        setError(true);
      }
    } catch (err) {
      console.error("Error fetching history", err);
      setHistoryStatus(`❌ Error de red: ${err.message}`);
      setError(true);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchFleetStatus();
    // Actualizar cada 30 segundos
    const interval = setInterval(fetchFleetStatus, 30000);
    return () => clearInterval(interval);
  }, [gasUrl]);

  return (
    <div className="flex flex-col h-screen w-full bg-gray-100 dark:bg-gray-900 font-sans">
      <header className="bg-white dark:bg-gray-800 shadow-md p-2 sm:p-4 flex justify-between items-center z-50 gap-2">
        <div className="flex items-center space-x-2 sm:space-x-4">
          <div className="h-6 sm:h-10 w-auto flex-shrink-0">
            <img src={logo} alt="Neopack Logo" className="h-full w-auto object-contain" />
          </div>
          <div className="border-l border-gray-200 dark:border-gray-700 pl-2 sm:pl-4">
            <h1 className="text-sm sm:text-xl font-bold text-gray-800 dark:text-white leading-tight">Centro de Monitoreo</h1>
            <p className="text-[10px] sm:text-sm text-gray-500 dark:text-gray-400">
              {loading ? 'Actualizando...' : (
                <>
                  <span className="hidden sm:inline">Última actualización: </span>
                  {lastUpdate.toLocaleTimeString()}
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex bg-gray-200 dark:bg-gray-700 p-0.5 sm:p-1 rounded-lg mx-1 sm:mx-4 flex-shrink-0">
          <button
            onClick={() => setViewMode('live')}
            className={`px-2 py-1 sm:px-4 sm:py-1.5 rounded-md text-[10px] sm:text-sm font-bold transition-colors ${viewMode === 'live' ? 'bg-white dark:bg-gray-800 shadow text-blue-600 dark:text-blue-400' : 'text-gray-500'}`}
          >
            En Vivo
          </button>
          <button
            onClick={() => setViewMode('history')}
            className={`px-2 py-1 sm:px-4 sm:py-1.5 rounded-md text-[10px] sm:text-sm font-bold transition-colors ${viewMode === 'history' ? 'bg-white dark:bg-gray-800 shadow text-blue-600 dark:text-blue-400' : 'text-gray-500'}`}
          >
            Historial
          </button>
        </div>

        <div className="flex items-center space-x-1.5 sm:space-x-3 flex-shrink-0">
          <div className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400 px-2 py-0.5 sm:px-3 sm:py-1 rounded-lg font-bold text-[10px] sm:text-sm hidden sm:block">
            {fleet.length} <span className="hidden md:inline">Unidades Activas</span><span className="md:hidden">Activas</span>
          </div>
          <button
            onClick={handleClearMap}
            title="Limpiar Mapa"
            className="bg-red-50 hover:bg-red-100 dark:bg-red-900/30 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 p-1.5 sm:p-2.5 rounded-xl shadow-sm transition active:scale-95"
          >
            <svg className="w-4 h-4 sm:w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
          <button onClick={onLogout} title="Cerrar Sesión" className="bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300 p-1.5 sm:p-2.5 rounded-xl shadow-sm transition active:scale-95">
            <svg className="w-4 h-4 sm:w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
          </button>
        </div>
      </header>

      <main className="flex-1 relative z-0">
        {error && (
          <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-[1000] bg-red-100 border border-red-400 text-red-700 px-4 py-2 rounded-xl shadow-lg font-bold">
            Error de conexión con el servidor.
          </div>
        )}

        {/* Panel Flotante de Controles de Historial */}
        {viewMode === 'history' && (
          <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-[1000] bg-white/90 dark:bg-gray-800/90 backdrop-blur-md p-4 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 flex flex-wrap gap-3 items-end w-[90%] max-w-2xl">
            <div className="flex-1 min-w-[150px]">
              <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">Vehículo</label>
              <select
                className="w-full p-2 border rounded-lg bg-gray-50 dark:bg-gray-700 dark:border-gray-600 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                value={historyFilter.vehiculo}
                onChange={(e) => setHistoryFilter({ ...historyFilter, vehiculo: e.target.value })}
              >
                <option value="">Seleccione unidad...</option>
                {vehiclesForDropdown.map((v, i) => <option key={i} value={v}>{v}</option>)}
              </select>
            </div>
            <div className="flex-1 min-w-[150px]">
              <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">Fecha</label>
              <input
                type="date"
                className="w-full p-2 border rounded-lg bg-gray-50 dark:bg-gray-700 dark:border-gray-600 dark:text-white outline-none focus:ring-2 focus:ring-blue-500"
                value={historyFilter.fecha}
                onChange={(e) => setHistoryFilter({ ...historyFilter, fecha: e.target.value })}
              />
            </div>
            <button
              onClick={fetchHistory}
              disabled={!historyFilter.vehiculo || loading}
              className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg font-bold disabled:opacity-50 shadow-md transition-all active:scale-95"
            >
              {loading ? 'Buscando...' : 'Buscar'}
            </button>
            {historyStatus && (
              <div className="w-full text-xs font-semibold mt-1 px-1 text-gray-600 dark:text-gray-300">
                {historyStatus}
              </div>
            )}
          </div>
        )}

        <MapContainer center={[-12.046374, -77.042793]} zoom={11} className="w-full h-full" zoomControl={false}>
          <TileLayer
            url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          />
          <BoundsUpdater markers={viewMode === 'live' ? fleet : historyRoute} />

          {/* MODO EN VIVO */}
          {viewMode === 'live' && fleet.map((unit, idx) => {
            const bearing = bearingsRef.current[unit.vehiculo] || 0;
            return (
              <Marker key={idx} position={[unit.lat, unit.lng]} icon={createTruckIcon(bearing)}>
                <Popup className="custom-popup">
                  <div className="p-1 min-w-[200px]">
                    <h3 className="font-bold text-lg text-blue-800 border-b pb-1 mb-2">{unit.vehiculo}</h3>
                    <div className="space-y-1 text-sm text-gray-700">
                      <p><span className="font-semibold">Conductor:</span> {unit.usuario}</p>
                      <p><span className="font-semibold">Estado:</span> <span className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-800">{unit.status}</span></p>
                      {unit.destinoInfo && (
                        <div className="mt-2 bg-blue-50 p-2 rounded border border-blue-100">
                          <p className="font-semibold text-blue-800 text-xs uppercase mb-0.5">Destino</p>
                          <p className="font-medium">{unit.destinoInfo}</p>
                        </div>
                      )}
                      <p className="text-xs text-gray-400 mt-2 text-right">
                        {unit.timestamp}
                      </p>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {/* MODO HISTORIAL */}
          {viewMode === 'history' && filteredRoute.length > 0 && (
            <>
              {/* Tramo futuro (gris) */}
              {futureSegment.length > 1 && <Polyline positions={futureSegment} color="#9ca3af" weight={4} opacity={0.5} />}
              {/* Tramo recorrido (azul) */}
              {pastSegment.length > 1 && <Polyline positions={pastSegment} color="#3b82f6" weight={5} opacity={0.9} />}
              {/* Punto de inicio */}
              <Marker position={[filteredRoute[0].lat, filteredRoute[0].lng]} icon={startIcon}>
                <Popup><div className="p-1"><p className="font-bold text-green-700">🟢 INICIO</p><p className="text-xs">{filteredRoute[0].timestamp}</p></div></Popup>
              </Marker>
              {/* Punto de fin */}
              <Marker position={[filteredRoute[filteredRoute.length-1].lat, filteredRoute[filteredRoute.length-1].lng]} icon={endIcon}>
                <Popup><div className="p-1"><p className="font-bold text-red-600">🔴 FIN</p><p className="text-xs">{filteredRoute[filteredRoute.length-1].timestamp}</p></div></Popup>
              </Marker>
              {/* Marcador móvil de posición actual (Camión Rotativo) */}
              {currentPoint && (
                <Marker
                  position={[currentPoint.lat, currentPoint.lng]}
                  icon={createTruckIcon(currentBearing)}
                >
                  <Popup><div className="p-1"><p className="font-bold text-orange-600">📍 Posición seleccionada</p><p className="text-xs font-mono">{currentPoint.timestamp}</p></div></Popup>
                </Marker>
              )}
            </>
          )}
        </MapContainer>

        {/* Leyenda flotante (Solo en Vivo) */}
        {viewMode === 'live' && (
          <div className="absolute bottom-6 left-6 z-[1000] bg-white/90 dark:bg-gray-800/90 backdrop-blur-md p-4 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700 max-h-[300px] overflow-y-auto w-64 hidden md:block">
            <h3 className="font-bold text-gray-800 dark:text-white mb-3 text-sm uppercase tracking-wider">Unidades en Ruta ({fleet.length})</h3>
            <div className="space-y-3">
              {fleet.length === 0 && <p className="text-sm text-gray-500 italic dark:text-gray-400">No hay unidades activas</p>}
              {fleet.map((unit, idx) => (
                <div key={idx} className="flex flex-col border-l-4 border-blue-500 pl-3">
                  <span className="font-bold text-gray-800 dark:text-white text-sm">{unit.vehiculo}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400 truncate">{unit.status}</span>
                  {unit.destinoInfo && (
                    <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold truncate mt-0.5" title={unit.destinoInfo}>
                      Destino: {unit.destinoInfo}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── PANEL DE TIMELINE (Solo en Historial con datos) ── */}
        {viewMode === 'history' && filteredRoute.length > 0 && (
          <div className="absolute bottom-0 left-0 right-0 z-[1000] bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-t border-gray-200 dark:border-gray-700 shadow-2xl p-3">
            {/* Fila superior: info + filtro horario */}
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="text-xs font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">📍 {currentPoint?.timestamp || ''}</span>
              <span className="text-xs text-gray-500">Punto {selectedIdx + 1} de {filteredRoute.length}</span>
              <div className="flex items-center gap-1 ml-auto">
                <span className="text-xs text-gray-500 font-semibold">Filtrar:</span>
                <input type="time" value={timeFrom} onChange={e => { setTimeFrom(e.target.value); setSelectedIdx(0); }}
                  className="text-xs border rounded px-1 py-0.5 dark:bg-gray-800 dark:border-gray-600 dark:text-white" />
                <span className="text-xs text-gray-400">–</span>
                <input type="time" value={timeTo} onChange={e => { setTimeTo(e.target.value); setSelectedIdx(0); }}
                  className="text-xs border rounded px-1 py-0.5 dark:bg-gray-800 dark:border-gray-600 dark:text-white" />
                {(timeFrom || timeTo) && (
                  <button onClick={() => { setTimeFrom(''); setTimeTo(''); setSelectedIdx(0); }}
                    className="text-xs text-red-500 font-bold px-1">✕</button>
                )}
              </div>
            </div>
            {/* Slider */}
            <input type="range" min={0} max={filteredRoute.length - 1} value={selectedIdx}
              onChange={e => { setSelectedIdx(Number(e.target.value)); setIsPlaying(false); }}
              className="w-full h-2 accent-orange-500 cursor-pointer mb-2"
            />
            {/* Controles de reproducción */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-500 font-mono">{filteredRoute[0]?.timestamp?.split(', ')[1] || '00:00'}</span>
              <div className="flex gap-2">
                <button onClick={() => { setSelectedIdx(0); setIsPlaying(false); }}
                  className="bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 text-gray-700 dark:text-white p-1.5 rounded-lg text-sm transition active:scale-95" title="Volver al inicio">⏮</button>
                <button onClick={() => setIsPlaying(p => !p)}
                  className={`px-4 py-1.5 rounded-lg font-bold text-sm transition active:scale-95 shadow ${ isPlaying ? 'bg-orange-500 text-white' : 'bg-blue-600 text-white hover:bg-blue-700' }`}>
                  {isPlaying ? '⏸ Pausar' : '▶ Reproducir'}
                </button>
                <button onClick={() => { setSelectedIdx(filteredRoute.length - 1); setIsPlaying(false); }}
                  className="bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 text-gray-700 dark:text-white p-1.5 rounded-lg text-sm transition active:scale-95" title="Ir al final">⏭</button>
              </div>
              <span className="text-xs text-gray-500 font-mono">{filteredRoute[filteredRoute.length-1]?.timestamp?.split(', ')[1] || '23:59'}</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
