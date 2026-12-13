import React, { useState } from "react";
import styled from "styled-components";
import { KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { supabase } from "../../infrastructure/supabase/client";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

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
  max-width: 440px;
  background: ${(props) => props.theme.colors.surface};
  border: 1px solid ${(props) => props.theme.colors.border};
  border-radius: 16px;
  padding: 32px;
  box-shadow: 0 12px 32px rgba(78, 34, 15, 0.08);

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) { padding: 18px; }
`;

const GateHeaderStl = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  margin-bottom: 24px;

  h1 {
    margin: 0;
    font-size: 1.35rem;
    color: ${(props) => props.theme.colors.textPrimary};
  }

  p {
    margin: 0;
    font-size: 0.9rem;
    color: ${(props) => props.theme.colors.textSecondary};
    line-height: 1.5;
  }
`;

const FormStl = styled.form`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

const FieldGroupStl = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;

  label {
    font-size: 0.85rem;
    font-weight: 600;
    color: ${(props) => props.theme.colors.textPrimary};
  }

  input {
    padding: 10px 12px;
    border: 1px solid ${(props) => props.theme.colors.border};
    border-radius: 8px;
    font-size: 0.95rem;
    outline: none;

    &:focus {
      border-color: ${(props) => props.theme.colors.primary};
    }
  }
`;

const ErrorBoxStl = styled.div`
  background: #fef2f2;
  color: ${(props) => props.theme.colors.danger};
  border: 1px solid #fecaca;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 0.85rem;
`;

const PrimaryButtonStl = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 11px 16px;
  border: none;
  border-radius: 8px;
  background: ${(props) => props.theme.buttons.primary.background};
  color: ${(props) => props.theme.buttons.primary.color};
  font-weight: 600;
  font-size: 0.95rem;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: ${(props) => props.theme.buttons.primary.hoverBackground};
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const SecondaryButtonStl = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 16px;
  border: ${(props) => props.theme.buttons.outline.border};
  border-radius: 8px;
  background: transparent;
  color: ${(props) => props.theme.buttons.outline.color};
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;

  &:hover {
    background: ${(props) => props.theme.buttons.outline.hoverBackground};
  }
`;

export const ForcePasswordChangeGate: React.FC = () => {
  const { user, refreshAccessProfile, signOut } = useAuth();
  const { showSuccess, showError } = useToast();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (newPassword.length < 6) {
      setErrorMsg("A nova senha deve ter no mínimo 6 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg("As senhas informadas não coincidem.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: authError } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (authError) throw authError;

      const { error: rpcError } = await supabase.rpc("clear_must_change_password");
      if (rpcError) throw rpcError;

      showSuccess("Senha atualizada com sucesso! Liberando seu workspace...", "Primeiro Acesso");
      await refreshAccessProfile(true);
    } catch (err) {
      const msg = (err as Error).message || "Não foi possível atualizar sua senha.";
      setErrorMsg(msg);
      showError(msg, "Erro ao Alterar Senha");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GateContainerStl>
      <GateCardStl>
        <GateHeaderStl>
          <KeyRound size={36} color="#9D6638" />
          <h1>Defina sua Nova Senha</h1>
          <p>
            Olá{user?.email ? `, ${user.email}` : ""}! Por segurança, altere a senha temporária
            antes de acessar o CVCerto.
          </p>
        </GateHeaderStl>

        <FormStl onSubmit={handleSubmit}>
          <FieldGroupStl>
            <label htmlFor="new-password">Nova senha</label>
            <input
              id="new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              required
            />
          </FieldGroupStl>

          <FieldGroupStl>
            <label htmlFor="confirm-password">Confirmar nova senha</label>
            <input
              id="confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repita a nova senha"
              required
            />
          </FieldGroupStl>

          {errorMsg && <ErrorBoxStl>{errorMsg}</ErrorBoxStl>}

          <PrimaryButtonStl type="submit" disabled={submitting}>
            <ShieldCheck size={18} />
            {submitting ? "Salvando nova senha..." : "Confirmar e Acessar"}
          </PrimaryButtonStl>

          <SecondaryButtonStl type="button" onClick={() => signOut()}>
            <LogOut size={16} />
            Sair da conta
          </SecondaryButtonStl>
        </FormStl>
      </GateCardStl>
    </GateContainerStl>
  );
};
