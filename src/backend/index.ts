import { firebaseConfigured } from '../lib/firebaseConfig';
import { crearBackendDiferido } from './diferido';
import { crearLocalBackend } from './localBackend';
import type { Backend } from './types';

/**
 * Selección automática del backend:
 *  - con las claves de Firebase en .env → Firebase (Auth + Firestore), cargado bajo demanda para que su SDK
 *    no engorde el paquete inicial
 *  - sin claves → base de datos local persistente (IndexedDB)
 */
export const backend: Backend = firebaseConfigured
  ? crearBackendDiferido(() => import('./firebaseBackend').then((m) => m.firebaseBackend), { mode: 'firebase', supportsGoogle: true })
  : crearLocalBackend();

export const modoLocal = backend.mode === 'local';
