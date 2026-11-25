export type GuardrailResult =
  | { safe: true }
  | {
      safe: false;
      reason: "medical_symptom" | "complaint";
      matchedRule: string;
      staticReply: string;
    };

const MEDICAL_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: "rossore", regex: /\b(rossor\w*|ross[ie]|arrossat\w*)\b/i },
  { name: "bruciore", regex: /\b(brucior\w*|brucia\w*|pizzic\w*)\b/i },
  { name: "gonfiore", regex: /\b(gonfior\w*|gonfi\w*|edem\w*)\b/i },
  { name: "allergia", regex: /\b(allergi\w*|reazione\s+allerg\w*|sfog\w*)\b/i },
  { name: "pronto_soccorso", regex: /\b(pronto\s+soccorso|ospedal\w*|guardia\s+medic\w*)\b/i },
  { name: "medico_oculista", regex: /\b(oculist\w*|dottor\w*|medic\w*|colliri\w*|cortison\w*|antibiotic\w*)\b/i },
  { name: "infezione_dolore", regex: /\b(infezion\w*|pus|congiuntivit\w*|mi\s+fa\s+male|dolor\w*\s+all['’]?occhi\w*|occhi\w*\s+dolor\w*|lacrim\w*)\b/i },
];

const COMPLAINT_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: "rimborso", regex: /\b(rimbors\w*|ridammi\s+i\s+soldi|rivoglio\s+i\s+soldi)\b/i },
  { name: "denuncia_legale", regex: /\b(denunci\w*|avvocat\w*|nas|carabinier\w*)\b/i },
  { name: "lavoro_rovinato", regex: /\b(rovinat\w*|schifo|disastr\w*|pessim\w*|sono\s+cadute\s+tutte|staccate\s+dopo\s+un\s+giorno)\b/i },
];

/**
 * Deterministic pre-LLM safety guardrail (DEC-007):
 * Intercepts medical symptoms (redness, burning, ER visits, eye irritation) and complaints
 * BEFORE any generative AI runs, returning a pre-approved neutral handoff message.
 */
export function evaluateSafetyGuardrail(
  messageText: string,
  ownerOrStudioName = "la titolare"
): GuardrailResult {
  const normalized = messageText.normalize("NFC").trim();

  for (const rule of MEDICAL_PATTERNS) {
    if (rule.regex.test(normalized)) {
      return {
        safe: false,
        reason: "medical_symptom",
        matchedRule: rule.name,
        staticReply: `Ciao! Per questa segnalazione preferisco passare subito la chat direttamente a ${ownerOrStudioName}, che ti risponderà al più presto 😊`,
      };
    }
  }

  for (const rule of COMPLAINT_PATTERNS) {
    if (rule.regex.test(normalized)) {
      return {
        safe: false,
        reason: "complaint",
        matchedRule: rule.name,
        staticReply: `Ciao! Ho inoltrato subito il tuo messaggio a ${ownerOrStudioName}, così ti risponde direttamente di persona appena possibile 😊`,
      };
    }
  }

  return { safe: true };
}
