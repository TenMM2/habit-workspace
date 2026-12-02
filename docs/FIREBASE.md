# Conectar Habit Workspace a Firebase

Sin claves de Firebase la aplicación funciona en **modo local** (IndexedDB). Con ellas pasa a **Firebase**: cuentas reales, Google y datos en Firestore. Son 10 minutos y se hacen una sola vez con **tu** cuenta de Google.

## 1. Crear el proyecto y la app web

```bash
npm i -g firebase-tools          # o usa `npx firebase-tools …` delante de cada comando
firebase login                   # abre el navegador: entra con TU cuenta de Google
firebase projects:create habit-workspace-tuapodo --display-name "Habit Workspace"
firebase apps:create web "Habit Workspace" --project habit-workspace-tuapodo
firebase apps:sdkconfig web <APP_ID> --project habit-workspace-tuapodo > config.txt
```

(`<APP_ID>` aparece al crear la app. También puedes copiar el bloque `firebaseConfig` desde la consola: *Configuración del proyecto → Tus apps → App web*.)

## 2. Escribir el `.env`

```bash
npm run firebase:env -- config.txt
```

Rellena las seis variables `VITE_FIREBASE_*` en `.env`, que **está en `.gitignore` y nunca se sube**. Si ya hay un `.env` configurado no lo pisa (usa `--force`). Al final imprime las mismas variables en el formato `NOMBRE=valor` para pegarlas en Vercel o Cloudflare Pages (*Settings → Environment Variables*). Borra `config.txt` después.

> La `apiKey` de Firebase para web **no es un secreto** (identifica el proyecto; la seguridad la dan las reglas de Firestore y los dominios autorizados), pero el `.env` se mantiene fuera de Git igualmente.

## 3. Activar el acceso (Authentication)

En la [consola de Firebase](https://console.firebase.google.com) → *Authentication → Método de acceso*:

1. **Correo electrónico/contraseña** → Habilitar.
2. **Google** → Habilitar (elige un correo de asistencia del proyecto).
3. *Configuración → Dominios autorizados*: `localhost` ya viene incluido. Añade aquí el dominio de producción (p. ej. `tu-app.vercel.app`) o el inicio de sesión con Google fallará con `auth/unauthorized-domain`.

## 4. Crear Firestore y publicar las reglas

```bash
firebase firestore:databases:create "(default)" --location=eur3 --project habit-workspace-tuapodo
firebase deploy --only firestore:rules --project habit-workspace-tuapodo
```

(o crea la base de datos desde la consola en modo producción y ejecuta solo el segundo comando). Las reglas de `firestore.rules` hacen que cada usuario solo lea y escriba lo suyo.

La aplicación **no usa Firebase Storage** (las imágenes se guardan comprimidas en Firestore), así que no hace falta activarlo ni desplegar `storage.rules`.

## 5. Probarlo

```bash
npm run dev
```

La pantalla de acceso ya no mostrará el aviso de «disponible al conectar Firebase»: «Continuar con Google» abre la ventana de Google y el registro con correo crea la cuenta en Firebase. Comprueba también que, con dos cuentas distintas, ninguna ve las páginas de la otra.

## Qué NO está verificado todavía

Las pruebas automáticas validan el modo local. El adaptador de Firebase y las reglas de Firestore están escritos, pero **no se han ejecutado contra un proyecto real ni contra el emulador** en esta entrega; el primer arranque con claves reales es la prueba definitiva. Si algo falla, abre la consola del navegador: los errores de Firebase llevan un código (`auth/…`, `permission-denied`) que la aplicación traduce a mensajes en español.
