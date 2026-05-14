import React, { useState } from 'react';

export const ESTADOS_TURNO = [
  { id: 'Inactivo', name: "Inactivo", icon: "⏸️" },
  { id: 'Inicio de turno', name: "Inicio de turno", icon: "🏁", requiresKilometraje: true },
  { id: 'Carguío', name: "Carguío", icon: "📦" },
  { id: 'Saliendo a destino', name: "Saliendo a destino", icon: "🚚", requiresDestination: true },
  { id: 'Llegada', name: "Llegada", icon: "📍" },
  { id: 'Inicio entrega', name: "Inicio entrega", icon: "🤝" },
  { id: 'Fin entrega', name: "Fin entrega", icon: "✅" },
  { id: 'Refrigerio', name: "Refrigerio", icon: "🍔" },
  { id: 'Fin refrigerio', name: "Fin refrigerio", icon: "🥤" },
  { id: 'Fin de turno', name: "Fin de turno", icon: "🏠", requiresKilometraje: true },
  { id: 'Carga Combustible', name: "Carga Combustible", icon: "⛽", requiresFuel: true }
];

const DEPARTAMENTOS = [
  "Amazonas", "Áncash", "Apurímac", "Arequipa", "Ayacucho", "Cajamarca",
  "Callao", "Cusco", "Huancavelica", "Huánuco", "Ica", "Junín",
  "La Libertad", "Lambayeque", "Lima", "Lima Provincias", "Loreto",
  "Madre de Dios", "Moquegua", "Pasco", "Piura", "Puno",
  "San Martín", "Tacna", "Tumbes", "Ucayali"
];

const LIMA_DISTRITOS = [
  "Ate", "Barranco", "Breña", "Carabayllo", "Chaclacayo", "Chorrillos",
  "Cieneguilla", "Comas", "El Agustino", "Independencia", "Jesús María",
  "La Molina", "La Victoria", "Lima", "Lince", "Los Olivos", "Lurigancho",
  "Lurín", "Magdalena del Mar", "Miraflores", "Pachacámac", "Pucusana",
  "Pueblo Libre", "Puente Piedra", "Punta Hermosa", "Punta Negra", "Rímac",
  "San Bartolo", "San Borja", "San Isidro", "San Juan de Lurigancho",
  "San Juan de Miraflores", "San Luis", "San Martín de Porres", "San Miguel",
  "Santa Anita", "Santa María del Mar", "Santa Rosa", "Santiago de Surco",
  "Surquillo", "Villa El Salvador", "Villa María del Triunfo"
];

export default function StatusSelector({ currentStatus, onUpdateStatus, loading, activeDestination }) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedState, setSelectedState] = useState(null);

  const [destData, setDestData] = useState({
    cliente: activeDestination?.cliente || '',
    provincia: activeDestination?.provincia || 'Lima',
    distrito: activeDestination?.distrito || '',
    direccion: activeDestination?.direccion || ''
  });
  const [kmData, setKmData] = useState({ kilometraje: '', litros: '' });

  const currentStateObj = ESTADOS_TURNO.find(s => s.id === currentStatus) || ESTADOS_TURNO[0];

  const handleStateClick = (stateObj) => {
    if (stateObj.requiresDestination || stateObj.requiresKilometraje || stateObj.requiresFuel) {
      setSelectedState(stateObj);
    } else {
      onUpdateStatus(stateObj.id, null);
      setIsOpen(false);
    }
  };

  const handleConfirmData = (e) => {
    e.preventDefault();
    if (selectedState.requiresDestination) {
      if (!destData.cliente || !destData.provincia || !destData.distrito || !destData.direccion) return;
      onUpdateStatus(selectedState.id, { type: 'destination', ...destData });
    } else if (selectedState.requiresFuel) {
      if (!kmData.kilometraje || !kmData.litros) return;
      onUpdateStatus(selectedState.id, { type: 'fuel', ...kmData });
    } else if (selectedState.requiresKilometraje) {
      if (!kmData.kilometraje) return;
      onUpdateStatus(selectedState.id, { type: 'km', kilometraje: kmData.kilometraje });
    }

    setIsOpen(false);
    setSelectedState(null);
    setDestData({ cliente: '', provincia: 'Lima', distrito: '', direccion: '' });
    setKmData({ kilometraje: '', litros: '' });
  };

  const closeModal = () => {
    setIsOpen(false);
    setSelectedState(null);
  };

  return (
    <>
      <div className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-md p-5 rounded-3xl shadow-xl border border-white/20 dark:border-gray-700/50">
        <h2 className="text-sm uppercase tracking-widest font-bold text-gray-500 dark:text-gray-400 mb-3 ml-1">Estado de Ruta</h2>
        <button
          onClick={() => setIsOpen(true)}
          disabled={loading}
          className="w-full flex items-center justify-between bg-white dark:bg-gray-700 p-4 rounded-2xl border-2 border-transparent focus:border-blue-500 shadow-sm transition-all active:scale-95 disabled:opacity-50"
        >
          <div className="flex items-center space-x-4">
            <span className="text-3xl bg-blue-50 dark:bg-gray-800 p-2 rounded-xl shadow-inner">{currentStateObj.icon}</span>
            <span className="text-xl font-bold text-gray-800 dark:text-white">{currentStateObj.name}</span>
          </div>
          <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
        </button>
      </div>

      {/* Bottom Sheet Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-[1000] flex flex-col justify-end">
          <div className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm animate-fade-in" onClick={closeModal}></div>
          <div className="bg-white dark:bg-gray-800 w-full rounded-t-3xl shadow-2xl relative z-10 animate-slide-up flex flex-col max-h-[85vh]">
            <div className="p-4 flex justify-between items-center border-b border-gray-100 dark:border-gray-700 relative">
              <div className="w-12 h-1.5 bg-gray-300 dark:bg-gray-600 rounded-full absolute left-1/2 transform -translate-x-1/2 top-4"></div>
              <div className="w-full flex justify-end">
                <button onClick={closeModal} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto">
              {!selectedState ? (
                <>
                  <h3 className="text-2xl font-bold mb-4 text-gray-800 dark:text-white">Cambiar Estado</h3>
                  <div className="grid grid-cols-1 gap-3 pb-8">
                    {ESTADOS_TURNO.map(st => (
                      <button
                        key={st.id}
                        onClick={() => handleStateClick(st)}
                        className={`flex items-center space-x-4 p-4 rounded-2xl transition-all border-2 
                          ${currentStatus === st.id
                            ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-500 shadow-md'
                            : 'bg-gray-50 dark:bg-gray-700 border-transparent hover:border-gray-300 dark:hover:border-gray-500'}`}
                      >
                        <span className="text-2xl">{st.icon}</span>
                        <span className={`font-bold ${currentStatus === st.id ? 'text-blue-700 dark:text-blue-400' : 'text-gray-700 dark:text-gray-200'}`}>
                          {st.name}
                        </span>
                        {(st.requiresDestination || st.requiresKilometraje || st.requiresFuel) && (
                          <span className="ml-auto text-xs bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300 px-2 py-1 rounded-lg font-bold">Requiere Datos</span>
                        )}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="pb-8 animate-fade-in">
                  <div className="flex items-center space-x-3 mb-6">
                    <button onClick={() => setSelectedState(null)} className="flex items-center p-2 bg-gray-100 dark:bg-gray-700 rounded-xl hover:bg-gray-200 text-gray-600 dark:text-gray-300 transition pr-4">
                      <svg className="w-5 h-5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                      <span className="font-bold text-sm">Volver</span>
                    </button>
                  </div>

                  <div className="flex items-center p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl mb-6">
                    <span className="text-2xl mr-3">{selectedState.icon}</span>
                    <span className="font-bold text-blue-800 dark:text-blue-300">Estado: {selectedState.name}</span>
                  </div>

                  <form onSubmit={handleConfirmData} className="space-y-4">
                    {selectedState.requiresDestination && (
                      <>
                        <div>
                          <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1 ml-1">Cliente / Empresa</label>
                          <input type="text" required value={destData.cliente} onChange={e => setDestData({ ...destData, cliente: e.target.value })} className="w-full p-4 bg-gray-50 dark:bg-gray-700 rounded-xl border border-gray-200 dark:border-gray-600 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 transition dark:text-white" placeholder="Ej. Supermercados XYZ" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1 ml-1">Departamento</label>
                          <select required value={destData.provincia} onChange={e => setDestData({ ...destData, provincia: e.target.value, distrito: '' })} className="w-full p-4 bg-gray-50 dark:bg-gray-700 rounded-xl border border-gray-200 dark:border-gray-600 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 transition dark:text-white cursor-pointer font-medium">
                            <option value="" disabled>Seleccione un departamento</option>
                            {DEPARTAMENTOS.map(dep => (
                              <option key={dep} value={dep}>{dep}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1 ml-1">
                            {destData.provincia === 'Lima' ? 'Distrito' : 'Provincia / Ciudad'}
                          </label>
                          {destData.provincia === 'Lima' ? (
                            <select required value={destData.distrito} onChange={e => setDestData({ ...destData, distrito: e.target.value })} className="w-full p-4 bg-gray-50 dark:bg-gray-700 rounded-xl border border-gray-200 dark:border-gray-600 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 transition dark:text-white cursor-pointer font-medium">
                              <option value="" disabled>Seleccione un distrito</option>
                              {LIMA_DISTRITOS.map(d => (
                                <option key={d} value={d}>{d}</option>
                              ))}
                            </select>
                          ) : (
                            <input type="text" required value={destData.distrito} onChange={e => setDestData({ ...destData, distrito: e.target.value })} className="w-full p-4 bg-gray-50 dark:bg-gray-700 rounded-xl border border-gray-200 dark:border-gray-600 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 transition dark:text-white" placeholder="Ej. Huaral, Chancay, Barranca..." />
                          )}
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1 ml-1">Dirección Exacta</label>
                          <input type="text" required value={destData.direccion} onChange={e => setDestData({ ...destData, direccion: e.target.value })} className="w-full p-4 bg-gray-50 dark:bg-gray-700 rounded-xl border border-gray-200 dark:border-gray-600 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 transition dark:text-white" placeholder="Av. Principal 123" />
                        </div>
                      </>
                    )}

                    {(selectedState.requiresKilometraje || selectedState.requiresFuel) && (
                      <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1 ml-1">Kilometraje Actual</label>
                        <input type="number" required value={kmData.kilometraje} onChange={e => setKmData({ ...kmData, kilometraje: e.target.value })} className="w-full p-4 bg-gray-50 dark:bg-gray-700 rounded-xl border border-gray-200 dark:border-gray-600 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 transition dark:text-white" placeholder="Ej. 14500" />
                      </div>
                    )}

                    {selectedState.requiresFuel && (
                      <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1 ml-1">Litros Cargados</label>
                        <div className="relative">
                          <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-xl">⛽</span>
                          <input type="number" step="0.1" required value={kmData.litros} onChange={e => setKmData({ ...kmData, litros: e.target.value })} className="w-full p-4 pl-12 bg-gray-50 dark:bg-gray-700 rounded-xl border border-gray-200 dark:border-gray-600 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900 transition dark:text-white" placeholder="0.0" />
                        </div>
                      </div>
                    )}

                    <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl shadow-lg mt-6 active:scale-95 transition-transform text-lg">
                      Confirmar
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
