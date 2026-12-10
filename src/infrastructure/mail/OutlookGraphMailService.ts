interface SendMailParams {
  toEmail: string;
  subject: string;
  body: string;
  pdfBase64: string;
  fileName: string;
}

export async function sendGraphResume(token: string, params: SendMailParams, request = fetch) {
  let response: Response;
  try {
    response = await request("https://graph.microsoft.com/v1.0/me/sendMail", {
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        message: {
          subject: params.subject,
          body: { contentType: "Text", content: params.body },
          toRecipients: [{ emailAddress: { address: params.toEmail } }],
          attachments: [{
            "@odata.type": "#microsoft.graph.fileAttachment",
            name: params.fileName,
            contentType: "application/pdf",
            contentBytes: params.pdfBase64,
          }],
        },
      }),
    });
  } catch {
    throw new Error("O aceite não pôde ser verificado. Confira os Itens Enviados do Outlook antes de tentar novamente.");
  }

  if (response.status === 202) return;
  if (response.status === 401 || response.status === 403) {
    throw new Error("O Outlook recusou a autorização. Conecte a conta novamente e confirme a permissão de envio.");
  }
  if (response.status === 429) throw new Error("O Outlook limitou os envios. Aguarde antes de tentar novamente.");
  if (response.status >= 500 || response.status === 408 || response.ok) {
    throw new Error("O aceite não pôde ser verificado. Confira os Itens Enviados do Outlook antes de tentar novamente.");
  }
  throw new Error(`O Outlook recusou o envio (HTTP ${response.status}).`);
}
