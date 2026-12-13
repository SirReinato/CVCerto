import { useRef, useState, type FormEvent } from "react";
import type { AuthenticationResult } from "@azure/msal-browser";
import styled from "styled-components";
import { Mail, Send, Paperclip } from "lucide-react";
import { sendGraphResume } from "../../infrastructure/mail/OutlookGraphMailService";
import type { ResumeData } from "../../domain/entities/Resume";
import { JobApplicationsRepository, type ApplicationItem } from "../../infrastructure/supabase/JobApplicationsRepository";
import { useToast } from "../../context/ToastContext";
import { renderResumePdf } from "../templates/renderResumePdf";
import { jobResumeTemplate } from "../templates/jobResumeTemplate";
import { resumePdfFilename } from "../../shared/utils/resumeName";
import type { ResumeTemplateType } from "../templates/ResumePDFTemplate";

interface EmailSenderModalProps {
  candidateName: string;
  masterProfile: ResumeData;
  availableApplications: ApplicationItem[];
  selectedApp?: ApplicationItem | null;
  template: ResumeTemplateType;
  onSent?: () => void;
}

const CardStl = styled.div`
  background-color: ${({ theme }) => theme.colors.surface};
  border-radius: 8px;
  padding: 24px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
  display: flex;
  flex-direction: column;
  gap: 16px;

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    margin: var(--mobile-gutter);
    padding: 14px;
    gap: 14px;
    button { white-space: normal; }
  }
`;

const FormGroupStl = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;

  label {
    font-size: 0.82rem;
    font-weight: 600;
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  input,
  select,
  textarea {
    padding: 10px 12px;
    border: 1px solid ${({ theme }) => theme.colors.border};
    border-radius: 6px;
    font-size: 0.88rem;
    outline: none;
    font-family: inherit;

    &:focus {
      border-color: ${({ theme }) => theme.colors.primary};
    }
  }

  textarea {
    min-height: 120px;
    resize: vertical;
  }
`;

const SubmitButtonStl = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background-color: ${({ theme }) => theme.buttons.primary.background};
  color: ${({ theme }) => theme.buttons.primary.color};
  padding: 12px 24px;
  border-radius: 6px;
  font-weight: 600;
  font-size: 0.95rem;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
  width: fit-content;

  &:hover {
    background-color: ${({ theme }) => theme.buttons.primary.hoverBackground};
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  @media (max-width: ${({ theme }) => theme.breakpoints.tablet}) {
    width: 100%;
    justify-content: center;
  }
`;

const AttachmentBadgeStl = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background-color: ${({ theme }) => theme.colors.surfaceAlt};
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 0.82rem;
  font-weight: 600;
  width: 100%;
  border: 1px dashed ${({ theme }) => theme.colors.border};
`;

function defaultMessage(candidateName: string, app?: ApplicationItem | null) {
  return app?.cover_letter?.trim() ||
    `Olá,\n\nCompartilho meu currículo para avaliação. Fico à disposição para conversar.\n\nAtenciosamente,\n${candidateName}`;
}

function subjectFor(app?: ApplicationItem | null) {
  return app?.jobs?.title ? `Candidatura: ${app.jobs.title}` : "Candidatura";
}

async function encodePdf(blob: Blob) {
  if (blob.size === 0 || blob.size >= 3_000_000) {
    throw new Error("O PDF precisa ter menos de 3 MB para envio pelo Outlook.");
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunks: string[] = [];
  for (let start = 0; start < bytes.length; start += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(start, start + 8192)));
  }
  return btoa(chunks.join(""));
}

export function EmailSenderModal({
  candidateName, masterProfile, availableApplications, selectedApp, template, onSent,
}: EmailSenderModalProps) {
  const { showSuccess, showError } = useToast();
  const clientId = import.meta.env.VITE_MICROSOFT_CLIENT_ID?.trim();
  const busy = useRef(false);
  const [isBusy, setIsBusy] = useState(false);
  const [outlook, setOutlook] = useState<AuthenticationResult | null>(null);
  const [attachment, setAttachment] = useState(selectedApp?.id ?? "master");
  const [toEmail, setToEmail] = useState("");
  const [subject, setSubject] = useState(subjectFor(selectedApp));
  const [body, setBody] = useState(defaultMessage(candidateName, selectedApp));
  const applications = selectedApp
    ? [selectedApp, ...availableApplications.filter((app) => app.id !== selectedApp.id)]
    : availableApplications;
  const selected = applications.find((app) => app.id === attachment);
  const deliveryTemplate = jobResumeTemplate((selected ?? selectedApp)?.jobs?.title, template);
  const attachmentLabel = attachment === "master" ? "Perfil Mestre" : selected?.jobs?.title ?? "Candidatura";

  async function connect() {
    if (!clientId || busy.current) return;
    busy.current = true;
    setIsBusy(true);
    setOutlook(null);
    try {
      const { PublicClientApplication } = await import("@azure/msal-browser");
      const client = new PublicClientApplication({
        auth: {
          clientId,
          authority: "https://login.microsoftonline.com/common",
          redirectUri: new URL("/outlook-redirect.html", window.location.origin).href,
        },
        cache: { cacheLocation: "memoryStorage" },
      });
      await client.initialize();
      const result = await client.loginPopup({
        scopes: ["https://graph.microsoft.com/Mail.Send"],
        prompt: "select_account",
      });
      if (!result.accessToken) throw new Error();
      setOutlook(result);
    } catch {
      showError("Não foi possível conectar o Outlook. Confira a permissão de envio e tente novamente.");
    } finally {
      busy.current = false;
      setIsBusy(false);
    }
  }

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !outlook || !toEmail.trim() || !subject.trim() || !body.trim()) return;
    if (!outlook.expiresOn || outlook.expiresOn.getTime() <= Date.now()) {
      setOutlook(null);
      showError("A conexão com o Outlook expirou. Conecte a conta novamente.");
      return;
    }
    busy.current = true;
    setIsBusy(true);
    try {
      const resume = attachment === "master"
        ? masterProfile
        : selected && await JobApplicationsRepository.getApplicationResume(selected);
      if (!resume) throw new Error("Esta candidatura não tem uma versão de currículo disponível.");
      const blob = await renderResumePdf(resume, deliveryTemplate);
      const pdfBase64 = await encodePdf(blob);
      await sendGraphResume(outlook.accessToken, {
        toEmail: toEmail.trim(),
        subject: subject.trim(),
        body,
        fileName: resumePdfFilename(resume.personalInfo.fullName),
        pdfBase64,
      });
      showSuccess("O Outlook aceitou o e-mail para processamento.", "Candidatura por e-mail");
      onSent?.();
    } catch (error) {
      showError(error instanceof Error ? error.message : "Não foi possível preparar o envio.");
    } finally {
      busy.current = false;
      setIsBusy(false);
    }
  }

  return (
    <CardStl>
      <h2><Mail size={22} /> Candidatura pelo Outlook</h2>
      {clientId ? (
        <button type="button" onClick={connect} disabled={isBusy}>
          {outlook ? "Trocar conta Outlook" : "Conectar Outlook"}
        </button>
      ) : <p>O envio pelo Outlook precisa ser configurado pelo administrador.</p>}
      {outlook && <p>Conta remetente: {outlook.account?.username}</p>}
      <form onSubmit={handleSend} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <FormGroupStl>
          <label htmlFor="email-resume">Currículo a anexar</label>
          <select id="email-resume" value={attachment} disabled={isBusy} onChange={(event) => {
            const next = applications.find((app) => app.id === event.target.value);
            setAttachment(event.target.value);
            setSubject(subjectFor(next ?? selectedApp));
            setBody(defaultMessage(candidateName, next ?? selectedApp));
          }}>
            <option value="master">Perfil Mestre</option>
            {applications.map((app) => (
              <option key={app.id} value={app.id}>{app.jobs?.title ?? "Candidatura"} · {app.jobs?.companies?.name ?? "Empresa"}</option>
            ))}
          </select>
        </FormGroupStl>
        <AttachmentBadgeStl>
          <Paperclip size={16} /> {attachmentLabel} · PDF
          {deliveryTemplate === "dev" && <span>Layout Dev</span>}
        </AttachmentBadgeStl>
        <FormGroupStl>
          <label htmlFor="email-recipient">Destinatário indicado na vaga</label>
          <input id="email-recipient" type="email" value={toEmail} disabled={isBusy} onChange={(event) => setToEmail(event.target.value)} required />
        </FormGroupStl>
        <FormGroupStl>
          <label htmlFor="email-subject">Assunto</label>
          <input id="email-subject" value={subject} disabled={isBusy} onChange={(event) => setSubject(event.target.value)} required />
        </FormGroupStl>
        <FormGroupStl>
          <label htmlFor="email-message">Mensagem</label>
          <textarea id="email-message" value={body} disabled={isBusy} onChange={(event) => setBody(event.target.value)} rows={5} required />
        </FormGroupStl>
        <SubmitButtonStl type="submit" disabled={isBusy || !outlook}>
          <Send size={16} /> Enviar candidatura com anexo
        </SubmitButtonStl>
      </form>
    </CardStl>
  );
}
