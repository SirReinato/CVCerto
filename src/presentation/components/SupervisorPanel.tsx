import React, { useCallback, useEffect, useState } from "react";
import styled from "styled-components";
import {
  CheckCircle2,
  KeyRound,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { SupervisorRepository } from "../../infrastructure/supabase/SupervisorRepository";
import type { SupervisorUserItem } from "../../domain/entities/UserAccess";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

const PanelContainerStl = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 24px;
  background: ${(props) => props.theme.colors.surface};
  border-radius: 14px;
  border: 1px solid ${(props) => props.theme.colors.border};

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    margin: var(--mobile-gutter);
    padding: 14px;
    min-width: 0;
  }
`;

const PanelHeaderStl = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;

  h2 {
    margin: 0;
    font-size: 1.25rem;
    color: ${(props) => props.theme.colors.textPrimary};
    display: flex;
    align-items: center;
    gap: 8px;
  }

  p {
    margin: 4px 0 0;
    font-size: 0.85rem;
    color: ${(props) => props.theme.colors.textSecondary};
  }
`;

const HeaderActionsStl = styled.div`
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
`;

const PrimaryButtonStl = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 14px;
  border: none;
  border-radius: 8px;
  background: ${(props) => props.theme.buttons.primary.background};
  color: ${(props) => props.theme.buttons.primary.color};
  font-weight: 600;
  font-size: 0.85rem;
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
  gap: 6px;
  padding: 8px 12px;
  border: ${(props) => props.theme.buttons.outline.border};
  border-radius: 8px;
  background: transparent;
  color: ${(props) => props.theme.buttons.outline.color};
  font-weight: 600;
  font-size: 0.82rem;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: ${(props) => props.theme.buttons.outline.hoverBackground};
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const CreateFormCardStl = styled.form`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
  gap: 12px;
  padding: 16px;
  background: ${(props) => props.theme.colors.creme};
  border: 1px solid ${(props) => props.theme.colors.border};
  border-radius: 10px;
  align-items: end;
`;

const FieldStl = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;

  label {
    font-size: 0.78rem;
    font-weight: 600;
    color: ${(props) => props.theme.colors.textPrimary};
  }

  input {
    padding: 8px 10px;
    border-radius: 6px;
    border: 1px solid ${(props) => props.theme.colors.border};
    font-size: 0.88rem;
  }
`;

const TableWrapperStl = styled.div`
  overflow-x: auto;
`;

const UsersTableStl = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 0.86rem;

  th {
    text-align: left;
    padding: 10px 12px;
    border-bottom: 2px solid ${(props) => props.theme.colors.border};
    color: ${(props) => props.theme.colors.textSecondary};
    font-weight: 600;
    white-space: nowrap;
  }

  td {
    padding: 12px;
    border-bottom: 1px solid ${(props) => props.theme.colors.border};
    color: ${(props) => props.theme.colors.textPrimary};
    vertical-align: middle;
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    display: block;
    thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    tbody { display: grid; gap: 10px; }
    tr {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      padding: 8px;
      border: 1px solid ${({ theme }) => theme.colors.border};
      border-radius: 10px;
    }
    td {
      display: block;
      min-width: 0;
      padding: 6px;
      border: none;
    }
    td:first-child, td:nth-child(6), td:last-child { grid-column: 1 / -1; }
    td[data-label]:not(:first-child)::before {
      content: attr(data-label);
      display: block;
      color: ${({ theme }) => theme.colors.textSecondary};
      font-size: 0.76rem;
      font-weight: 600;
      margin-bottom: 4px;
    }
  }
`;

const BadgeStl = styled.span<{ $variant: "active" | "pending" | "admin" }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background: ${(props) =>
    props.$variant === "admin"
      ? "#EDE9FE"
      : props.$variant === "active"
      ? "#DCFCE7"
      : "#FEF3C7"};
  color: ${(props) =>
    props.$variant === "admin"
      ? "#5B21B6"
      : props.$variant === "active"
      ? "#166534"
      : "#92400E"};
`;

const InlineActionsStl = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
`;

const SmallInputStl = styled.input`
  width: 64px;
  padding: 4px 6px;
  border-radius: 6px;
  border: 1px solid ${(props) => props.theme.colors.border};
  font-size: 0.82rem;
`;

const DangerButtonStl = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border: 1px solid #fecaca;
  border-radius: 6px;
  background: #fef2f2;
  color: ${(props) => props.theme.colors.danger};
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: #fee2e2;
  }
`;

export const SupervisorPanel: React.FC = () => {
  const { user: currentUser } = useAuth();
  const { showSuccess, showError } = useToast();
  const [users, setUsers] = useState<SupervisorUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newQuota, setNewQuota] = useState(10);
  const [submitting, setSubmitting] = useState(false);

  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, number>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await SupervisorRepository.listUsers();
      setUsers(list);
      const drafts: Record<string, number> = {};
      list.forEach((u) => {
        drafts[u.id] = u.dailyAiQuota;
      });
      setQuotaDrafts(drafts);
    } catch (err) {
      showError((err as Error).message, "Erro no Painel do Supervisor");
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    let mounted = true;
    SupervisorRepository.listUsers()
      .then((list) => {
        if (!mounted) return;
        setUsers(list);
        const drafts: Record<string, number> = {};
        list.forEach((u) => {
          drafts[u.id] = u.dailyAiQuota;
        });
        setQuotaDrafts(drafts);
      })
      .catch((err) => {
        if (mounted) showError((err as Error).message, "Erro no Painel do Supervisor");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [showError]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await SupervisorRepository.createUser({
        email: newEmail.trim(),
        password: newPassword,
        fullName: newFullName.trim(),
        dailyAiQuota: newQuota,
      });
      showSuccess(
        `Usuário ${newEmail.trim()} criado. No primeiro acesso ele será solicitado a trocar a senha.`,
        "Usuário Criado"
      );
      setNewFullName("");
      setNewEmail("");
      setNewPassword("");
      setNewQuota(10);
      setShowCreateForm(false);
      await fetchUsers();
    } catch (err) {
      showError((err as Error).message, "Erro ao Criar Usuário");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (item: SupervisorUserItem) => {
    try {
      await SupervisorRepository.toggleUserActive(item.id, !item.isActive);
      showSuccess(
        !item.isActive ? "Conta aprovada/ativada." : "Conta desativada e sessões encerradas.",
        "Status Atualizado"
      );
      await fetchUsers();
    } catch (err) {
      showError((err as Error).message, "Erro ao Atualizar Status");
    }
  };

  const handleSaveQuota = async (userId: string) => {
    const quota = quotaDrafts[userId] ?? 10;
    try {
      await SupervisorRepository.updateUserQuota(userId, quota);
      showSuccess(`Cota diária atualizada para ${quota} req/dia.`, "Cota Atualizada");
      await fetchUsers();
    } catch (err) {
      showError((err as Error).message, "Erro ao Atualizar Cota");
    }
  };

  const handleResetPassword = async (userId: string) => {
    if (resetPasswordValue.length < 6) {
      showError("A senha temporária deve ter no mínimo 6 caracteres.", "Senha Inválida");
      return;
    }
    try {
      await SupervisorRepository.resetUserPassword(userId, resetPasswordValue);
      showSuccess(
        "Senha temporária redefinida. Troca obrigatória ativada para o próximo login.",
        "Senha Redefinida"
      );
      setResetTargetId(null);
      setResetPasswordValue("");
      await fetchUsers();
    } catch (err) {
      showError((err as Error).message, "Erro ao Redefinir Senha");
    }
  };

  const handleDeleteUser = async (userId: string) => {
    try {
      await SupervisorRepository.deleteUser(userId);
      showSuccess("Usuário excluído permanentemente.", "Usuário Excluído");
      setConfirmDeleteId(null);
      await fetchUsers();
    } catch (err) {
      showError((err as Error).message, "Erro ao Excluir Usuário");
    }
  };

  return (
    <PanelContainerStl>
      <PanelHeaderStl>
        <div>
          <h2>
            <Shield size={20} color="#9D6638" />
            Painel do Supervisor
          </h2>
          <p>
            Gerencie usuários, aprove cadastros pendentes, ajuste cotas diárias de IA e acompanhe
            vagas enviadas.
          </p>
        </div>

        <HeaderActionsStl>
          <OutlineButtonStl type="button" onClick={fetchUsers} disabled={loading}>
            <RefreshCw size={15} />
            Atualizar
          </OutlineButtonStl>
          <PrimaryButtonStl
            type="button"
            onClick={() => setShowCreateForm((prev) => !prev)}
          >
            <Plus size={16} />
            {showCreateForm ? "Fechar Formulário" : "Novo Usuário"}
          </PrimaryButtonStl>
        </HeaderActionsStl>
      </PanelHeaderStl>

      {showCreateForm && (
        <CreateFormCardStl onSubmit={handleCreateUser}>
          <FieldStl>
            <label htmlFor="sup-name">Nome completo</label>
            <input
              id="sup-name"
              type="text"
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              placeholder="Nome do usuário"
              required
            />
          </FieldStl>
          <FieldStl>
            <label htmlFor="sup-email">E-mail</label>
            <input
              id="sup-email"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="email@exemplo.com"
              required
            />
          </FieldStl>
          <FieldStl>
            <label htmlFor="sup-pass">Senha temporária</label>
            <input
              id="sup-pass"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              minLength={6}
              required
            />
          </FieldStl>
          <FieldStl>
            <label htmlFor="sup-quota">Cota IA / dia</label>
            <input
              id="sup-quota"
              type="number"
              min={0}
              max={1000}
              value={newQuota}
              onChange={(e) => setNewQuota(Number(e.target.value))}
              required
            />
          </FieldStl>
          <PrimaryButtonStl type="submit" disabled={submitting}>
            {submitting ? "Criando..." : "Criar Conta"}
          </PrimaryButtonStl>
        </CreateFormCardStl>
      )}

      <TableWrapperStl>
        <UsersTableStl aria-label="Usuários do painel supervisor">
          <thead>
            <tr>
              <th>Usuário</th>
              <th>Papel</th>
              <th>Status</th>
              <th>IA Hoje</th>
              <th>Vagas Enviadas</th>
              <th>Cota Diária</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading && users.length === 0 ? (
              <tr>
                <td colSpan={7}>Carregando usuários...</td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={7}>Nenhum usuário encontrado.</td>
              </tr>
            ) : (
              users.map((item) => {
                const isSelf = item.id === currentUser?.id;
                return (
                  <tr key={item.id}>
                    <td data-label="Usuário">
                      <strong>{item.fullName || "Perfil não preenchido"}</strong>
                      <div style={{ fontSize: "0.78rem", color: "#64748B" }}>{item.email}</div>
                    </td>
                    <td data-label="Perfil">
                      <BadgeStl $variant={item.role === "admin" ? "admin" : "active"}>
                        {item.role === "admin" ? "Supervisor" : "Usuário"}
                      </BadgeStl>
                    </td>
                    <td data-label="Situação">
                      <BadgeStl $variant={item.isActive ? "active" : "pending"}>
                        {item.isActive ? "Ativo" : "Pendente / Inativo"}
                      </BadgeStl>
                      {item.mustChangePassword && (
                        <div style={{ fontSize: "0.72rem", color: "#9D6638", marginTop: 2 }}>
                          Troca de senha pendente
                        </div>
                      )}
                    </td>
                    <td data-label="IA hoje">
                      {item.role === "admin"
                        ? `${item.usedToday} (Ilimitado)`
                        : `${item.usedToday} / ${item.dailyAiQuota}`}
                    </td>
                    <td data-label="Vagas enviadas">{item.sentApplicationsCount}</td>
                    <td data-label="Cota diária">
                      {item.role === "admin" ? (
                        "—"
                      ) : (
                        <InlineActionsStl>
                          <SmallInputStl
                            type="number"
                            min={0}
                            max={1000}
                            value={quotaDrafts[item.id] ?? item.dailyAiQuota}
                            onChange={(e) =>
                              setQuotaDrafts((prev) => ({
                                ...prev,
                                [item.id]: Number(e.target.value),
                              }))
                            }
                          />
                          <OutlineButtonStl
                            type="button"
                            onClick={() => handleSaveQuota(item.id)}
                          >
                            <CheckCircle2 size={14} />
                            Salvar
                          </OutlineButtonStl>
                        </InlineActionsStl>
                      )}
                    </td>
                    <td data-label="Ações">
                      {isSelf ? (
                        <span style={{ fontSize: "0.78rem", color: "#64748B" }}>Conta atual</span>
                      ) : (
                        <InlineActionsStl>
                          <OutlineButtonStl
                            type="button"
                            onClick={() => handleToggleActive(item)}
                          >
                            {item.isActive ? <UserX size={14} /> : <UserCheck size={14} />}
                            {item.isActive ? "Desativar" : "Aprovar/Ativar"}
                          </OutlineButtonStl>

                          {resetTargetId === item.id ? (
                            <>
                              <SmallInputStl
                                style={{ width: 110 }}
                                type="password"
                                placeholder="Nova senha"
                                value={resetPasswordValue}
                                onChange={(e) => setResetPasswordValue(e.target.value)}
                              />
                              <OutlineButtonStl
                                type="button"
                                onClick={() => handleResetPassword(item.id)}
                              >
                                Aplicar
                              </OutlineButtonStl>
                              <OutlineButtonStl
                                type="button"
                                onClick={() => {
                                  setResetTargetId(null);
                                  setResetPasswordValue("");
                                }}
                              >
                                Cancelar
                              </OutlineButtonStl>
                            </>
                          ) : (
                            <OutlineButtonStl
                              type="button"
                              onClick={() => {
                                setResetTargetId(item.id);
                                setResetPasswordValue("");
                              }}
                            >
                              <KeyRound size={14} />
                              Resetar Senha
                            </OutlineButtonStl>
                          )}

                          {confirmDeleteId === item.id ? (
                            <>
                              <DangerButtonStl
                                type="button"
                                onClick={() => handleDeleteUser(item.id)}
                              >
                                Confirmar Exclusão
                              </DangerButtonStl>
                              <OutlineButtonStl
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancelar
                              </OutlineButtonStl>
                            </>
                          ) : (
                            <DangerButtonStl
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                            >
                              <Trash2 size={14} />
                              Excluir
                            </DangerButtonStl>
                          )}
                        </InlineActionsStl>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </UsersTableStl>
      </TableWrapperStl>
    </PanelContainerStl>
  );
};
