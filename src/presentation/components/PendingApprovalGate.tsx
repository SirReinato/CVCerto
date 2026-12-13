import React, { useState } from "react";
import styled from "styled-components";
import { Clock, LogOut, RefreshCw, ShieldAlert } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const GateContainerStl = styled.div`
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${(props) => props.theme.gradients.surface};
  padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
`;

const GateCardStl = styled.div`
  width: 100%;
  max-width: 480px;
  background: ${(props) => props.theme.colors.surface};
  border: 1px solid ${(props) => props.theme.colors.border};
  border-radius: 16px;
  padding: 32px;
  text-align: center;
  box-shadow: 0 12px 32px rgba(78, 34, 15, 0.08);

  h1 {
    margin: 14px 0 8px;
    font-size: 1.35rem;
    color: ${(props) => props.theme.colors.textPrimary};
  }

  p {
    margin: 0 0 16px;
    font-size: 0.92rem;
    color: ${(props) => props.theme.colors.textSecondary};
    line-height: 1.55;
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) { padding: 18px; }
`;

const NoticeBoxStl = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  text-align: left;
  background: ${(props) => props.theme.colors.creme};
  border: 1px solid ${(props) => props.theme.colors.border};
  border-radius: 10px;
  padding: 12px 14px;
  margin-bottom: 22px;
  font-size: 0.82rem;
  color: ${(props) => props.theme.colors.textPrimary};
  line-height: 1.45;
`;

const ActionsRowStl = styled.div`
  display: flex;
  gap: 10px;
  justify-content: center;
  flex-wrap: wrap;
`;

const PrimaryButtonStl = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border: none;
  border-radius: 8px;
  background: ${(props) => props.theme.buttons.primary.background};
  color: ${(props) => props.theme.buttons.primary.color};
  font-weight: 600;
  font-size: 0.9rem;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: ${(props) => props.theme.buttons.primary.hoverBackground};
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const OutlineButtonStl = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border: ${(props) => props.theme.buttons.outline.border};
  border-radius: 8px;
  background: transparent;
  color: ${(props) => props.theme.buttons.outline.color};
  font-weight: 600;
  font-size: 0.9rem;
  cursor: pointer;

  &:hover {
    background: ${(props) => props.theme.buttons.outline.hoverBackground};
  }
`;

export const PendingApprovalGate: React.FC = () => {
  const { user, refreshAccessProfile, signOut } = useAuth();
  const [checking, setChecking] = useState(false);

  const handleRefresh = async () => {
    setChecking(true);
    try {
      await refreshAccessProfile();
    } finally {
      setChecking(false);
    }
  };

  return (
    <GateContainerStl>
      <GateCardStl>
        <Clock size={40} color="#9D6638" />
        <h1>Aguardando Validação do Supervisor</h1>
        <p>
          Sua conta{user?.email ? ` (${user.email})` : ""} foi registrada e está pendente de
          aprovação pelo administrador da plataforma antes de liberar o acesso.
        </p>

        <NoticeBoxStl>
          <ShieldAlert size={18} color="#9D6638" style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            O acesso ao CVCerto é gerenciado pelo supervisor, que administra a liberação de
            contas e cotas diárias de IA. Seus dados e currículo permanecem armazenados com
            segurança.
          </span>
        </NoticeBoxStl>

        <ActionsRowStl>
          <PrimaryButtonStl type="button" onClick={handleRefresh} disabled={checking}>
            <RefreshCw size={16} />
            {checking ? "Verificando..." : "Verificar novamente"}
          </PrimaryButtonStl>
          <OutlineButtonStl type="button" onClick={() => signOut()}>
            <LogOut size={16} />
            Sair
          </OutlineButtonStl>
        </ActionsRowStl>
      </GateCardStl>
    </GateContainerStl>
  );
};
