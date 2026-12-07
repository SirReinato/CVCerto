import { createElement, useRef, useState } from "react";
import { useToast } from "../../context/ToastContext";
import type { ResumeData } from "../../domain/entities/Resume";
import type { ResumeTemplateType } from "../templates/ResumePDFTemplate";

export function useResumePdfDownload() {
  const { showError } = useToast();
  const running = useRef(false);
  const [isGenerating, setIsGenerating] = useState(false);

  async function download(loadResume: () => ResumeData | Promise<ResumeData>, filename: (resume: ResumeData) => string, template?: ResumeTemplateType) {
    if (running.current) return;
    running.current = true;
    setIsGenerating(true);
    try {
      const [resume, { pdf }, { ResumePDFTemplate }] = await Promise.all([
        loadResume(), import("@react-pdf/renderer"), import("../templates/ResumePDFTemplate"),
      ]);
      const documentElement = createElement(ResumePDFTemplate, { data: resume, template });
      const blob = await pdf(documentElement as Parameters<typeof pdf>[0]).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename(resume);
      document.body.appendChild(link);
      try {
        link.click();
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      showError("Não foi possível gerar o PDF. Tente novamente.", "Erro de exportação");
    } finally {
      running.current = false;
      setIsGenerating(false);
    }
  }
  return { download, isGenerating };
}
