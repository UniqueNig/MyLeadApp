import type { EmailDraftDocument } from "@/models/EmailDraft";

export type EmailDraftDTO = {
  _id: string;
  leadId: string;
  sequenceStep: number;
  version: number;
  subject: string;
  body: string;
  personalizationNote: string;
  findingKey: string;
  model: string;
  status: EmailDraftDocument["status"];
  editedByOwner: boolean;
  generatedAt: string;
  createdAt: string;
  updatedAt: string;
};

export function serializeEmailDraft(draft: EmailDraftDocument): EmailDraftDTO {
  return {
    _id: draft._id.toString(),
    leadId: draft.leadId.toString(),
    sequenceStep: draft.sequenceStep,
    version: draft.version,
    subject: draft.subject,
    body: draft.body,
    personalizationNote: draft.personalizationNote,
    findingKey: draft.findingKey ?? "",
    model: draft.model,
    status: draft.status,
    editedByOwner: draft.editedByOwner,
    generatedAt: draft.generatedAt.toISOString(),
    createdAt: draft.createdAt.toISOString(),
    updatedAt: draft.updatedAt.toISOString(),
  };
}
