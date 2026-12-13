import type { ResumeData } from "../../domain/entities/Resume";
import { useAuth } from "../../context/AuthContext";
import React, { useState } from "react";
import styled from "styled-components";
import {
  X,
  Sparkles,
  Target,
  DollarSign,
  FileText,
  Code2,
  Zap,
  MessageSquare,
  Copy,
  Check,
  Building2,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  Shuffle,
  Send,
  RotateCcw,
  Award,
  HelpCircle,
} from "lucide-react";
import type { ApplicationItem } from "../../infrastructure/supabase/JobApplicationsRepository";
import { JobAnalysisSchema, FullInterviewDossierSchema, type FullInterviewDossier } from "../../domain/entities/JobAnalysis";
import { AiJobAnalysisService, type MockInterviewFeedback } from "../../infrastructure/ai/AiJobAnalysisService";

interface InterviewPrepModalProps {
  application: ApplicationItem;
  masterProfile: ResumeData;
  onClose: () => void;
  onDossierSaved: (dossier: FullInterviewDossier) => void;
}

const OverlayStl = styled.div`
  position: fixed;
  inset: 0;
  background-color: rgba(15, 23, 42, 0.7);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
  padding: 16px;

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    padding: 0;
    align-items: stretch;
  }
`;

const ModalCardStl = styled.div`
  background: #ffffff;
  border-radius: 12px;
  max-width: 860px;
  width: 100%;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 45px rgba(0, 0, 0, 0.25);
  border: 1px solid #e2e8f0;
  overflow: hidden;

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    max-height: 100dvh;
    height: 100%;
    border: 0;
    border-radius: 0;
    padding-top: env(safe-area-inset-top);
    padding-bottom: env(safe-area-inset-bottom);
  }
`;

const ModalHeaderStl = styled.div`
  padding: 18px 24px;
  background: #0f172a;
  color: #ffffff;
  display: flex;
  justify-content: space-between;
  align-items: center;

  .title-group {
    display: flex;
    align-items: center;
    gap: 12px;

    .icon-badge {
      width: 38px;
      height: 38px;
      border-radius: 8px;
      background: rgba(37, 99, 235, 0.2);
      border: 1px solid rgba(59, 130, 246, 0.4);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    h3 {
      margin: 0;
      font-size: 1.15rem;
      font-weight: 700;
      color: #f8fafc;
    }

    .meta {
      font-size: 0.8rem;
      color: #94a3b8;
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 2px;
    }
  }

  .close-btn {
    background: transparent;
    border: none;
    color: #94a3b8;
    cursor: pointer;
    padding: 6px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s;

    &:hover {
      color: #ffffff;
      background: rgba(255, 255, 255, 0.1);
    }
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    padding: 8px 12px;
    gap: 8px;
    flex-shrink: 0;
    button { justify-content: center; }
  }
`;

const DossierActionsStl = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 10px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  background: ${({ theme }) => theme.colors.surface};
  font-size: 0.8rem;

  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border: 1px solid ${({ theme }) => theme.colors.primary};
    border-radius: 6px;
    color: ${({ theme }) => theme.colors.primary};
    background: transparent;
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  [role="alert"] {
    color: ${({ theme }) => theme.colors.danger};
  }
`;

const TabsNav = styled.div`
  display: flex;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  overflow-x: auto;
  padding: 0 12px;

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) { display: none; }

  &::-webkit-scrollbar {
    height: 4px;
  }
  &::-webkit-scrollbar-thumb {
    background: #cbd5e1;
    border-radius: 2px;
  }
`;

const MobileDossierSectionStl = styled.label`
  display: none;
  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    border-bottom: 1px solid ${({ theme }) => theme.colors.border};
    font-size: 0.82rem;
    font-weight: 600;
    select {
      width: 100%;
      padding: 4px 8px;
      border: 1px solid ${({ theme }) => theme.colors.border};
      border-radius: 8px;
      background: ${({ theme }) => theme.colors.surface};
      color: #0f172a;
    }
  }
`;

const TabButton = styled.button<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border: none;
  background: transparent;
  font-size: 0.84rem;
  font-weight: ${(props) => (props.$active ? "700" : "500")};
  color: ${(props) => (props.$active ? "#0f172a" : "#64748b")};
  border-bottom: 2px solid ${(props) => (props.$active ? "#2563eb" : "transparent")};
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s;

  &:hover {
    color: #0f172a;
    background: rgba(241, 245, 249, 0.6);
  }
`;

const ModalContentStl = styled.div`
  padding: 24px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
  background: #ffffff;
  color: #1e293b;

  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-thumb {
    background: #cbd5e1;
    border-radius: 3px;
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    min-height: 0;
    padding: 12px;
    overscroll-behavior: contain;
  }
`;

/* Styled Elements para as 8 Seções */
const CardBox = styled.div<{ $borderVariant?: string }>`
  background: #ffffff;
  border: 1px solid ${(props) => props.$borderVariant || "#e2e8f0"};
  border-radius: 8px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const SectionTitle = styled.h4`
  margin: 0;
  font-size: 0.95rem;
  font-weight: 700;
  color: #0f172a;
  display: flex;
  align-items: center;
  gap: 8px;
`;

const CalloutBox = styled.div<{ $color?: string; $bg?: string }>`
  background: ${(props) => props.$bg || "#f8fafc"};
  border-left: 4px solid ${(props) => props.$color || "#2563eb"};
  padding: 12px 14px;
  border-radius: 0 6px 6px 0;
  font-size: 0.84rem;
  line-height: 1.5;
  color: #1e293b;
`;

const ScriptCard = styled.div`
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;

  .script-header {
    display: flex;
    justify-content: space-between;
    align-items: center;

    span {
      font-size: 0.82rem;
      font-weight: 700;
      color: #1e293b;
    }
  }

  p {
    margin: 0;
    font-size: 0.84rem;
    line-height: 1.55;
    color: #334155;
    font-style: italic;
  }
`;

const CopyButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  font-size: 0.73rem;
  font-weight: 600;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  cursor: pointer;
  color: #475569;
  transition: all 0.2s;

  &:hover {
    background: #f1f5f9;
    color: #0f172a;
  }
`;

const StarItemCard = styled.div`
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;

  .star-q {
    font-size: 0.9rem;
    font-weight: 700;
    color: #0f172a;
  }

  .star-grid {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .star-row {
    display: flex;
    gap: 10px;
    font-size: 0.82rem;
    line-height: 1.45;

    .star-badge {
      flex: 0 0 24px;
      height: 24px;
      border-radius: 4px;
      background: #0f172a;
      color: #ffffff;
      font-weight: 800;
      font-size: 0.75rem;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .star-text {
      color: #334155;
      flex: 1;

      strong {
        color: #0f172a;
      }
    }
  }

  .diff-tags {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 4px;

    span {
      background: #ecfdf5;
      color: #065f46;
      border: 1px solid #a7f3d0;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 0.72rem;
      font-weight: 600;
    }
  }
`;

const SabatinaCard = styled.div`
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;

  .q-title {
    font-size: 0.88rem;
    font-weight: 700;
    color: #0f172a;
  }

  .answer-box {
    background: #f8fafc;
    border-left: 3px solid #10b981;
    padding: 10px 12px;
    font-size: 0.83rem;
    line-height: 1.5;
    color: #1e293b;
  }

  .red-flag {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.78rem;
    color: #b91c1c;
    background: #fef2f2;
    padding: 6px 10px;
    border-radius: 4px;
    border: 1px solid #fecaca;
  }
`;

const SimCard = styled.div`
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const SimQuestionBox = styled.div`
  background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%);
  border: 1px solid #bfdbfe;
  border-left: 4px solid #2563eb;
  border-radius: 8px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;

  .label {
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #1d4ed8;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .question-text {
    font-size: 1rem;
    font-weight: 600;
    color: #0f172a;
    line-height: 1.45;
  }
`;

const SimTextarea = styled.textarea`
  width: 100%;
  box-sizing: border-box;
  min-height: 140px;
  padding: 14px 16px;
  border-radius: 8px;
  border: 1.5px solid #cbd5e1;
  font-family: inherit;
  font-size: 0.9rem;
  line-height: 1.55;
  color: #1e293b;
  resize: vertical;
  outline: none;
  transition: all 0.2s;

  &:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
  }

  &::placeholder {
    color: #94a3b8;
  }
`;

const SimButton = styled.button<{ $variant?: "primary" | "secondary" | "outline" }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 18px;
  border-radius: 6px;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  border: none;

  ${(props) => {
    switch (props.$variant) {
      case "primary":
        return `
          background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
          color: #ffffff;
          box-shadow: 0 2px 6px rgba(37, 99, 235, 0.25);
          &:hover:not(:disabled) {
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(37, 99, 235, 0.35);
          }
        `;
      case "secondary":
        return `
          background: #f1f5f9;
          color: #334155;
          &:hover:not(:disabled) {
            background: #e2e8f0;
            color: #0f172a;
          }
        `;
      default:
        return `
          background: #ffffff;
          color: #475569;
          border: 1px solid #cbd5e1;
          &:hover:not(:disabled) {
            background: #f8fafc;
            color: #0f172a;
            border-color: #94a3b8;
          }
        `;
    }
  }}

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const ScoreBadge = styled.div<{ $score: number }>`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 20px;
  font-size: 0.85rem;
  font-weight: 700;
  background: ${(props) =>
    props.$score >= 80 ? "#ecfdf5" : props.$score >= 60 ? "#fffbeb" : "#fef2f2"};
  color: ${(props) =>
    props.$score >= 80 ? "#065f46" : props.$score >= 60 ? "#92400e" : "#991b1b"};
  border: 1px solid
    ${(props) =>
      props.$score >= 80 ? "#a7f3d0" : props.$score >= 60 ? "#fde68a" : "#fecaca"};
`;

export const InterviewPrepModal: React.FC<InterviewPrepModalProps> = (props) => {
  const { application, masterProfile, onClose, onDossierSaved } = props;
  const { refreshAccessProfile } = useAuth();
  const rawAnalysis = application.analysis ?? application.jobs?.analysis;
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const legacy = FullInterviewDossierSchema.safeParse(rawAnalysis?.interviewDossier);
  const dossier = application.interviewDossier ?? (legacy.success ? legacy.data : undefined);

  const description = application.jobs?.raw_description?.trim();
  const isSynced = !application.id.startsWith("app_");
  const legacyPrep = JobAnalysisSchema.shape.interviewPrep.safeParse(rawAnalysis?.interviewPrep);
  const prep = legacyPrep.success ? legacyPrep.data : undefined;
  async function generate() {
    if (!description || !isSynced || busy) return;
    setBusy(true);
    setError("");
    try {
      const nextDossier = await AiJobAnalysisService.getDossier({
        jobTitle: application.jobs?.title,
        companyName: application.jobs?.companies?.name,
        jobDescription: description,
        masterProfile,
      }, application.id, Boolean(dossier));
      onDossierSaved(nextDossier);
      setRevision(current => current + 1);
    } catch (failure) {
      const detail = failure instanceof Error ? failure.message : "Tente novamente.";
      setError(dossier ? `O dossiê salvo continua disponível. ${detail}` : detail);
    } finally {
      setBusy(false);
      void refreshAccessProfile();
    }
  }

  if (dossier) {
    return (
      <InterviewDossierContent
        key={revision}
        dossier={dossier}
        onClose={onClose}
        onRefresh={description && isSynced ? () => void generate() : undefined}
        refreshing={busy}
        refreshed={revision > 0}
        refreshError={error}
      />
    );
  }

  return (
    <OverlayStl onClick={onClose}>
      <ModalCardStl role="dialog" aria-label="Dossiê de entrevista" onClick={event => event.stopPropagation()}>
        <ModalHeaderStl>
          <h3>Dossiê de entrevista</h3>
          <button type="button" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </ModalHeaderStl>
        <ModalContentStl>
          {prep && (
            <section aria-label="Preparação já salva">
              <p>{prep.motivationResponse}</p>
              <p>CLT {prep.salaryExpectationGuide.suggestedCLT}</p>
              {prep.salaryExpectationGuide.suggestedPJ && <p>PJ {prep.salaryExpectationGuide.suggestedPJ}</p>}
              <p>{prep.salaryExpectationGuide.justification}</p>
              {prep.commonQuestions.map((item, index) => (
                <div key={index}>
                  <p><strong>{item.question}</strong> {item.suggestedAnswer}</p>
                  <p>{item.keyPointsToHighlight.join(", ")}</p>
                </div>
              ))}
              <ul>{prep.preparationTips.map((tip, index) => <li key={index}>{tip}</li>)}</ul>
            </section>
          )}
          {description && isSynced ? (
            <>
              <p>O dossiê fica salvo na candidatura. Uma nova geração usa uma unidade da cota de IA para usuários comuns.</p>
              <button type="button" disabled={busy} onClick={() => void generate()}>
                {busy ? "Gerando dossiê…" : "Gerar dossiê de entrevista"}
              </button>
            </>
          ) : <p>{description
            ? "A candidatura precisa estar sincronizada para gerar e salvar o dossiê."
            : "A descrição da vaga é necessária para gerar o dossiê."}</p>}
          {error && <p role="alert">{error}</p>}
        </ModalContentStl>
      </ModalCardStl>
    </OverlayStl>
  );
};

interface InterviewDossierContentProps {
  dossier: FullInterviewDossier;
  onClose: () => void;
  onRefresh?: () => void;
  refreshing: boolean;
  refreshed: boolean;
  refreshError: string;
}

const InterviewDossierContent: React.FC<InterviewDossierContentProps> = ({
  dossier, onClose, onRefresh, refreshing, refreshed, refreshError,
}) => {
  const [activeTab, setActiveTab] = useState<
    "diagnostico" | "scripts" | "star" | "sabatina" | "salario_perguntas" | "simulador"
  >("diagnostico");

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const {
    executiveDiagnosis: diagnosis,
    salaryAnalysis: salary,
    screeningScripts: scripts,
    behavioralStarQuestions: starQuestions,
    technicalSabatina: sabatina,
    maximumSharpness: sharpness,
    smartQuestionsToAsk: smartQuestions,
  } = dossier;
  const roleTitle = diagnosis.targetRole;
  const companyName = diagnosis.companyName;
  const matchScore = diagnosis.overallMatchScore;

  // Consolidação de perguntas para o Simulador Interativo
  const allAvailableQuestions = React.useMemo(() => {
    const list: { category: string; question: string; idealAnswer?: string }[] = [];
    sabatina.forEach((s) => {
      list.push({ category: "Sabatina Técnica", question: s.question, idealAnswer: s.idealAnswer });
    });
    starQuestions.forEach((st) => {
      list.push({
        category: "Comportamental STAR",
        question: st.question,
        idealAnswer: `Situação: ${st.situation}\nAção: ${st.action}\nResultado: ${st.result}`
      });
    });
    list.push({
      category: "Apresentação",
      question: "Conte um pouco sobre sua trajetória profissional e por que você é o candidato ideal para esta vaga.",
      idealAnswer: scripts.elevatorPitch
    });
    list.push({
      category: "Resolução de Crise",
      question: "Como você age se um servidor crítico de autenticação ou serviço de e-mail corporativo cair subitamente?",
      idealAnswer: "Abro canal de contingência, aciono a equipe de infraestrutura, testo logs de autenticação e priorizo o restabelecimento do serviço dentro do SLA com comunicação preventiva aos usuários."
    });
    return list;
  }, [sabatina, starQuestions, scripts]);

  const [selectedQuestionIndex, setSelectedQuestionIndex] = useState<number>(0);
  const [simAnswer, setSimAnswer] = useState<string>("");
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [simFeedback, setSimFeedback] = useState<MockInterviewFeedback | null>(null);
  const [showGoldenTip, setShowGoldenTip] = useState<boolean>(false);

  const currentSimQuestion = allAvailableQuestions[selectedQuestionIndex] || allAvailableQuestions[0];

  const handleShuffleQuestion = () => {
    if (allAvailableQuestions.length <= 1) return;
    let nextIdx = Math.floor(Math.random() * allAvailableQuestions.length);
    if (nextIdx === selectedQuestionIndex) {
      nextIdx = (selectedQuestionIndex + 1) % allAvailableQuestions.length;
    }
    setSelectedQuestionIndex(nextIdx);
    setSimFeedback(null);
    setShowGoldenTip(false);
  };

  const handleEvaluateAnswer = async () => {
    if (!simAnswer.trim()) return;
    setIsEvaluating(true);
    try {
      const result = await AiJobAnalysisService.evaluateMockInterviewAnswer({
        roleTitle,
        companyName,
        question: currentSimQuestion.question,
        answer: simAnswer,
        idealContext: currentSimQuestion.idealAnswer,
      });
      setSimFeedback(result);
    } catch (e) {
      console.error("Erro ao avaliar mock interview:", e);
    } finally {
      setIsEvaluating(false);
    }
  };

  return (
    <OverlayStl onClick={onClose}>
      <ModalCardStl role="dialog" aria-label="Dossiê de entrevista" onClick={(e) => e.stopPropagation()}>
        {/* Header da Modal */}
        <ModalHeaderStl>
          <div className="title-group">
            <div className="icon-badge">
              <Sparkles size={20} color="#60a5fa" />
            </div>
            <div>
              <h3>Dossiê de Entrevista & Vaga</h3>
              <div className="meta">
                <Building2 size={13} />
                <span>{companyName}</span>
                <span>•</span>
                <span>{roleTitle}</span>
                <span>•</span>
                <span style={{ color: "#4ade80", fontWeight: 700 }}>Match: {matchScore}%</span>
              </div>
            </div>
          </div>
          <button className="close-btn" type="button" onClick={onClose} title="Fechar Modal">
            <X size={20} />
          </button>
        </ModalHeaderStl>

        <DossierActionsStl>
          {onRefresh ? (
            <button type="button" onClick={onRefresh} disabled={refreshing}>
              <RotateCcw size={14} />
              {refreshing ? "Atualizando dossiê…" : "Atualizar dossiê"}
            </button>
          ) : <span>Salve a descrição da vaga para atualizar o dossiê.</span>}
          {refreshing && <span role="status">A versão salva continua disponível.</span>}
          {!refreshing && refreshed && !refreshError && <span role="status">Dossiê salvo.</span>}
          {refreshError && <span role="alert">{refreshError}</span>}
        </DossierActionsStl>

        <MobileDossierSectionStl>
          Seção do dossiê
          <select value={activeTab} onChange={event => setActiveTab(event.target.value as typeof activeTab)}>
            <option value="diagnostico">Diagnóstico</option>
            <option value="scripts">Apresentação</option>
            <option value="star">Entrevista com RH</option>
            <option value="sabatina">Entrevista técnica</option>
            <option value="salario_perguntas">Perguntas e salário</option>
            <option value="simulador">Simular entrevista</option>
          </select>
        </MobileDossierSectionStl>

        {/* Abas de Navegação (6 Tabs) */}
        <TabsNav>
          <TabButton
            $active={activeTab === "diagnostico"}
            onClick={() => setActiveTab("diagnostico")}
          >
            <Target size={15} />
            Tab 1: Diagnóstico & Match
          </TabButton>
          <TabButton
            $active={activeTab === "scripts"}
            onClick={() => setActiveTab("scripts")}
          >
            <FileText size={15} />
            Tab 2: Scripts de Apresentação
          </TabButton>
          <TabButton
            $active={activeTab === "star"}
            onClick={() => setActiveTab("star")}
          >
            <ShieldCheck size={15} />
            Tab 3: Simulação STAR & RH
          </TabButton>
          <TabButton
            $active={activeTab === "sabatina"}
            onClick={() => setActiveTab("sabatina")}
          >
            <Code2 size={15} />
            Tab 4: Sabatina Técnica & Afiação
          </TabButton>
          <TabButton
            $active={activeTab === "salario_perguntas"}
            onClick={() => setActiveTab("salario_perguntas")}
          >
            <DollarSign size={15} />
            Tab 5: Perguntas ao Entrevistador & Salário
          </TabButton>
          <TabButton
            $active={activeTab === "simulador"}
            onClick={() => setActiveTab("simulador")}
            style={{
              color: activeTab === "simulador" ? "#2563eb" : undefined,
              fontWeight: activeTab === "simulador" ? 700 : undefined
            }}
          >
            <Zap size={15} color={activeTab === "simulador" ? "#2563eb" : "#f59e0b"} />
            Tab 6: 🎯 Treinar com IA (Mock Interview)
          </TabButton>
        </TabsNav>

        {/* Conteúdo por Aba */}
        <ModalContentStl>
          {/* TAB 1: DIAGNÓSTICO & MATCH */}
          {activeTab === "diagnostico" && (
            <>
              <CardBox $borderVariant="#bfdbfe">
                <SectionTitle style={{ color: "#1d4ed8" }}>
                  <Target size={18} />
                  1. Resumo Executivo & Diagnóstico de Match
                </SectionTitle>

                <div style={{ display: "flex", gap: 16, flexWrap: "wrap", background: "#f8fafc", padding: 12, borderRadius: 6 }}>
                  <div>
                    <span style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase", fontWeight: 700 }}>Cargo Alvo:</span>
                    <div style={{ fontSize: "0.9rem", fontWeight: 700, color: "#0f172a" }}>{diagnosis.targetRole}</div>
                  </div>
                  <div>
                    <span style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase", fontWeight: 700 }}>Empresa:</span>
                    <div style={{ fontSize: "0.9rem", fontWeight: 700, color: "#0f172a" }}>{diagnosis.companyName}</div>
                  </div>
                  <div>
                    <span style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase", fontWeight: 700 }}>Score de Match Geral:</span>
                    <div style={{ fontSize: "0.9rem", fontWeight: 800, color: "#16a34a" }}>{diagnosis.overallMatchScore}% de Aderência</div>
                  </div>
                </div>

                {/* Visão Resumida da Vaga */}
                <div>
                  <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#334155" }}>
                    Visão Resumida da Vaga (Entrelinhas do Anúncio):
                  </span>
                  <CalloutBox $color="#2563eb" $bg="#eff6ff" style={{ marginTop: 4 }}>
                    {diagnosis.culturalAndTechnicalFit.jobSummaryVision}
                  </CalloutBox>
                </div>

                {/* Pontos Fortes Imediatos */}
                <div>
                  <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#166534" }}>
                    Pontos Fortes Imediatos (Destaques com Folga):
                  </span>
                  <ul style={{ margin: "6px 0 0 0", paddingLeft: 18, fontSize: "0.83rem", color: "#334155" }}>
                    {diagnosis.culturalAndTechnicalFit.immediateStrengths.map((str, idx) => (
                      <li key={idx} style={{ marginBottom: 4 }}>
                        <CheckCircle2 size={13} color="#16a34a" style={{ display: "inline", verticalAlign: "middle", marginRight: 6 }} />
                        {str}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Gaps Identificados & Como Contornar */}
                <div>
                  <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#b45309" }}>
                    Gaps Identificados & Como Contornar na Entrevista:
                  </span>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
                    {diagnosis.culturalAndTechnicalFit.gapsAndOvercomingStrategy.map((gapItem, idx) => (
                      <CalloutBox key={idx} $color="#d97706" $bg="#fffbeb">
                        <strong style={{ color: "#92400e" }}>Lacuna:</strong> {gapItem.gap}
                        <br />
                        <strong style={{ color: "#15803d" }}>Estratégia de Resposta:</strong> {gapItem.strategy}
                      </CalloutBox>
                    ))}
                  </div>
                </div>
              </CardBox>
            </>
          )}

          {/* TAB 2: SCRIPTS DE APRESENTAÇÃO */}
          {activeTab === "scripts" && (
            <>
              <SectionTitle style={{ color: "#0f172a" }}>
                <FileText size={18} color="#2563eb" />
                3. Scripts Prontos para Etapas de Triagem (Gupy / LinkedIn / Formulários)
              </SectionTitle>
              <span style={{ fontSize: "0.8rem", color: "#64748b", marginTop: -12 }}>
                Textos em 1ª pessoa, tom confiante e profissional para preencher formulários ou falar nas chamadas iniciais.
              </span>

              {/* A. Elevator Pitch */}
              <ScriptCard>
                <div className="script-header">
                  <span>A. "Fale sobre você e sua trajetória profissional" (Elevator Pitch de 90s)</span>
                  <CopyButton
                    type="button"
                    onClick={() => handleCopy("pitch", scripts.elevatorPitch)}
                  >
                    {copiedKey === "pitch" ? <Check size={12} color="#16a34a" /> : <Copy size={12} />}
                    {copiedKey === "pitch" ? "Copiado!" : "Copiar"}
                  </CopyButton>
                </div>
                <p>"{scripts.elevatorPitch}"</p>
              </ScriptCard>

              {/* B. Desafio da Empresa */}
              <ScriptCard>
                <div className="script-header">
                  <span>B. "Como você pode ajudar a empresa no desafio descrito nesta vaga?"</span>
                  <CopyButton
                    type="button"
                    onClick={() => handleCopy("help", scripts.helpCompanyChallenge)}
                  >
                    {copiedKey === "help" ? <Check size={12} color="#16a34a" /> : <Copy size={12} />}
                    {copiedKey === "help" ? "Copiado!" : "Copiar"}
                  </CopyButton>
                </div>
                <p>"{scripts.helpCompanyChallenge}"</p>
              </ScriptCard>

              {/* C. O que motivou */}
              <ScriptCard>
                <div className="script-header">
                  <span>C. "O que motivou você a se candidatar a esta oportunidade?"</span>
                  <CopyButton
                    type="button"
                    onClick={() => handleCopy("mot", scripts.motivation)}
                  >
                    {copiedKey === "mot" ? <Check size={12} color="#16a34a" /> : <Copy size={12} />}
                    {copiedKey === "mot" ? "Copiado!" : "Copiar"}
                  </CopyButton>
                </div>
                <p>"{scripts.motivation}"</p>
              </ScriptCard>

              {/* D. Transição de carreira */}
              <ScriptCard>
                <div className="script-header">
                  <span>D. "Por que você quer sair da sua posição atual / fazer essa transição?"</span>
                  <CopyButton
                    type="button"
                    onClick={() => handleCopy("trans", scripts.transitionReason)}
                  >
                    {copiedKey === "trans" ? <Check size={12} color="#16a34a" /> : <Copy size={12} />}
                    {copiedKey === "trans" ? "Copiado!" : "Copiar"}
                  </CopyButton>
                </div>
                <p>"{scripts.transitionReason}"</p>
              </ScriptCard>
            </>
          )}

          {/* TAB 3: SIMULAÇÃO STAR & RH */}
          {activeTab === "star" && (
            <>
              <SectionTitle style={{ color: "#0f172a" }}>
                <ShieldCheck size={18} color="#059669" />
                4. Simulação de Perguntas Comportamentais (Método STAR)
              </SectionTitle>
              <span style={{ fontSize: "0.8rem", color: "#64748b", marginTop: -12 }}>
                Roteiros estruturados em Situação, Tarefa, Ação e Resultado baseados estritamente na sua experiência real.
              </span>

              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                {starQuestions.map((star, idx) => (
                  <StarItemCard key={idx}>
                    <div className="star-q">
                      Pergunta {idx + 1}: {star.question}
                    </div>

                    <div className="star-grid">
                      <div className="star-row">
                        <div className="star-badge">S</div>
                        <div className="star-text">
                          <strong>Situação:</strong> {star.situation}
                        </div>
                      </div>
                      <div className="star-row">
                        <div className="star-badge" style={{ background: "#2563eb" }}>T</div>
                        <div className="star-text">
                          <strong>Tarefa:</strong> {star.task}
                        </div>
                      </div>
                      <div className="star-row">
                        <div className="star-badge" style={{ background: "#059669" }}>A</div>
                        <div className="star-text">
                          <strong>Ação:</strong> {star.action}
                        </div>
                      </div>
                      <div className="star-row">
                        <div className="star-badge" style={{ background: "#7c3aed" }}>R</div>
                        <div className="star-text">
                          <strong>Resultado:</strong> {star.result}
                        </div>
                      </div>
                    </div>

                    {star.appliedDifferentials && star.appliedDifferentials.length > 0 && (
                      <div className="diff-tags">
                        {star.appliedDifferentials.map((diff, didx) => (
                          <span key={didx}>{diff}</span>
                        ))}
                      </div>
                    )}
                  </StarItemCard>
                ))}
              </div>
            </>
          )}

          {/* TAB 4: SABATINA TÉCNICA & AFIAÇÃO */}
          {activeTab === "sabatina" && (
            <>
              {/* 5. Sabatina Técnica */}
              <SectionTitle style={{ color: "#0f172a" }}>
                <Code2 size={18} color="#7c3aed" />
                5. Sabatina Técnica (Live Coding / Entrevista com Tech Lead)
              </SectionTitle>
              <span style={{ fontSize: "0.8rem", color: "#64748b", marginTop: -12 }}>
                Top 5 perguntas conceituais e arquiteturais mais prováveis com o resumo técnico e armadilhas a evitar.
              </span>

              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {sabatina.map((item, idx) => (
                  <SabatinaCard key={idx}>
                    <div className="q-title">
                      #{idx + 1}. {item.question}
                    </div>
                    <div className="answer-box">
                      <strong style={{ color: "#065f46" }}>Resposta Ideal / Resumo Teórico:</strong>
                      <br />
                      {item.idealAnswer}
                    </div>
                    <div className="red-flag">
                      <AlertTriangle size={14} />
                      <span><strong>Red Flag a evitar:</strong> {item.redFlagsToAvoid}</span>
                    </div>
                  </SabatinaCard>
                ))}
              </div>

              {/* 6. Afiação Máxima */}
              <CardBox $borderVariant="#fde047" style={{ marginTop: 12, background: "#fefce8" }}>
                <SectionTitle style={{ color: "#854d0e" }}>
                  <Zap size={18} color="#ca8a04" />
                  6. "Afiação Máxima" (Checklist de Última Hora - 30 min antes da chamada)
                </SectionTitle>

                <div>
                  <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#713f12" }}>
                    Casos Reais para Ter na Ponta da Língua:
                  </span>
                  <ul style={{ margin: "4px 0 0 0", paddingLeft: 18, fontSize: "0.83rem", color: "#713f12" }}>
                    {sharpness.realCasesToRemember.map((c, idx) => (
                      <li key={idx} style={{ marginBottom: 3 }}>{c}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#713f12" }}>
                    Conceitos e Siglas Chave para Repassar Mentalmente:
                  </span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                    {sharpness.keyConceptsToReview.map((concept, idx) => (
                      <span
                        key={idx}
                        style={{
                          background: "#fef08a",
                          color: "#854d0e",
                          border: "1px solid #facc15",
                          padding: "2px 8px",
                          borderRadius: 4,
                          fontSize: "0.74rem",
                          fontWeight: 600,
                        }}
                      >
                        {concept}
                      </span>
                    ))}
                  </div>
                </div>

                <CalloutBox $color="#ca8a04" $bg="#fef9c3">
                  <strong style={{ color: "#854d0e" }}>Postura & Mindset:</strong> {sharpness.mindsetAndPostureTip}
                </CalloutBox>
              </CardBox>
            </>
          )}

          {/* TAB 5: PERGUNTAS AO ENTREVISTADOR & SALÁRIO */}
          {activeTab === "salario_perguntas" && (
            <>
              {/* 2. Análise Salarial & Negociação Estratégica */}
              <CardBox $borderVariant="#bbf7d0">
                <SectionTitle style={{ color: "#15803d" }}>
                  <DollarSign size={18} />
                  2. Análise Salarial & Negociação Estratégica
                </SectionTitle>

                <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                  <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", padding: "10px 14px", borderRadius: 6, flex: 1 }}>
                    <span style={{ fontSize: "0.75rem", color: "#166534", fontWeight: 700 }}>CLT FIXO SUGERIDO:</span>
                    <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#15803d" }}>{salary.suggestedCLT}</div>
                  </div>
                  <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", padding: "10px 14px", borderRadius: 6, flex: 1 }}>
                    <span style={{ fontSize: "0.75rem", color: "#1e40af", fontWeight: 700 }}>PJ / PRESTAÇÃO SUGERIDO:</span>
                    <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#1d4ed8" }}>{salary.suggestedPJ}</div>
                  </div>
                </div>

                <div>
                  <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#334155" }}>
                    Justificativa Técnica de Precificação:
                  </span>
                  <p style={{ margin: "4px 0 0 0", fontSize: "0.83rem", color: "#475569", lineHeight: 1.5 }}>
                    {salary.pricingJustification}
                  </p>
                </div>

                <CalloutBox $color="#16a34a" $bg="#f0fdf4">
                  <strong style={{ color: "#15803d" }}>Gatilho de Flexibilidade (Frase Pronta):</strong>
                  <br />
                  "{salary.flexibilityTrigger}"
                </CalloutBox>
              </CardBox>

              {/* 7. Perguntas Inteligentes para o Candidato Fazer */}
              <CardBox $borderVariant="#e2e8f0" style={{ marginTop: 8 }}>
                <SectionTitle style={{ color: "#0f172a" }}>
                  <MessageSquare size={18} color="#2563eb" />
                  7. Perguntas Inteligentes para Fazer ao Entrevistador
                </SectionTitle>
                <span style={{ fontSize: "0.8rem", color: "#64748b", marginTop: -6 }}>
                  Faça estas 3 perguntas no final da chamada para demonstrar maturidade e interesse estratégico.
                </span>

                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
                  <CalloutBox $color="#2563eb" $bg="#f8fafc">
                    <strong style={{ color: "#1e3a8a" }}>1. Sobre Arquitetura & Processos do Time:</strong>
                    <br />
                    "{smartQuestions.architectureAndProcesses}"
                  </CalloutBox>

                  <CalloutBox $color="#059669" $bg="#f8fafc">
                    <strong style={{ color: "#064e3b" }}>2. Sobre Critérios de Sucesso nos Primeiros 90 Dias:</strong>
                    <br />
                    "{smartQuestions.first90DaysSuccessCriteria}"
                  </CalloutBox>

                  <CalloutBox $color="#7c3aed" $bg="#f8fafc">
                    <strong style={{ color: "#4c1d95" }}>3. Sobre Visão de Crescimento & Autonomia:</strong>
                    <br />
                    "{smartQuestions.teamAutonomyAndGrowth}"
                  </CalloutBox>
                </div>
              </CardBox>
            </>
          )}

          {/* TAB 6: SIMULADOR INTERATIVO DE ENTREVISTA COM IA */}
          {activeTab === "simulador" && (
            <SimCard>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
                <div>
                  <SectionTitle style={{ color: "#1d4ed8" }}>
                    <Zap size={18} color="#2563eb" />
                    Simulador Interativo de Entrevista com IA
                  </SectionTitle>
                  <p style={{ margin: "4px 0 0 0", fontSize: "0.82rem", color: "#64748b" }}>
                    Treine suas respostas para as perguntas reais desta vaga. A IA analisa sua desenvoltura, aderência técnica e fornece o modelo ideal sênior.
                  </p>
                </div>

                <div style={{ display: "flex", gap: 8 }}>
                  <SimButton
                    type="button"
                    $variant="outline"
                    onClick={handleShuffleQuestion}
                    title="Sortear outra pergunta da vaga"
                  >
                    <Shuffle size={14} />
                    Sortear Pergunta ({allAvailableQuestions.length})
                  </SimButton>
                </div>
              </div>

              {/* Seletor de Pergunta */}
              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569", display: "block", marginBottom: 6 }}>
                  Escolha uma pergunta para simular:
                </label>
                <select
                  value={selectedQuestionIndex}
                  onChange={(e) => {
                    setSelectedQuestionIndex(Number(e.target.value));
                    setSimFeedback(null);
                    setShowGoldenTip(false);
                  }}
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: 6,
                    border: "1px solid #cbd5e1",
                    fontSize: "0.86rem",
                    color: "#1e293b",
                    background: "#ffffff",
                    outline: "none"
                  }}
                >
                  {allAvailableQuestions.map((q, idx) => (
                    <option key={idx} value={idx}>
                      [{q.category}] {q.question}
                    </option>
                  ))}
                </select>
              </div>

              {/* Caixa da Pergunta Atual */}
              <SimQuestionBox>
                <div className="label">
                  <Award size={14} /> Pergunta Selecionada: {currentSimQuestion.category}
                </div>
                <div className="question-text">
                  "{currentSimQuestion.question}"
                </div>

                {currentSimQuestion.idealAnswer && (
                  <div style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      onClick={() => setShowGoldenTip((prev) => !prev)}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "#2563eb",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: 0
                      }}
                    >
                      <HelpCircle size={13} />
                      {showGoldenTip ? "Ocultar o que o avaliador espera" : "👁️ Ver o que o avaliador espera ouvir nesta pergunta"}
                    </button>
                    {showGoldenTip && (
                      <p style={{ margin: "8px 0 0 0", fontSize: "0.82rem", color: "#334155", background: "rgba(255,255,255,0.8)", padding: "10px 12px", borderRadius: 6, border: "1px solid #bfdbfe", lineHeight: 1.5 }}>
                        <strong>Diretriz esperada:</strong> {currentSimQuestion.idealAnswer}
                      </p>
                    )}
                  </div>
                )}
              </SimQuestionBox>

              {/* Campo para o Candidato Digitar a Resposta */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    Sua Resposta (Como você falaria na entrevista):
                  </label>
                  <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                    {simAnswer.trim() ? `${simAnswer.trim().split(/\s+/).length} palavras` : "0 palavras"}
                  </span>
                </div>
                <SimTextarea
                  placeholder="Ex: No meu histórico na Brasfort e Truly Informática, quando me deparei com essa situação, primeiro atuei na contenção do incidente e mapeamento da causa-raiz. Alinhei com a equipe o cumprimento do SLA..."
                  value={simAnswer}
                  onChange={(e) => setSimAnswer(e.target.value)}
                  disabled={isEvaluating}
                />
              </div>

              {/* Barra de Ações */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <SimButton
                  type="button"
                  $variant="outline"
                  onClick={() => {
                    setSimAnswer("");
                    setSimFeedback(null);
                  }}
                  disabled={isEvaluating || (!simAnswer && !simFeedback)}
                >
                  <RotateCcw size={14} />
                  Limpar Resposta
                </SimButton>

                <SimButton
                  type="button"
                  $variant="primary"
                  onClick={handleEvaluateAnswer}
                  disabled={isEvaluating || !simAnswer.trim()}
                >
                  {isEvaluating ? (
                    <>
                      <Sparkles size={16} />
                      Avaliando com IA...
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      🚀 Avaliar Minha Resposta com IA
                    </>
                  )}
                </SimButton>
              </div>

              {/* Painel de Feedback da IA */}
              {simFeedback && (
                <div
                  style={{
                    marginTop: 10,
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: 10,
                    padding: 18,
                    display: "flex",
                    flexDirection: "column",
                    gap: 14
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <ScoreBadge $score={simFeedback.score}>
                        <Award size={16} />
                        Nota: {simFeedback.score}/100
                      </ScoreBadge>
                      <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#1e293b" }}>
                        Veredito: {simFeedback.verdict}
                      </span>
                    </div>
                    <span style={{ fontSize: "0.75rem", color: "#64748b" }}>
                      Avaliado via Gemini Flash
                    </span>
                  </div>

                  {/* Grid de Pontos Fortes e O que Melhorar */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
                    {/* Pontos Fortes */}
                    <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: 8, padding: 12 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#065f46", fontWeight: 700, fontSize: "0.82rem", marginBottom: 8 }}>
                        <CheckCircle2 size={16} />
                        Pontos Fortes Identificados:
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4, fontSize: "0.8rem", color: "#047857" }}>
                        {simFeedback.strengths.map((st, i) => (
                          <li key={i}>{st}</li>
                        ))}
                      </ul>
                    </div>

                    {/* Dicas de Melhoria */}
                    <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 8, padding: 12 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#92400e", fontWeight: 700, fontSize: "0.82rem", marginBottom: 8 }}>
                        <AlertTriangle size={16} />
                        O que Faltou / Dica de Ouro:
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4, fontSize: "0.8rem", color: "#b45309" }}>
                        {simFeedback.improvements.map((imp, i) => (
                          <li key={i}>{imp}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Refinamento Sênior */}
                  {simFeedback.seniorRefinement && (
                    <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8, padding: 14 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#1e40af", fontWeight: 700, fontSize: "0.83rem" }}>
                          <Sparkles size={15} />
                          Como Soar como um Especialista Sênior (Exemplo em 1ª Pessoa):
                        </div>
                        <CopyButton
                          type="button"
                          onClick={() => handleCopy("seniorRefinement", simFeedback.seniorRefinement)}
                        >
                          {copiedKey === "seniorRefinement" ? <Check size={12} color="#16a34a" /> : <Copy size={12} />}
                          {copiedKey === "seniorRefinement" ? "Copiado!" : "Copiar Resposta"}
                        </CopyButton>
                      </div>
                      <p style={{ margin: 0, fontSize: "0.84rem", color: "#1e3a8a", lineHeight: 1.55, fontStyle: "italic" }}>
                        "{simFeedback.seniorRefinement}"
                      </p>
                    </div>
                  )}
                </div>
              )}
            </SimCard>
          )}
        </ModalContentStl>
      </ModalCardStl>
    </OverlayStl>
  );
};
