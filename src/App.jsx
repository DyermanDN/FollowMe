import React, { useState, useEffect, useRef } from 'react';
import logo from './assets/logo.png';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import LoginPad from './components/LoginPad';
import EvidenceCapture from './components/EvidenceCapture';
import StatusSelector from './components/StatusSelector';
import AdminDashboard from './components/AdminDashboard';
import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
const BackgroundGeolocation = registerPlugin('BackgroundGeolocation');
// Corrección para el icono de marcador (mantenido por si en el futuro se reactiva el mapa)

// Función para obtener la hora local en un formato legible
const getLocalTime = () => {
  return new Date().toLocaleString('es-PE', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  });
};

// URL DESPLEGADA DE GOOGLE APPS SCRIPT (se lee del archivo .env, nunca del código)
const GAS_URL = import.meta.env.VITE_GAS_URL;

// --- COMPONENTE PRINCIPAL (ORQUESTADOR) ---
export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('fleet_user');
    return saved ? JSON.parse(saved) : null;
  });

  const handleSetUser = (newUser) => {
    if (newUser) localStorage.setItem('fleet_user', JSON.stringify(newUser));
    else localStorage.removeItem('fleet_user');
    setUser(newUser);
  };

  const handleLogout = () => {
    localStorage.removeItem('fleet_user');
    localStorage.removeItem('fleet_status');
    localStorage.removeItem('fleet_dest');
    setUser(null);
  };

  if (!user) return <LoginPad onLogin={handleSetUser} gasUrl={GAS_URL} />;

  if (user.role === 'admin') {
    return <AdminDashboard onLogout={handleLogout} gasUrl={GAS_URL} />;
  }

  return <Dashboard user={user} onLogout={handleLogout} />;
}


// --- DASHBOARD COMPONENT ---
function Dashboard({ user, onLogout }) {
  const [status, setStatus] = useState(() => localStorage.getItem('fleet_status') || 'Inactivo');
  const [loading, setLoading] = useState(false);
  const [gpsError, setGpsError] = useState(false);
  const [activeDestination, setActiveDestination] = useState(() => {
    const saved = localStorage.getItem('fleet_dest');
    return saved ? JSON.parse(saved) : null;
  });

  // Refs para evitar variables obsoletas (stale closures) en el callback de segundo plano
  const statusRef = useRef(status);
  const userRef = useRef(user);
  const activeDestRef = useRef(activeDestination);

  useEffect(() => { statusRef.current = status; }, [status]);
  useEffect(() => { userRef.current = user; }, [user]);
  useEffect(() => { activeDestRef.current = activeDestination; }, [activeDestination]);

  // Estado para el mapa y ref para envíos en background
  const [position, setPosition] = useState(null);
  const latestLocation = useRef(null);
  const lastSentTime = useRef(0);
  const [mockActive, setMockActive] = useState(false);

  // Hook de Geolocalización (Background & Fallbacks)
  useEffect(() => {
    let watchId;
    let mockInterval;
    let bgWatcherId;

    const updateLocation = (lat, lng) => {
      latestLocation.current = { lat, lng };
      setPosition([lat, lng]);
      setGpsError(false);
    };

    const sendCurrentLocation = (lat, lng) => {
      const now = Date.now();
      // Acelerador (Throttle): No enviar más de una vez cada 30 segundos
      if (now - lastSentTime.current < 30000) return;

      const currentStatus = statusRef.current;
      const currentUser = userRef.current;
      const currentDest = activeDestRef.current;

      if (currentStatus !== 'Inactivo' && (lat || latestLocation.current)) {
        const sendLat = lat || latestLocation.current?.lat;
        const sendLng = lng || latestLocation.current?.lng;

        lastSentTime.current = now;

        const payload = {
          action: 'sendLocation',
          userId: currentUser.id,
          usuario: currentUser.nombre,
          vehiculo: currentUser.vehiculo,
          lat: sendLat,
          lng: sendLng,
          status: currentStatus,
          destinoInfo: currentDest ? `${currentDest.cliente} - ${currentDest.distrito}` : '',
          timestamp: getLocalTime()
        };

        if (Capacitor.isNativePlatform()) {
          CapacitorHttp.post({
            url: GAS_URL,
            headers: { 'Content-Type': 'text/plain' },
            data: JSON.stringify(payload)
          }).catch(console.error);
        } else {
          fetch(GAS_URL, {
            method: 'POST',
            body: JSON.stringify(payload)
          }).catch(console.error);
        }
      }
    };

    const setupNativeTracking = async () => {
      try {
        // Pedimos permiso de notificaciones primero (Obligatorio en Android 13+ para evitar que maten el proceso)
        await LocalNotifications.requestPermissions();

        const watcher = await BackgroundGeolocation.addWatcher(
          {
            backgroundMessage: "La app está usando el GPS para actualizar tu ruta.",
            backgroundTitle: "Rastreo de Flota Activo",
            requestPermissions: true,
            stale: false,
            distanceFilter: 0 // 0 = GPS siempre activo, envía aunque no haya movimiento
          },
          function callback(location, error) {
            if (error) {
              console.error("BG Geo Error", error);
              setGpsError(true);
              return;
            }
            if (location) {
              updateLocation(location.latitude, location.longitude);
              // Forzamos el envío desde este callback porque en segundo plano el setInterval está pausado
              sendCurrentLocation(location.latitude, location.longitude);
            }
          }
        );
        bgWatcherId = watcher;
      } catch (e) {
        console.error("Error iniciando GPS nativo", e);
      }
    };

    if (mockActive) {
      // Mock inicial si no hay posición
      if (!latestLocation.current) updateLocation(-12.046374, -77.042793); // Ubicación por defecto

      mockInterval = setInterval(() => {
        if (latestLocation.current) {
          const newLat = latestLocation.current.lat + 0.0001; // Simula movimiento
          const newLng = latestLocation.current.lng + 0.0001;
          updateLocation(newLat, newLng);
        }
      }, 3000);
    } else if (Capacitor.isNativePlatform()) {
      setupNativeTracking();
    } else {
      if ("geolocation" in navigator) {
        watchId = navigator.geolocation.watchPosition(
          (pos) => updateLocation(pos.coords.latitude, pos.coords.longitude),
          (error) => {
            console.error("GPS Error:", error);
            setGpsError(true);
          },
          { enableHighAccuracy: true, maximumAge: 10000, timeout: 5000 }
        );
      } else {
        setGpsError(true);
      }
    }

    // Envío de tracking cada 1 minuto para tener data fresca si no hay movimiento
    const dataInterval = setInterval(() => sendCurrentLocation(), 60000);

    // Event listener para cuando la app pasa a segundo plano
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        sendCurrentLocation();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (watchId) navigator.geolocation.clearWatch(watchId);
      if (mockInterval) clearInterval(mockInterval);
      if (bgWatcherId) BackgroundGeolocation.removeWatcher({ id: bgWatcherId });
      clearInterval(dataInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [mockActive]);

  const updateStatus = async (newStatus, payload = null) => {
    setLoading(true);
    try {
      // Si el payload es de tipo KM o Combustible, enviarlo a la hoja Combustible
      if (payload && (payload.type === 'km' || payload.type === 'fuel')) {
        await fetch(GAS_URL, {
          method: 'POST',
          body: JSON.stringify({
            action: 'submitFuel',
            userId: user.id,
            usuario: user.nombre,
            vehiculo: user.vehiculo,
            kilometraje: payload.kilometraje,
            litros: payload.litros || '',
            timestamp: getLocalTime()
          })
        });
      }

      // 1. Actualizar estado en "Viajes"
      await fetch(GAS_URL, {
        method: 'POST',
        body: JSON.stringify({
          action: 'updateStatus',
          userId: user.id,
          usuario: user.nombre,
          vehiculo: user.vehiculo,
          status: newStatus,
          lat: latestLocation.current?.lat || '',
          lng: latestLocation.current?.lng || '',
          destinoInfo: (payload && payload.type === 'destination')
            ? `${payload.cliente} - ${payload.distrito}`
            : (activeDestination && newStatus === 'Saliendo a destino' ? `${activeDestination.cliente} - ${activeDestination.distrito}` : ''),
          timestamp: getLocalTime()
        })
      });

      // 2. Si hay datos de destino, enviar a "Despachos"
      if (payload && payload.type === 'destination') {
        await fetch(GAS_URL, {
          method: 'POST',
          body: JSON.stringify({
            action: 'submitDispatch',
            userId: user.id,
            usuario: user.nombre,
            vehiculo: user.vehiculo,
            status: newStatus,
            cliente: payload.cliente,
            provincia: payload.provincia,
            distrito: payload.distrito,
            direccion: payload.direccion,
            lat: latestLocation.current?.lat || '',
            lng: latestLocation.current?.lng || '',
            timestamp: getLocalTime()
          })
        });
        setActiveDestination(payload);
        localStorage.setItem('fleet_dest', JSON.stringify(payload));
      } else if (newStatus !== 'Saliendo a destino') {
        setActiveDestination(null);
        localStorage.removeItem('fleet_dest');
      }

      setStatus(newStatus);
      localStorage.setItem('fleet_status', newStatus);
    } catch (e) {
      alert("Error de red al actualizar estado.");
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen text-gray-900 dark:text-gray-100 pb-24 font-sans">
      <header className="bg-white/70 dark:bg-gray-900/70 backdrop-blur-md p-4 shadow-sm border-b border-white/20 dark:border-gray-700/50 flex justify-between items-center sticky top-0 z-50">
        <div className="flex items-center space-x-3">
          <div className="h-8 w-auto">
            <img src={logo} alt="Neopack Logo" className="h-full w-auto object-contain" />
          </div>
          <div className="border-l border-gray-200 dark:border-gray-700 pl-3">
            <div className="flex items-center space-x-2">
              <h1 className="text-lg font-bold text-gray-800 dark:text-white leading-tight">{user.nombre}</h1>
              <span className="bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 text-[10px] px-2 py-0.5 rounded-md font-bold tracking-wider">{user.vehiculo}</span>
            </div>
            <p className="text-blue-600 dark:text-blue-400 text-xs font-bold uppercase tracking-wider">{status}</p>
          </div>
        </div>
        <button onClick={onLogout} className="bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 p-2 rounded-xl shadow-sm transition active:scale-95">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
        </button>
      </header>

      <main className="p-4 space-y-6 max-w-lg mx-auto">
        <section>
          {gpsError && !mockActive ? (
            <div className="bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 p-4 rounded-xl border border-red-300 font-bold shadow-sm flex items-center">
              <span className="text-2xl mr-3">⚠️</span>
              <span>GPS Inactivo. Active la ubicación.</span>
            </div>
          ) : (
            <div className="bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300 p-4 rounded-xl border border-emerald-200 dark:border-emerald-800/50 font-bold shadow-sm flex items-center justify-between">
              <div className="flex items-center">
                <span className="relative flex h-3 w-3 mr-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                </span>
                <span>GPS Activo (Conectado)</span>
              </div>
              {(GAS_URL === 'https://script.google.com/macros/s/AKfycbxXxqR-nDRA9RYtNVX42sCD3kmL2qthgYKynPvaxc88aExacngcG6Y4qdmIvCfJYQBS8g/exec' || !GAS_URL) && (
                <button
                  onClick={() => setMockActive(!mockActive)}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm transition ${mockActive ? 'bg-red-500 text-white' : 'bg-white dark:bg-gray-800 text-gray-800 dark:text-white'}`}
                >
                  {mockActive ? '🛑 Detener Sim' : '🚗 Simular Mov'}
                </button>
              )}
            </div>
          )}
        </section>

        <section>
          <StatusSelector currentStatus={status} onUpdateStatus={updateStatus} loading={loading} activeDestination={activeDestination} />
          {activeDestination && status === 'Saliendo a destino' && (
            <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-2xl animate-fade-in shadow-sm">
              <h3 className="text-sm font-bold text-blue-800 dark:text-blue-300 mb-1 flex items-center">
                <span className="mr-2">📍</span> Destino Actual
              </h3>
              <p className="text-gray-800 dark:text-gray-200 font-semibold text-lg">{activeDestination.cliente}</p>
              <p className="text-gray-600 dark:text-gray-400 text-sm">{activeDestination.direccion}, {activeDestination.distrito} ({activeDestination.provincia})</p>
            </div>
          )}
        </section>

        <section>
          <h2 className="text-xl font-bold mb-3 border-b border-gray-300 dark:border-gray-700 pb-1">Evidencias</h2>
          <EvidenceCapture userId={user.id} gasUrl={GAS_URL} />
        </section>
      </main>
    </div>
  );
}


