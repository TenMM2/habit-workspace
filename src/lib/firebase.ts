import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { firebaseConfig, firebaseConfigured } from './firebaseConfig';

export { firebaseConfigured };


// Con la configuración vacía se usan valores de relleno para que la interfaz arranque
// y muestre el aviso de configuración en lugar de lanzar una excepción al importar.
const app = initializeApp(
  firebaseConfigured
    ? firebaseConfig
    : { apiKey: 'sin-configurar', authDomain: 'localhost', projectId: 'sin-configurar', appId: 'sin-configurar' }
);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
