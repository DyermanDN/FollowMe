import React, { useState, useEffect } from 'react';

const PIN_LENGTH = 4;
const VEHICULOS_FALLBACK = [
  "ABC-123 (Furgón)", "DEF-456 (Camioneta)", "GHI-789 (Furgón)", "JKL-012 (Camión)", "MNO-345 (Camión)"
];

export default function LoginPad({ onLogin, gasUrl }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tempUser, setTempUser] = useState(null);
  const [vehiculo, setVehiculo] = useState('');
  const [vehiculosDisponibles, setVehiculosDisponibles] = useState([]);
  const [loadingVehicles, setLoadingVehicles] = useState(false);

  useEffect(() => {
    const fetchVehicles = async () => {
      if (!gasUrl) {
        setVehiculosDisponibles(VEHICULOS_FALLBACK);
        return;
      }
      setLoadingVehicles(true);
      try {
        const res = await fetch(gasUrl + '?action=getVehicles');
        const data = await res.json();
        if (data.success && data.vehiculos.length > 0) {
          setVehiculosDisponibles(data.vehiculos);
        } else {
          setVehiculosDisponibles(VEHICULOS_FALLBACK); // Fallback si la hoja está vacía
        }
      } catch (err) {
        console.error('Error loading vehicles', err);
        setVehiculosDisponibles(VEHICULOS_FALLBACK);
      }
      setLoadingVehicles(false);
    };
    fetchVehicles();
  }, [gasUrl]);

  useEffect(() => {
    if (pin.length === PIN_LENGTH) {
      handleLogin(pin);
    }
  }, [pin]);

  const handleKeyPress = (num) => {
    if (pin.length < PIN_LENGTH && !loading) {
      setPin(prev => prev + num);
      setError(false);
    }
  };

  const handleDelete = () => {
    if (!loading) {
      setPin(prev => prev.slice(0, -1));
      setError(false);
    }
  };

  const handleLogin = async (currentPin) => {
    setLoading(true);
    try {
      const response = await fetch(gasUrl, {
        method: 'POST',
        body: JSON.stringify({ action: 'login', pin: currentPin })
      });
      const data = await response.json();
      if (data.success) {
        // Si el rol devuelto es 'admin'
        const isExcelAdmin = (data.user.role && data.user.role.toLowerCase() === 'admin') ||
          (data.user.nombre.toLowerCase().includes('admin'));

        if (isExcelAdmin) {
          onLogin({ ...data.user, role: 'admin' });
        } else {
          setTempUser(data.user);
        }
      } else {
        setError(true);
        setPin('');
      }
    } catch (err) {
      console.error('Login error', err);
      setError(true);
      setPin('');
    }
    setLoading(false);
  };

  // Generate dots
  const dots = [];
  for (let i = 0; i < PIN_LENGTH; i++) {
    dots.push(
      <div
        key={i}
        className={`w-4 h-4 rounded-full transition-all duration-300 ${i < pin.length
          ? 'bg-blue-600 dark:bg-blue-400 scale-110 shadow-[0_0_10px_rgba(37,99,235,0.8)]'
          : 'bg-gray-300 dark:bg-gray-600'
          }`}
      />
    );
  }

  if (tempUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 p-4 font-sans select-none animate-fade-in">
        <div className="w-full max-w-sm bg-white dark:bg-gray-800 rounded-3xl shadow-2xl p-8 flex flex-col items-center border border-gray-100 dark:border-gray-700">
          <div className="w-16 h-16 bg-emerald-500 text-white rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/30">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-800 dark:text-white mb-2">¡Hola, {tempUser.nombre}!</h2>
          <p className="text-gray-500 dark:text-gray-400 mb-6 text-sm text-center">Para iniciar su turno, seleccione el vehículo que conducirá hoy.</p>

          <div className="w-full relative mb-6">
            <select
              value={vehiculo}
              onChange={e => setVehiculo(e.target.value)}
              disabled={loadingVehicles}
              className="w-full p-4 pl-12 bg-gray-50 dark:bg-gray-700 rounded-xl border border-gray-200 dark:border-gray-600 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 font-bold text-gray-800 dark:text-white appearance-none cursor-pointer disabled:opacity-50"
            >
              <option value="" disabled>{loadingVehicles ? 'Cargando flota...' : 'Elegir Placa...'}</option>
              {vehiculosDisponibles.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
            <span className="absolute left-4 top-1/2 transform -translate-y-1/2 text-xl">🚛</span>
            <div className="absolute inset-y-0 right-0 flex items-center px-4 pointer-events-none text-gray-500">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
            </div>
          </div>

          <button
            onClick={() => onLogin({ ...tempUser, vehiculo })}
            disabled={!vehiculo}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 dark:disabled:bg-gray-700 disabled:text-gray-500 text-white font-bold py-4 rounded-xl shadow-lg mt-2 active:scale-95 transition-all text-lg"
          >
            Comenzar Turno
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 p-4 font-sans select-none relative">
      <div className={`w-full max-w-sm bg-white dark:bg-gray-800 rounded-3xl shadow-2xl p-8 flex flex-col items-center border border-gray-100 dark:border-gray-700 transition-transform ${error ? 'animate-shake' : ''}`}>

        {/* Header */}
        <div className="mb-8 text-center">
          <div className="w-16 h-16 bg-blue-600 text-white rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-500/30">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-800 dark:text-white">Flota PWA</h2>
          <p className="text-gray-500 dark:text-gray-400 mt-1 text-sm">Ingrese su PIN de acceso</p>
        </div>

        {/* PIN Indicators */}
        <div className="flex space-x-4 mb-8 h-8 items-center">
          {loading ? (
            <div className="animate-pulse text-blue-600 dark:text-blue-400 font-bold tracking-widest text-lg">Verificando...</div>
          ) : (
            dots
          )}
        </div>

        {/* Error Message */}
        <div className="h-6 mb-4">
          {error && <p className="text-red-500 font-medium text-sm animate-fade-in">PIN incorrecto, intente nuevamente</p>}
        </div>

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-4 w-full">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              onClick={() => handleKeyPress(num.toString())}
              disabled={loading}
              className="h-16 rounded-2xl bg-gray-50 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-800 dark:text-white text-2xl font-semibold shadow-sm active:scale-95 transition-all disabled:opacity-50 focus:outline-none"
            >
              {num}
            </button>
          ))}
          <div className="col-start-2">
            <button
              onClick={() => handleKeyPress('0')}
              disabled={loading}
              className="w-full h-16 rounded-2xl bg-gray-50 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-800 dark:text-white text-2xl font-semibold shadow-sm active:scale-95 transition-all disabled:opacity-50 focus:outline-none"
            >
              0
            </button>
          </div>
          <div className="col-start-3">
            <button
              onClick={handleDelete}
              disabled={loading || pin.length === 0}
              className="w-full h-16 rounded-2xl bg-gray-100 dark:bg-gray-700/50 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300 flex items-center justify-center active:scale-95 transition-all disabled:opacity-30 focus:outline-none"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M3 12l6.414 6.414a2 2 0 001.414.586H19a2 2 0 002-2V7a2 2 0 00-2-2h-8.172a2 2 0 00-1.414.586L3 12z" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Eliminado: Indicador de modo prueba */}
    </div>
  );
}
