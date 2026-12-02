import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import HomeRoute from './pages/HomeRoute';

// Estas dos pantallas se descargan al visitarlas (y se precargan cuando el navegador está libre)
const CalendarView = lazy(() => import('./pages/CalendarView'));
const HabitPageView = lazy(() => import('./pages/HabitPageView'));

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/registro" element={<Register />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/calendario" element={<CalendarView />} />
          <Route path="/p/:pageId" element={<HabitPageView />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
