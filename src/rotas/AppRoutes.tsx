import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Login from "../screens/Login";
import ProtectedRoute from "./ProtectedRoute";

const Home = lazy(() => import("../screens/Home"));

const AppRoutes = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        
        {/* Rotas Privadas (Protegidas pelo Supabase Auth) */}
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<Suspense fallback={<p role="status">Carregando área de trabalho…</p>}><Home /></Suspense>} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default AppRoutes;
