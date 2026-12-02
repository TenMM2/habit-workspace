// Configuración de Firebase leída del .env. Está en un módulo aparte, SIN importar el SDK, para poder saber si
// Firebase está configurado sin cargar sus ~500 kB: en modo local (lo normal) el SDK ni siquiera se descarga.
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

/** true si el archivo .env está rellenado; la app lo usa para avisar en vez de fallar en blanco. */
export const firebaseConfigured = Object.values(firebaseConfig).every((v) => typeof v === 'string' && v.length > 0);
