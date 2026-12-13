import React, { useRef, useState } from "react";
import styled from "styled-components";
import {
  FileText,
  Sparkles,
  Kanban,
  LayoutDashboard,
  Mail,
  Edit3,
  Download,
  LogOut,
  ChevronDown,
  CheckCircle2,
  Database,
  Layers,
  Eye,
  EyeOff,
  User,
  ShieldCheck,
  Printer,
  Copy,
  FileDown,
  GitCompare,
  Globe,
  GraduationCap,
  Shield,
  Menu,
} from "lucide-react";
import { useResumePdfDownload } from "./useResumePdfDownload";
import type { ResumeData } from "../../domain/entities/Resume";
import type { AiQuotaStatus } from "../../domain/entities/UserAccess";
import type { ResumeTemplateType } from "../templates/ResumePDFTemplate";
import { devColors, getVisibleDevResume } from "../templates/devResumeLayout";
import { AtsTextFormatter } from "../../domain/services/AtsTextFormatter";
import { useToast } from "../../context/ToastContext";
import { ResumeDiffModal } from "./ResumeDiffModal";

export type WorkspaceTab =
  | "preview"
  | "analyze"
  | "kanban"
  | "metrics"
  | "email"
  | "edit"
  | "portals"
  | "skill"
  | "supervisor";

export interface WorkspaceLayoutProps {
  currentTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  userEmail?: string;
  isSupervisor?: boolean;
  aiQuota?: AiQuotaStatus;
  onSignOut: () => void;
  masterResume: ResumeData;
  activeResume: ResumeData;
  activeResumeTitle: string;
  template?: ResumeTemplateType;
  onTemplateChange?: (template: ResumeTemplateType) => void;
  onRestoreBase?: () => void;
  applicationsCount: number;
  visibleSections: {
    summary: boolean;
    experiences: boolean;
    education: boolean;
    certifications: boolean;
    skills: boolean;
    projects: boolean;
    languages: boolean;
  };
  onToggleSection: (sectionKey: string) => void;
  children: React.ReactNode;
}

const WORKSPACE_TABS = [
  { id: "preview", label: "Visualizar Currículo", shortLabel: "Currículo", icon: FileText },
  { id: "analyze", label: "Analisar Vaga com IA", shortLabel: "Analisar", icon: Sparkles },
  { id: "kanban", label: "CRM Candidaturas", shortLabel: "Kanban", icon: Kanban },
  { id: "portals", label: "Portais de Vagas", shortLabel: "Portais", icon: Globe, supervisor: true },
  { id: "metrics", label: "Dashboard", icon: LayoutDashboard },
  { id: "email", label: "Disparo Outlook", icon: Mail, supervisor: true },
  { id: "edit", label: "Editar Perfil Mestre", icon: Edit3 },
  { id: "skill", label: "Nova Habilidade", icon: GraduationCap },
  { id: "supervisor", label: "Painel Supervisor", icon: Shield, supervisor: true },
] satisfies ReadonlyArray<{
  id: WorkspaceTab;
  label: string;
  shortLabel?: string;
  icon: typeof FileText;
  supervisor?: boolean;
}>;

const DevTemplateOptionStl = styled.button`
  padding: 7px 10px;
  border-radius: 6px;
  font-size: 0.76rem;
  font-weight: 500;
  background: #f8fafc;
  color: #334155;
  border: 1px solid #e2e8f0;
  cursor: pointer;
  text-align: left;

  &[aria-pressed="true"] {
    font-weight: 700;
    background: ${devColors.accent};
    border-color: ${devColors.accent};
    color: white;
  }
`;

/* 1. Header Global Glassmorphism */
const TopNavStl = styled.header`
  position: sticky;
  top: 0;
  z-index: 100;
  height: 56px;
  background-color: rgba(255, 255, 255, 0.88);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(226, 232, 240, 0.9);
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;

  .pdf-mobile-label { display: none; }

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    height: auto;
    min-height: 56px;
    padding: env(safe-area-inset-top) var(--mobile-gutter) 0;
    gap: 8px;
    .pdf-label { display: none; }
    .pdf-mobile-label { display: inline; }
    .pdf-button { justify-content: center; min-width: 44px; }
  }

  @media print {
    display: none !important;
  }
`;

const NavLeftStl = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;

  .brand-logo {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 1.05rem;
    font-weight: 800;
    color: #111111;
    text-decoration: none;
    letter-spacing: -0.3px;
  }

  .brand-logo { white-space: nowrap; }

  @media (max-width: 768px) { .version-badge { display: none; } }

  .version-badge {
    background: #f1f5f9;
    color: #475569;
    font-size: 0.68rem;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: 4px;
    border: 1px solid #e2e8f0;
  }
`;

const NavCenter = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;

  @media (max-width: 900px) {
    display: none;
  }
`;

const StatusPill = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background-color: #f0fdf4;
  color: #166534;
  border: 1px solid #bbf7d0;
  padding: 4px 10px;
  border-radius: 20px;
  font-size: 0.74rem;
  font-weight: 600;
`;

const SyncIndicator = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #64748b;
  font-size: 0.72rem;
  font-weight: 500;
`;

const NavRight = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const PrimaryButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background-color: #111111;
  color: #ffffff;
  padding: 7px 14px;
  border-radius: 6px;
  font-size: 0.82rem;
  font-weight: 600;
  border: none;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background-color: #2c2c2c;
    transform: translateY(-1px);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
  }
`;

const UserDropdownStl = styled.button`
  background: transparent;
  font: inherit;
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 6px;
  cursor: pointer;
  border: 1px solid transparent;
  transition: background 0.15s;

  &:hover {
    background: #f8fafc;
    border-color: #e2e8f0;
  }

  .avatar {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background-color: #0f172a;
    color: #ffffff;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.74rem;
    font-weight: 700;
  }

  .user-email {
    font-size: 0.78rem;
    color: #334155;
    font-weight: 500;
    max-width: 130px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    @media (max-width: 600px) {
      display: none;
    }
  }
`;

/* 2. Sub-Header com Abas Estilo Workspace */
const DesktopNavStl = styled.nav`
  position: sticky;
  top: 56px;
  z-index: 90;
  background-color: #ffffff;
  border-bottom: 1px solid #e2e8f0;
  padding: 0 20px;
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) { display: none; }

  &::-webkit-scrollbar {
    height: 3px;
  }

  @media print {
    display: none !important;
  }
`;

const TabItem = styled.button<{ $active?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 14px;
  font-size: 0.82rem;
  font-weight: 600;
  color: ${(props) => (props.$active ? "#0f172a" : "#64748b")};
  background: none;
  border: none;
  border-bottom: 2px solid ${(props) => (props.$active ? "#0f172a" : "transparent")};
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease;

  &:hover {
    color: #0f172a;
    background-color: #f8fafc;
  }

  .count-badge {
    background-color: ${(props) => (props.$active ? "#0f172a" : "#e2e8f0")};
    color: ${(props) => (props.$active ? "#ffffff" : "#475569")};
    font-size: 0.68rem;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 10px;
  }
`;


const MobileNavStl = styled.nav`
  display: none;
  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    position: fixed;
    inset: auto 0 0;
    z-index: 95;
    min-height: var(--mobile-nav-offset);
    padding: 4px max(4px, env(safe-area-inset-right)) calc(4px + env(safe-area-inset-bottom)) max(4px, env(safe-area-inset-left));
    background: ${({ theme }) => theme.colors.surface};
    border-top: 1px solid ${({ theme }) => theme.colors.border};
    box-shadow: 0 -4px 16px rgb(15 23 42 / 7%);
  }
  @media print { display: none !important; }
`;

const MobileNavButtonStl = styled.button`
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 0;
  gap: 4px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #475569;
  font: 600 0.69rem/1.1 system-ui, sans-serif;
  cursor: pointer;

  &[aria-current="page"], &[aria-expanded="true"] {
    color: #0f172a;
    background: #e9eff6;
  }
`;

const MobileBackdropStl = styled.button`
  position: fixed;
  inset: 0 0 var(--mobile-nav-offset);
  border: 0;
  background: rgb(15 23 42 / 32%);
`;

const MobileMoreStl = styled.div`
  position: absolute;
  z-index: 2;
  inset: auto var(--mobile-gutter) calc(100% + 8px);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding: 10px;
  max-height: min(58dvh, 360px);
  overflow-y: auto;
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 14px;
  box-shadow: 0 12px 30px rgb(15 23 42 / 18%);

  button {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px;
    text-align: left;
    border: none;
    border-radius: 8px;
    background: #f1f5f9;
    color: #1e293b;
    font: 600 0.81rem/1.25 system-ui, sans-serif;
    cursor: pointer;
  }

  button[aria-current="page"] { background: #dbe8f7; }
  svg { flex-shrink: 0; }
`;

const InspectorToggleStl = styled.button`
  display: none;
  @media (max-width: 960px) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 8px var(--mobile-gutter) 0;
    padding: 8px 12px;
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-radius: 8px;
    background: ${({ theme }) => theme.colors.surface};
    color: #334155;
    font: 600 0.86rem system-ui, sans-serif;
    cursor: pointer;
  }
  @media print { display: none !important; }
`;

/* 3. Área de Trabalho Dividida em 2 Colunas */
const WorkspaceContainerStl = styled.div`
  display: flex;
  min-height: calc(100vh - 96px);
  width: 100%;

  @media (max-width: 960px) { flex-direction: column; }
  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    padding-bottom: var(--mobile-nav-offset);
    min-height: calc(100dvh - 56px);
  }

  @media print {
    padding-bottom: 0;
    display: block !important;
    min-height: auto !important;
  }
`;

/* Painel Lateral / Inspector */
const SidebarInspectorStl = styled.aside<{ $mobileOpen: boolean }>`
  width: 320px;
  flex-shrink: 0;
  background-color: #ffffff;
  border-right: 1px solid #e2e8f0;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  overflow-y: auto;
  max-height: calc(100vh - 96px);
  position: sticky;
  top: 96px;

  @media (max-width: 960px) {
    display: ${({ $mobileOpen }) => $mobileOpen ? "grid" : "none"};
    width: auto;
    position: static;
    max-height: none;
    grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
    gap: 10px;
    padding: 10px var(--mobile-gutter);
    border-right: 0;
  }

  @media print {
    display: none !important;
  }
`;

const InspectorCard = styled.div`
  background-color: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;

  h3 {
    font-size: 0.82rem;
    font-weight: 700;
    color: #0f172a;
    margin: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
`;

const MetricRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.78rem;
  color: #475569;
  padding: 4px 0;
  border-bottom: 1px dashed #e2e8f0;

  &:last-child {
    border-bottom: none;
  }

  strong {
    color: #0f172a;
  }
`;

const ToggleRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.76rem;
  color: #334155;
  padding: 4px 0;

  button {
    background: none;
    border: none;
    cursor: pointer;
    color: #64748b;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 2px 4px;
    border-radius: 4px;

    &:hover {
      background: #e2e8f0;
      color: #0f172a;
    }
  }
`;

const MainContentArea = styled.main`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;

  @media print {
    padding: 0 !important;
    margin: 0 !important;
  }
`;

export const WorkspaceLayout: React.FC<WorkspaceLayoutProps> = ({
  currentTab,
  onTabChange,
  userEmail,
  isSupervisor = false,
  aiQuota,
  onSignOut,
  masterResume,
  activeResume,
  activeResumeTitle,
  template = "geometric",
  onTemplateChange,
  onRestoreBase,
  applicationsCount,
  visibleSections,
  onToggleSection,
  children,
}) => {
  const { showSuccess, showError } = useToast();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [diffModalOpen, setDiffModalOpen] = useState(false);
  const [mobileMore, setMobileMore] = useState(false);
  const mobileMoreTrigger = useRef<HTMLButtonElement>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const allowedTabs = WORKSPACE_TABS.filter(tab => !tab.supervisor || isSupervisor);
  const switchTab = (tab: WorkspaceTab) => {
    setMobileMore(false);
    setDropdownOpen(false);
    setExportMenuOpen(false);
    if (tab !== currentTab) window.scrollTo({ top: 0, behavior: "instant" });
    onTabChange(tab);
  };

  const pdfExport = useResumePdfDownload();

  const handleCopyAtsText = async () => {
    const success = await AtsTextFormatter.copyAtsTextToClipboard(activeResume);
    if (success) {
      showSuccess(
        "Currículo em texto limpo copiado para a área de transferência! Perfeito para colar no Gupy/LinkedIn.",
        "Texto ATS Copiado"
      );
    } else {
      showError("Não foi possível copiar o texto automaticamente.", "Erro ao Copiar");
    }
    setExportMenuOpen(false);
  };

  const handleDownloadAtsTxt = () => {
    AtsTextFormatter.downloadAtsTextFile(activeResume);
    showSuccess("Download do arquivo .txt limpo para robôs ATS iniciado!", "Download Iniciado");
    setExportMenuOpen(false);
  };

  return (
    <div>
      {/* 1. Header Global Glassmorphism */}
      <TopNavStl>
        <NavLeftStl>
          <div className="brand-logo">
            <FileText size={20} color="#0f172a" />
            <span>CV Certo</span>
          </div>
          <span className="version-badge">v2.0 Workspace</span>
        </NavLeftStl>

        <NavCenter>
          <StatusPill>
            <CheckCircle2 size={13} />
            <span>100% Compatível com ATS</span>
          </StatusPill>
          {!isSupervisor && aiQuota && (
            <StatusPill>
              <Sparkles size={13} />
              <span>
                IA Hoje: {aiQuota.usedToday}/{aiQuota.dailyLimit}
              </span>
            </StatusPill>
          )}
          <SyncIndicator>
            <Database size={12} />
            <span>Sincronizado</span>
          </SyncIndicator>
        </NavCenter>

        <NavRight>
          <div style={{ position: "relative" }}>
            <div style={{ display: "flex", gap: 2 }}>
              <PrimaryButton
                type="button"
                className="pdf-button"
                aria-label={pdfExport.isGenerating ? "Gerando PDF" : "Baixar PDF Oficial"}
                disabled={pdfExport.isGenerating}
                onClick={() => void pdfExport.download(
                  () => template === "dev" ? getVisibleDevResume(activeResume, visibleSections) : activeResume,
                  template,
                )}
                style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
              >
                <Download size={14} />
                <span className="pdf-label">{pdfExport.isGenerating ? "Gerando..." : "Baixar PDF Oficial"}</span>
                <span className="pdf-mobile-label" aria-hidden="true">{pdfExport.isGenerating ? "…" : "PDF"}</span>
              </PrimaryButton>
              <PrimaryButton
                type="button"
                aria-expanded={exportMenuOpen}
                onClick={() => { setExportMenuOpen(!exportMenuOpen); setDropdownOpen(false); }}
                style={{
                  borderTopLeftRadius: 0,
                  borderBottomLeftRadius: 0,
                  padding: "7px 8px",
                  borderLeft: "1px solid rgba(255,255,255,0.2)",
                }}
                title="Mais opções de exportação para ATS"
              >
                <ChevronDown size={14} />
              </PrimaryButton>
            </div>

            {exportMenuOpen && (
              <div
                style={{
                  position: "absolute",
                  top: 40,
                  right: 0,
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: 8,
                  boxShadow: "0 10px 25px rgba(0,0,0,0.12)",
                  padding: "6px 0",
                  zIndex: 250,
                  minWidth: 230,
                }}
              >
                <button
                  type="button"
                  onClick={handleCopyAtsText}
                  style={{
                    width: "100%",
                    padding: "9px 14px",
                    fontSize: "0.82rem",
                    fontWeight: 500,
                    background: "none",
                    border: "none",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    cursor: "pointer",
                    color: "#0f172a",
                    textAlign: "left",
                  }}
                >
                  <Copy size={14} color="#2563eb" /> Copiar Texto Limpo para ATS
                </button>
                <button
                  type="button"
                  onClick={handleDownloadAtsTxt}
                  style={{
                    width: "100%",
                    padding: "9px 14px",
                    fontSize: "0.82rem",
                    fontWeight: 500,
                    background: "none",
                    border: "none",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    cursor: "pointer",
                    color: "#0f172a",
                    textAlign: "left",
                  }}
                >
                  <FileDown size={14} color="#16a34a" /> Baixar Arquivo .TXT para ATS
                </button>
                <div style={{ height: 1, backgroundColor: "#f1f5f9", margin: "4px 0" }} />
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    window.print();
                  }}
                  style={{
                    width: "100%",
                    padding: "9px 14px",
                    fontSize: "0.82rem",
                    fontWeight: 500,
                    background: "none",
                    border: "none",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    cursor: "pointer",
                    color: "#475569",
                    textAlign: "left",
                  }}
                >
                  <Printer size={14} /> Imprimir A4 Direto
                </button>
              </div>
            )}
          </div>

          <UserDropdownStl type="button" aria-label="Opções da conta" aria-expanded={dropdownOpen} onClick={() => { setDropdownOpen(!dropdownOpen); setExportMenuOpen(false); }}>
            <div className="avatar">
              {userEmail ? userEmail.charAt(0).toUpperCase() : <User size={14} />}
            </div>
            <span className="user-email">{userEmail || "Candidato"}</span>
            <ChevronDown size={14} color="#64748b" />
          </UserDropdownStl>

          {dropdownOpen && (
            <div
              style={{
                position: "absolute",
                top: 50,
                right: 20,
                backgroundColor: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: 8,
                boxShadow: "0 10px 25px rgba(0,0,0,0.1)",
                padding: "6px 0",
                zIndex: 200,
                minWidth: 160,
              }}
            >
              <button
                type="button"
                onClick={() => window.print()}
                style={{
                  width: "100%",
                  padding: "8px 14px",
                  fontSize: "0.8rem",
                  background: "none",
                  border: "none",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                  color: "#334155",
                }}
              >
                <Printer size={14} /> Imprimir / PDF
              </button>
              <div style={{ height: 1, backgroundColor: "#f1f5f9", margin: "4px 0" }} />
              <div
                style={{
                  padding: "8px 14px",
                  fontSize: "0.72rem",
                  lineHeight: 1.4,
                  color: "#64748b",
                  maxWidth: 230,
                }}
              >
                Conta gerenciada pelo supervisor (acompanha consumo diário de IA e vagas enviadas).
                Seu currículo permanece privado.
              </div>
              <div style={{ height: 1, backgroundColor: "#f1f5f9", margin: "4px 0" }} />
              <button
                type="button"
                onClick={onSignOut}
                style={{
                  width: "100%",
                  padding: "8px 14px",
                  fontSize: "0.8rem",
                  background: "none",
                  border: "none",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                  color: "#dc2626",
                }}
              >
                <LogOut size={14} /> Sair da Conta
              </button>
            </div>
          )}
        </NavRight>
      </TopNavStl>

      <DesktopNavStl aria-label="Navegação principal">
        {allowedTabs.map(({ id, label, icon: Icon }) => (
          <TabItem
            key={id}
            type="button"
            $active={currentTab === id}
            aria-current={currentTab === id ? "page" : undefined}
            onClick={() => switchTab(id)}
          >
            <Icon size={15} />
            <span>{label}</span>
            {id === "kanban" && <span className="count-badge">{applicationsCount}</span>}
          </TabItem>
        ))}
      </DesktopNavStl>

      <MobileNavStl
        aria-label="Navegação principal"
        onKeyDown={event => {
          if (event.key === "Escape" && mobileMore) {
            setMobileMore(false);
            mobileMoreTrigger.current?.focus();
          }
        }}
      >
        {allowedTabs.filter(tab => tab.shortLabel).map(({ id, label, shortLabel, icon: Icon }) => (
          <MobileNavButtonStl
            key={id}
            type="button"
            aria-label={label}
            aria-current={currentTab === id ? "page" : undefined}
            onClick={() => switchTab(id)}
          >
            <Icon size={19} />
            {shortLabel}
          </MobileNavButtonStl>
        ))}
        <MobileNavButtonStl
          ref={mobileMoreTrigger}
          type="button"
          aria-expanded={mobileMore}
          aria-controls={mobileMore ? "workspace-mobile-more" : undefined}
          aria-current={!allowedTabs.find(tab => tab.id === currentTab)?.shortLabel ? "page" : undefined}
          onClick={() => { setMobileMore(!mobileMore); setDropdownOpen(false); setExportMenuOpen(false); }}
        >
          <Menu size={19} />
          Mais
        </MobileNavButtonStl>
        {mobileMore && (
          <>
            <MobileBackdropStl type="button" aria-label="Fechar menu" tabIndex={-1} onClick={() => setMobileMore(false)} />
            <MobileMoreStl id="workspace-mobile-more">
              {!isSupervisor && aiQuota && <span>IA Hoje: {aiQuota.usedToday}/{aiQuota.dailyLimit}</span>}
              {allowedTabs.filter(tab => !tab.shortLabel).map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" aria-current={currentTab === id ? "page" : undefined} onClick={() => switchTab(id)}>
                  <Icon size={17} /> {label}
                </button>
              ))}
            </MobileMoreStl>
          </>
        )}
      </MobileNavStl>

      {/* 3. Área de Trabalho */}
      <WorkspaceContainerStl>
        {currentTab === "preview" && (
          <InspectorToggleStl
            type="button"
            aria-expanded={inspectorOpen}
            aria-controls="resume-inspector"
            onClick={() => setInspectorOpen(open => !open)}
          >
            Opções do currículo <ChevronDown size={17} />
          </InspectorToggleStl>
        )}
        {currentTab === "preview" && (
          <SidebarInspectorStl id="resume-inspector" $mobileOpen={inspectorOpen}>
            <InspectorCard>
              <h3>
                <ShieldCheck size={15} color="#0f172a" />
                Versão em Exibição
              </h3>
              <div style={{ fontSize: "0.78rem", color: "#334155", lineHeight: 1.4 }}>
                {activeResumeTitle}
              </div>
              {activeResume !== masterResume && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                  <button
                    type="button"
                    onClick={() => setDiffModalOpen(true)}
                    style={{
                      padding: "6px 10px",
                      fontSize: "0.74rem",
                      fontWeight: 600,
                      backgroundColor: "#eff6ff",
                      border: "1px solid #bfdbfe",
                      borderRadius: 4,
                      cursor: "pointer",
                      color: "#1d4ed8",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                    }}
                    title="Comparar o currículo original com as priorizações feitas pela IA"
                  >
                    <GitCompare size={13} /> Comparar com Base (Diff)
                  </button>
                  {onRestoreBase && (
                    <button
                      type="button"
                      onClick={onRestoreBase}
                      style={{
                        padding: "6px 10px",
                        fontSize: "0.74rem",
                        fontWeight: 600,
                        backgroundColor: "#f1f5f9",
                        border: "1px solid #cbd5e1",
                        borderRadius: 4,
                        cursor: "pointer",
                        color: "#0f172a",
                      }}
                    >
                      Restaurar Currículo Base
                    </button>
                  )}
                </div>
              )}
            </InspectorCard>

            {onTemplateChange && (
              <InspectorCard>
                <h3>
                  <Layers size={15} color="#0f172a" />
                  Template Visual A4 ATS
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
                  <button
                    type="button"
                    onClick={() => onTemplateChange("geometric")}
                    style={{
                      padding: "7px 10px",
                      borderRadius: 6,
                      fontSize: "0.76rem",
                      fontWeight: template === "geometric" ? 700 : 500,
                      background: template === "geometric" ? "#0f172a" : "#f8fafc",
                      color: template === "geometric" ? "#ffffff" : "#334155",
                      border: template === "geometric" ? "1px solid #0f172a" : "1px solid #e2e8f0",
                      cursor: "pointer",
                      textAlign: "left",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      transition: "all 0.15s ease",
                    }}
                  >
                    <span>⬛</span> Clássico Geométrico Oficial
                  </button>
                  <button
                    type="button"
                    onClick={() => onTemplateChange("moderno")}
                    style={{
                      padding: "7px 10px",
                      borderRadius: 6,
                      fontSize: "0.76rem",
                      fontWeight: template === "moderno" ? 700 : 500,
                      background: template === "moderno" ? "#2563eb" : "#f8fafc",
                      color: template === "moderno" ? "#ffffff" : "#334155",
                      border: template === "moderno" ? "1px solid #2563eb" : "1px solid #e2e8f0",
                      cursor: "pointer",
                      textAlign: "left",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      transition: "all 0.15s ease",
                    }}
                  >
                    <span>🔷</span> Modern Tech Blue ATS
                  </button>
                  <button
                    type="button"
                    onClick={() => onTemplateChange("minimalista")}
                    style={{
                      padding: "7px 10px",
                      borderRadius: 6,
                      fontSize: "0.76rem",
                      fontWeight: template === "minimalista" ? 700 : 500,
                      background: template === "minimalista" ? "#475569" : "#f8fafc",
                      color: template === "minimalista" ? "#ffffff" : "#334155",
                      border: template === "minimalista" ? "1px solid #475569" : "1px solid #e2e8f0",
                      cursor: "pointer",
                      textAlign: "left",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      transition: "all 0.15s ease",
                    }}
                  >
                    <span>📄</span> Clean Minimalista (Alto Parsing)
                  </button>
                  <DevTemplateOptionStl
                    type="button"
                    aria-pressed={template === "dev"}
                    onClick={() => onTemplateChange("dev")}
                  >
                    Dev · Projetos em destaque
                  </DevTemplateOptionStl>
                </div>
              </InspectorCard>
            )}

            <InspectorCard>
              <h3>
                <Database size={15} color="#0f172a" />
                Base de Fatos Reais
              </h3>
              <MetricRow>
                <span>Experiências</span>
                <strong>{masterResume.experiences.length} cadastradas</strong>
              </MetricRow>
              <MetricRow>
                <span>Formações</span>
                <strong>{masterResume.education.length} cadastradas</strong>
              </MetricRow>
              <MetricRow>
                <span>Certificações</span>
                <strong>{masterResume.certifications.length} validadas</strong>
              </MetricRow>
              <MetricRow>
                <span>Habilidades</span>
                <strong>{masterResume.skills.length} categorias</strong>
              </MetricRow>
              <MetricRow>
                <span>Projetos</span>
                <strong>{masterResume.projects?.length || 0} projetos</strong>
              </MetricRow>
            </InspectorCard>

            <InspectorCard>
              <h3>
                <Layers size={15} color="#0f172a" />
                Visibilidade de Seções
              </h3>
              <ToggleRow>
                <span>Resumo Profissional</span>
                <button type="button" onClick={() => onToggleSection("summary")} aria-label="Resumo Profissional" aria-pressed={visibleSections.summary}>
                  {visibleSections.summary ? <Eye size={13} color="#166534" /> : <EyeOff size={13} color="#94a3b8" />}
                </button>
              </ToggleRow>
              <ToggleRow>
                <span>Experiências</span>
                <button type="button" onClick={() => onToggleSection("experiences")} aria-label="Experiências" aria-pressed={visibleSections.experiences}>
                  {visibleSections.experiences ? <Eye size={13} color="#166534" /> : <EyeOff size={13} color="#94a3b8" />}
                </button>
              </ToggleRow>
              <ToggleRow>
                <span>Formação Acadêmica</span>
                <button type="button" onClick={() => onToggleSection("education")} aria-label="Formação Acadêmica" aria-pressed={visibleSections.education}>
                  {visibleSections.education ? <Eye size={13} color="#166534" /> : <EyeOff size={13} color="#94a3b8" />}
                </button>
              </ToggleRow>
              <ToggleRow>
                <span>Certificações</span>
                <button type="button" onClick={() => onToggleSection("certifications")} aria-label="Certificações" aria-pressed={visibleSections.certifications}>
                  {visibleSections.certifications ? <Eye size={13} color="#166534" /> : <EyeOff size={13} color="#94a3b8" />}
                </button>
              </ToggleRow>
              <ToggleRow>
                <span>Conhecimentos</span>
                <button type="button" onClick={() => onToggleSection("skills")} aria-label="Conhecimentos" aria-pressed={visibleSections.skills}>
                  {visibleSections.skills ? <Eye size={13} color="#166534" /> : <EyeOff size={13} color="#94a3b8" />}
                </button>
              </ToggleRow>
              <ToggleRow>
                <span>Projetos & Portfólio</span>
                <button type="button" onClick={() => onToggleSection("projects")} aria-label="Projetos e Portfólio" aria-pressed={visibleSections.projects}>
                  {visibleSections.projects ? <Eye size={13} color="#166534" /> : <EyeOff size={13} color="#94a3b8" />}
                </button>
              </ToggleRow>
            </InspectorCard>
          </SidebarInspectorStl>
        )}

        <MainContentArea>{children}</MainContentArea>
      </WorkspaceContainerStl>

      {diffModalOpen && (
        <ResumeDiffModal
          baseResume={masterResume}
          tailoredResume={activeResume}
          jobTitle={activeResumeTitle}
          onClose={() => setDiffModalOpen(false)}
        />
      )}
    </div>
  );
};
