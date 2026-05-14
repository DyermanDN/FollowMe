import React, { useState, useRef } from 'react';

export default function EvidenceCapture({ userId, gasUrl }) {
  const [imagePreview, setImagePreview] = useState(null);
  const [base64Data, setBase64Data] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState(null);

  const fileInputRef = useRef(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleCapture = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setToast(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        // Compresión en Canvas
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        let scale = MAX_WIDTH / img.width;
        if (scale > 1) scale = 1; // No agrandar si la imagen original es más pequeña

        canvas.width = img.width * scale;
        canvas.height = img.height * scale;

        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // JPEG al 60% calidad para optimizar el envío
        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        setImagePreview(dataUrl);
        setBase64Data(dataUrl.split(',')[1]); // Separar la metadata para GAS
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);

    // Limpiar input para permitir capturar la misma foto si se cancela y se vuelve a intentar (en mocks)
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleUpload = async () => {
    if (!base64Data) return;
    setUploading(true);

    const isMock = !gasUrl || gasUrl === 'https://script.google.com/macros/s/AKfycbxXxqR-nDRA9RYtNVX42sCD3kmL2qthgYKynPvaxc88aExacngcG6Y4qdmIvCfJYQBS8g/exec';

    if (isMock) {
      setTimeout(() => {
        setUploading(false);
        setImagePreview(null);
        setBase64Data(null);
        showToast('Evidencia subida correctamente (Modo Prueba)');
      }, 1500);
      return;
    }

    try {
      const response = await fetch(gasUrl, {
        method: 'POST',
        body: JSON.stringify({
          action: 'uploadImage',
          userId,
          image: base64Data,
          timestamp: new Date().toISOString()
        })
      });

      const data = await response.json();
      setUploading(false);

      if (data.success) {
        setImagePreview(null);
        setBase64Data(null);
        showToast('Foto subida al servidor exitosamente');
      } else {
        showToast('Error del servidor al subir la imagen', 'error');
      }
    } catch (err) {
      console.error(err);
      setUploading(false);
      showToast('Error de red al intentar subir la foto', 'error');
    }
  };

  const handleRetake = () => {
    setImagePreview(null);
    setBase64Data(null);
  };

  return (
    <div className="relative w-full">
      {/* Sistema de Notificaciones Flotantes (Toast) */}
      {toast && (
        <div className="fixed bottom-4 left-0 right-0 z-[1000] flex justify-center animate-fade-in pointer-events-none px-4">
          <div className={`px-5 py-3 rounded-2xl shadow-2xl text-sm font-bold text-white flex items-center space-x-3 w-full max-w-sm ${toast.type === 'error' ? 'bg-red-600' : 'bg-emerald-600'}`}>
            {toast.type === 'success' ? (
              <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
            ) : (
              <svg className="w-6 h-6 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
            )}
            <span className="leading-tight">{toast.message}</span>
          </div>
        </div>
      )}

      {/* Flujo de Captura */}
      {!imagePreview ? (
        <label className="flex items-center justify-center w-full bg-indigo-600 hover:bg-indigo-700 text-white p-5 rounded-2xl shadow-lg cursor-pointer transition-transform active:scale-95 border-2 border-transparent focus-within:border-indigo-300 group">
          <svg className="w-8 h-8 mr-3 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"></path>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"></path>
          </svg>
          <span className="text-xl font-bold tracking-wide">Capturar Evidencia</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleCapture}
            ref={fileInputRef}
          />
        </label>
      ) : (
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700 animate-fade-in">
          <div className="relative rounded-xl overflow-hidden mb-4 bg-gray-100 dark:bg-gray-900 flex justify-center h-48 border border-gray-200 dark:border-gray-600">
            <img src={imagePreview} alt="Vista Previa" className="object-contain h-full w-full" />
            {uploading && (
              <div className="absolute inset-0 bg-gray-900/70 flex flex-col items-center justify-center text-white backdrop-blur-sm">
                <svg className="w-12 h-12 animate-spin mb-3 text-indigo-400" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span className="font-bold text-sm tracking-widest">SUBIENDO...</span>
              </div>
            )}
          </div>

          <div className="flex space-x-3">
            <button
              onClick={handleRetake}
              disabled={uploading}
              className="flex-1 py-3 rounded-xl font-bold bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 active:scale-95 transition-all disabled:opacity-50 border border-gray-200 dark:border-gray-600 shadow-sm"
            >
              Descartar
            </button>
            <button
              onClick={handleUpload}
              disabled={uploading}
              className="flex-1 py-3 rounded-xl font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-500/30 active:scale-95 transition-all disabled:opacity-50"
            >
              Enviar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
