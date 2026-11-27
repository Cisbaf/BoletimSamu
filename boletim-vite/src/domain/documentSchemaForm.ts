import { z } from "zod";
import { isValidCPF } from "./valid";
import { todayISODate } from "../utils/dates";

/* =========================
 * Constantes (UI + Schema)
 * ========================= */

export const CITIES = [
  "BELFORD ROXO",
  "DUQUE DE CAXIAS",
  "ITAGUAÍ",
  "JAPERI",
  "MAGE",
  "MESQUITA",
  "NILÓPOLIS",
  "NOVA IGUAÇU",
  "PARACAMBI",
  "QUEIMADOS",
  "SAO JOAO DE MERITI",
  "SEROPÉDICA",
] as const;

export const PURPOSES = [
  "OBITO",
  "DPVAT",
  "INSS",
  "SEGURO",
  "INVENTARIO",
  "ACAO JUDICIAL",
  "OUTROS",
] as const;

export const APPLICANT_TYPES = [
  "PATIENT",
  "REPRESENTATIVE",
] as const;

export const RELATIONSHIP_DEGREES = [
  "FAMILY",
  "SPOUSE",
  "ATTORNEY",
] as const;

export const ATTENDANCE_LOCATIONS = [
  "RES",
  "PUB",
  "OTH",
] as const;

export const DOCUMENT_TYPES = [
  "PATIENT_ID",
  "APPLICANT_ID",
  "MARRIAGE_CERTIFICATE",
  "POWER_OF_ATTORNEY",
  "DEATH_CERTIFICATE",
  "KINSHIP_PROOF",
] as const;

/**
 * Limites de caracteres, espelhando os max_length dos models do Django
 * (applicant, incident, document_request). Chave = caminho do campo no formulário.
 * Se mudar um limite lá, mude aqui: sem isso o erro só aparece no envio final.
 */
export const FIELD_MAX = {
  "other_purpose": 255,
  "applicant.full_name": 255,
  "applicant.email": 254,
  "applicant.address": 500,
  "incident.patient_name": 150,
  "incident.neighborhood": 100,
  "incident.address": 200,
  "incident.reason": 50,
  "incident.other_location_description": 100,
  "incident.occurrence_number": 30,
  "incident.notes": 150,
} as const;

export const RECTIFICATION_REASON_MAX = 500;

const maxMsg = (limit: number) => `Máximo de ${limit} caracteres`;

export const ApplicantSchema = z
  .object({
    applicant_type: z.enum(APPLICANT_TYPES, "Selecione uma das opções!"),
    relationship_degree: z.enum(RELATIONSHIP_DEGREES, "Grau de parentesco é obrigatório para representante").optional(),
    full_name: z.string().min(6, "Nome muito curto!").max(FIELD_MAX["applicant.full_name"], maxMsg(FIELD_MAX["applicant.full_name"])),
    cpf: z
      .string()
      .transform(v => v.replace(/\D/g, ""))
      .refine(isValidCPF, {
        message: "CPF inválido",
      }),
    rg: z
      .string()
      .transform((v) => v.replace(/[.\-]/g, ""))
      .pipe(z.string().regex(/^\d{7,9}$/, "RG deve conter entre 7 e 9 dígitos")),
    email: z.string().email("E-mail incorreto!").max(FIELD_MAX["applicant.email"], maxMsg(FIELD_MAX["applicant.email"])),
    address: z.string().nonempty("Preencha o endereço").max(FIELD_MAX["applicant.address"], maxMsg(FIELD_MAX["applicant.address"])),
    phone: z
      .string()
      .transform((v) => v.replace(/\D/g, ""))
      .pipe(
        z.string()
          .length(11, "Telefone deve ter DDD + 9 dígitos (11 no total)")
          .regex(/^\d{2}9\d{8}$/, "Celular inválido: use DDD + 9 + 8 dígitos")
      ),
  })
  .superRefine((data, ctx) => {
    // 🔴 PATIENT não pode ter relationship
    if (
      data.applicant_type === "PATIENT" &&
      data.relationship_degree
    ) {
      ctx.addIssue({
        path: ["relationship_degree"],
        message:
          "Grau de parentesco não deve ser informado quando o solicitante é o próprio paciente",
        code: z.ZodIssueCode.custom,
      });
    }

    // 🔴 REPRESENTATIVE precisa de relationship
    if (
      data.applicant_type === "REPRESENTATIVE" &&
      !data.relationship_degree
    ) {
      ctx.addIssue({
        path: ["relationship_degree"],
        message:
          "Grau de parentesco é obrigatório para representante",
        code: z.ZodIssueCode.custom,
      });
    }
  });
  
/** Data mais antiga aceita para uma ocorrência.
 *  Ocorrências anteriores estão em uma base antiga que, em geral, já não tem
 *  os dados. Também evita informar, por engano, a data de nascimento. */
export const MIN_INCIDENT_DATE = "2015-01-01";

/** Aviso exibido quando a data escolhida é anterior ao limite. */
export const MIN_INCIDENT_DATE_MESSAGE =
  "Só é possível solicitar ocorrências a partir de 01/01/2015. Registros anteriores estão em uma base antiga que, em geral, não possui mais os dados.";

/** Indica se uma data "YYYY-MM-DD" completa é anterior ao limite. */
export function isBeforeMinIncidentDate(value?: string | null): boolean {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && value < MIN_INCIDENT_DATE;
}

/** Valida uma data "YYYY-MM-DD" contra os limites da ocorrência.
 *  A comparação é feita como texto: o formato ISO já é ordenável. */
export const IncidentDateSchema = z
  .string()
  .nonempty("Preencha uma data")
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida")
  .refine((value) => value >= MIN_INCIDENT_DATE, "Só é possível solicitar ocorrências a partir de 01/01/2015")
  .refine((value) => value <= todayISODate(), "A data não pode ser futura");

export const IncidentSchema = z.object({
  date: IncidentDateSchema,
  time: z.string().nonempty("Preencha um horário"),
  patient_name: z.string().nonempty("Preencha o nome completo").max(FIELD_MAX["incident.patient_name"], maxMsg(FIELD_MAX["incident.patient_name"])),
  city: z.enum(CITIES, "Selecione um municipio valido"),
  neighborhood: z.string().nonempty("Preencha o bairro").max(FIELD_MAX["incident.neighborhood"], maxMsg(FIELD_MAX["incident.neighborhood"])),
  address: z.string().nonempty("Preencha o endereço").max(FIELD_MAX["incident.address"], maxMsg(FIELD_MAX["incident.address"])),
  reason: z.string().nonempty("Preencha o motivo").max(FIELD_MAX["incident.reason"], maxMsg(FIELD_MAX["incident.reason"])),
  attendance_location: z.enum(ATTENDANCE_LOCATIONS, "Selecione o local do atendimento"),
  other_location_description: z.string().max(FIELD_MAX["incident.other_location_description"], maxMsg(FIELD_MAX["incident.other_location_description"])).optional(),
  occurrence_number: z.string().max(FIELD_MAX["incident.occurrence_number"], maxMsg(FIELD_MAX["incident.occurrence_number"])).optional(),
  notes: z.string().max(FIELD_MAX["incident.notes"], maxMsg(FIELD_MAX["incident.notes"])).optional(),
}).superRefine((data, ctx) => {
  if (
    data.attendance_location === "OTH" &&
    !data.other_location_description
  ) {
    ctx.addIssue({
      path: ["other_location_description"],
      message: "Descrição do local é obrigatória",
      code: z.ZodIssueCode.custom,
    });
  }
});


export const REQUIRED_DOCUMENTS = {
  PATIENT: {
    default: ["PATIENT_ID"],
  },
  REPRESENTATIVE: {
    FAMILY: ["PATIENT_ID", "APPLICANT_ID"],
    SPOUSE: ["PATIENT_ID", "APPLICANT_ID", "MARRIAGE_CERTIFICATE"],
    ATTORNEY: ["PATIENT_ID", "APPLICANT_ID", "POWER_OF_ATTORNEY"],
  },
  PURPOSE: {
    OBITO: ["DEATH_CERTIFICATE"]
  }
} as const;

/** Fonte única de verdade para documentos obrigatórios.
 *  Usada tanto pelo superRefine do schema quanto pelo componente de anexos. */
export function getRequiredDocuments(
  applicantType?: string,
  relationship?: string,
  purpose?: string,
): RequiredDocument[] {
  let docs: RequiredDocument[] = [];

  if (applicantType === "PATIENT") {
    docs = [...REQUIRED_DOCUMENTS.PATIENT.default];
  } else if (applicantType === "REPRESENTATIVE" && relationship) {
    const key = relationship as keyof typeof REQUIRED_DOCUMENTS.REPRESENTATIVE;
    docs = [...REQUIRED_DOCUMENTS.REPRESENTATIVE[key]];
  }

  if (purpose === "OBITO" && !docs.includes("DEATH_CERTIFICATE")) {
    docs.push("DEATH_CERTIFICATE");
  }

  return docs;
}


export const DocumentsSchema = z
  .record(
    z.enum(DOCUMENT_TYPES),
    z.instanceof(File).optional()
  )
  .optional();
  
export const DocumentSchema = z.object({
  purpose: z.enum(PURPOSES, "Selecione uma opção!"),
  other_purpose: z.string().max(FIELD_MAX["other_purpose"], maxMsg(FIELD_MAX["other_purpose"])).optional(),
  applicant: ApplicantSchema,
  incident: IncidentSchema,
  documents: DocumentsSchema.optional(),
}).superRefine((data, ctx) => {
    if (data.purpose === "OUTROS" && !data.other_purpose?.trim()) {
      ctx.addIssue({
        path: ["other_purpose"],
        message: "Descreva a finalidade",
        code: z.ZodIssueCode.custom,
      });
    }

    const { applicant_type, relationship_degree } = data.applicant;
    const uploadedDocs = Object.keys(data.documents ?? {});

    const requiredDocs = getRequiredDocuments(applicant_type, relationship_degree, data.purpose);

    const missingDocs = requiredDocs.filter((doc) => !uploadedDocs.includes(doc));

    if (missingDocs.length) {
      missingDocs.forEach((doc) => {
        ctx.addIssue({
          path: ["documents", doc],
          message: "Documento obrigatório",
          code: z.ZodIssueCode.custom,
        });
      });
    }
  });


// labels

export const APPLICANT_TYPE_LABELS: Record<
  (typeof APPLICANT_TYPES)[number],
  string
> = {
  PATIENT: "Paciente",
  REPRESENTATIVE: "Representante",
};

export const RELATIONSHIP_DEGREE_LABELS: Record<
  (typeof RELATIONSHIP_DEGREES)[number],
  string
> = {
  FAMILY: "Familiar",
  SPOUSE: "Cônjuge",
  ATTORNEY: "Procurador",
};

export const LOCATION_LABELS: Record<(typeof ATTENDANCE_LOCATIONS)[number], string> = {
  RES: "Residência",
  PUB: "Local Público",
  OTH: "Outro",
};

export const PURPOSE_LABELS: Record<(typeof PURPOSES)[number], string> = {
  OBITO: "Óbito",
  DPVAT: "DPVAT",
  INSS: "INSS",
  SEGURO: "Seguro",
  INVENTARIO: "Inventário",
  "ACAO JUDICIAL": "Ação Judicial",
  OUTROS: "Outros",
};

export const DOCUMENT_LABELS: Record<(typeof DOCUMENT_TYPES)[number],
string> = {
  PATIENT_ID: "Documento de Identidade do Paciente",
  APPLICANT_ID: "Documento de Identidade do Solicitante",
  MARRIAGE_CERTIFICATE: "Certidão de Casamento ou União Estável",
  POWER_OF_ATTORNEY: "Procuração",
  DEATH_CERTIFICATE: "Certidão de Óbito",
  KINSHIP_PROOF: "Comprovante de Parentesco",
};

/** Explica o que deve ser enviado em cada campo, para reduzir uploads de arquivos incorretos. */
export const DOCUMENT_DESCRIPTIONS: Record<(typeof DOCUMENT_TYPES)[number],
string> = {
  PATIENT_ID: "RG, CNH ou outro documento oficial com foto do paciente atendido pelo SAMU.",
  APPLICANT_ID: "RG, CNH ou outro documento oficial com foto de quem está fazendo esta solicitação.",
  MARRIAGE_CERTIFICATE: "Certidão que comprove o vínculo conjugal ou de união estável com o paciente.",
  POWER_OF_ATTORNEY: "Procuração específica que autorize você a solicitar este documento em nome do paciente.",
  DEATH_CERTIFICATE: "Certidão de óbito do paciente, obrigatória quando a finalidade é Óbito.",
  KINSHIP_PROOF: "Documento que comprove o vínculo de parentesco com o paciente (ex.: certidão de nascimento).",
};

export type RequiredDocument =
  | "PATIENT_ID"
  | "APPLICANT_ID"
  | "MARRIAGE_CERTIFICATE"
  | "POWER_OF_ATTORNEY"
  | "DEATH_CERTIFICATE";


export type DocumentFormData = z.infer<typeof DocumentSchema>;
export type Applicant = z.infer<typeof ApplicantSchema>;
export type Incident = z.infer<typeof IncidentSchema>;
