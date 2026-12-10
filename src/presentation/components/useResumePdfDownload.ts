import { useRef, useState } from "react";
import { useToast } from "../../context/ToastContext";
import type { ResumeData } from "../../domain/entities/Resume";
import type { ResumeTemplateType } from "../templates/ResumePDFTemplate";

import { renderResumePdf } from "../templates/renderResumePdf";
import { resumePdfFilename } from "../../shared/utils/resumeName";

export function useResumePdfDownload() {
  const { showError } = useToast();
  const running = useRef(false);
  const [isGenerating, setIsGenerating] = useState(false);

  async function download(loadResume: () => ResumeData | Promise<ResumeData>, template?: ResumeTemplateType) {
    if (running.current) return;
    running.current = true;
    setIsGenerating(true);
    try {
      const resume = await loadResume();
      const blob = await renderResumePdf(resume, template);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = resumePdfFilename(resume.personalInfo.fullName);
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
