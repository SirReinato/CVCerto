import { createElement } from "react";
import type { ResumeData } from "../../domain/entities/Resume";
import type { ResumeTemplateType } from "./ResumePDFTemplate";

export async function renderResumePdf(data: ResumeData, template?: ResumeTemplateType) {
  const [{ pdf }, { ResumePDFTemplate }] = await Promise.all([
    import("@react-pdf/renderer"), import("./ResumePDFTemplate"),
  ]);
  const documentElement = createElement(ResumePDFTemplate, { data, template });
  return pdf(documentElement as Parameters<typeof pdf>[0]).toBlob();
}
