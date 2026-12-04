import React from "react";
import { Navigate, Outlet } from "react-router-dom";
import styled from "styled-components";
import { useAuth } from "../context/AuthContext";
import { PendingApprovalGate } from "../presentation/components/PendingApprovalGate";
import { ForcePasswordChangeGate } from "../presentation/components/ForcePasswordChangeGate";

const LoadingWrapperStl = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background-color: ${(props) => props.theme.colors.creme};
  color: ${(props) => props.theme.colors.textos.escuro};
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;

  .spinner {
    width: 40px;
    height: 40px;
    border: 3.5px solid #d0d0d0;
    border-top-color: ${(props) => props.theme.colors.marromEscuro};
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
    margin-bottom: 16px;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
`;

export const ProtectedRoute: React.FC = () => {
  const { user, loading, accessLoading, isActive, mustChangePassword } = useAuth();

  if (loading || (Boolean(user) && accessLoading)) {
    return (
      <LoadingWrapperStl>
        <div className="spinner" />
        <p style={{ fontWeight: 500, fontSize: "0.9rem" }}>Carregando sessão...</p>
      </LoadingWrapperStl>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!isActive) {
    return <PendingApprovalGate />;
  }

  if (mustChangePassword) {
    return <ForcePasswordChangeGate />;
  }

  return <Outlet key={user.id} />;
};

export default ProtectedRoute;
