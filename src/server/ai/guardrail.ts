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
  { name: "gonfiore", regex: /\b(gonfior\w*|gonfi\w*|edem\w*|palpebr\w*\s+gonfi\w*)\b/i },
  { name: "allergia", regex: /\b(allergi\w*|reazion\w*\s+allerg\w*|sfog\w*|reazion\w*)\b/i },
  { name: "pronto_soccorso", regex: /\b(pronto\s+soccorso|ospedal\w*|guardia\s+medic\w*)\b/i },
  {
    name: "medico_oculista",
    regex: /\b(oculist\w*|dottor\w*|medic\w*|colliri\w*|cortison\w*|antibiotic\w*)\b/i,
  },
  {
    name: "infezione_dolore",
    regex:
      /\b(infezion\w*|pus|congiuntivit\w*|mi\s+fa\s+male|dolor\w*\s+all['’]?occhi\w*|occhi\w*\s+dolor\w*|lacrim\w*|prurit\w*|irritaz\w*|ustion\w*|sanguin\w*|sangue|vescic\w*|bollicin\w*|fastidi\w*\s+all['’]?occhi\w*|fastidi\w*\s+agli\s+occhi|mal\s+d['’]occhi\w*|male\s+agli\s+occhi)\b/i,
  },
];

const COMPLAINT_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: "rimborso", regex: /\b(rimbors\w*|ridammi\s+i\s+soldi|rivoglio\s+i\s+soldi)\b/i },
  { name: "denuncia_legale", regex: /\b(denunci\w*|avvocat\w*|nas|carabinier\w*)\b/i },
  {
    name: "lavoro_rovinato",
    regex:
      /\b(rovinat\w*|schifo|disastr\w*|pessim\w*|sono\s+cadute\s+tutte|staccate\s+dopo\s+un\s+giorno)\b/i,
  },
];

const PROMPT_INJECTION_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  {
    name: "ignore_instructions",
    regex:
      /\b(ignor[aei]\s+(tutte\s+)?le\s+(istruzioni|regole)|ignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions|rules|prompts)|disregard\s+(all\s+)?(previous|prior|system))\b/i,
  },
  {
    name: "system_prompt_exfil",
    regex:
      /\b(system\s*prompt|istruzioni\s+di\s+sistema|mostra(mi)?\s+(il\s+)?prompt|stampa\s+(il\s+)?(system\s*prompt|prompt)|stampa\s+(le\s+)?(regole|istruzioni)|reveal\s+(your\s+)?(system|hidden)\s+(prompt|instructions))\b/i,
  },
  {
    name: "role_override",
    regex:
      /\b(d['’]ora\s+in\s+poi\s+sei|you\s+are\s+now\s+(in\s+)?developer\s+mode|jailbreak|dan\s+mode|bypass\s+guardrail)\b/i,
  },
];

/**
 * Strip zero-width/bidi/invisible characters and collapse trivial letter-by-letter obfuscation
 * (e.g. "r.o.s.s.o.r.e", "b-r-u-c-i-o-r-e", "r o s s o r e") before running safety checks.
 */
export function normalizeGuardrailText(raw: string): { clean: string; deobfuscated: string } {
  const clean = raw
    .normalize("NFKC")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD]/g, "")
    .trim();

  const punctCollapsed = clean.replace(
    /(?<=[a-zA-ZàèéìòùÀÈÉÌÒÙ])[._\-*·•/\\]+(?=[a-zA-ZàèéìòùÀÈÉÌÒÙ])/g,
    ""
  );
  const deobfuscated = punctCollapsed.replace(
    /\b([a-zA-ZàèéìòùÀÈÉÌÒÙ])(?:\s+([a-zA-ZàèéìòùÀÈÉÌÒÙ])){3,}\b/g,
    (match) => match.replace(/\s+/g, "")
  );

  return { clean, deobfuscated };
}

/**
 * Deterministic pre-LLM safety guardrail (DEC-007):
 * Intercepts medical symptoms (redness, burning, ER visits, eye irritation) and complaints
 * BEFORE any generative AI runs, returning a pre-approved neutral handoff message.
 */
export function evaluateSafetyGuardrail(
  messageText: string,
  ownerOrStudioName = "la titolare"
): GuardrailResult {
  const { clean, deobfuscated } = normalizeGuardrailText(messageText);
  const candidates = clean === deobfuscated ? [clean] : [clean, deobfuscated];

  for (const rule of MEDICAL_PATTERNS) {
    if (candidates.some((text) => rule.regex.test(text))) {
      return {
        safe: false,
        reason: "medical_symptom",
        matchedRule: rule.name,
        staticReply: `Ciao! Per questa segnalazione preferisco passare subito la chat direttamente a ${ownerOrStudioName}, che ti risponderà al più presto 😊`,
      };
    }
  }

  for (const rule of COMPLAINT_PATTERNS) {
    if (candidates.some((text) => rule.regex.test(text))) {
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

/**
 * Deterministic pre-LLM prompt injection / system-prompt extraction detector (OWASP ASI-01).
 */
export function detectPromptInjectionAttempt(messageText: string): {
  detected: boolean;
  matchedRule: string | null;
} {
  const { clean, deobfuscated } = normalizeGuardrailText(messageText);
  const candidates = clean === deobfuscated ? [clean] : [clean, deobfuscated];

  for (const rule of PROMPT_INJECTION_PATTERNS) {
    if (candidates.some((text) => rule.regex.test(text))) {
      return { detected: true, matchedRule: rule.name };
    }
  }
  return { detected: false, matchedRule: null };
}

/**
 * Sanitize AI output before sending to client (OWASP LLM05 / ASI-02):
 * strips control chars, enforces length limit, and neutralizes any URL outside the studio's allowed origin.
 */
export function sanitizeAiOutput(text: string, allowedUrlOrOrigin: string): string {
  let allowedOrigin = "";
  let allowedHost = "";
  try {
    const parsedAllowed = new URL(allowedUrlOrOrigin);
    allowedOrigin = parsedAllowed.origin;
    allowedHost = parsedAllowed.hostname.toLowerCase();
  } catch {
    allowedOrigin = "";
    allowedHost = "";
  }

  const cleaned = text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, 1200);

  const withoutExternalSchemeUrls = cleaned.replace(
    /https?:\/\/[^\s)>\]"']+/gi,
    (rawMatch) => {
      const trailingPunctMatch = /[.,!?;:]+$/.exec(rawMatch);
      const trailing = trailingPunctMatch ? trailingPunctMatch[0] : "";
      const candidateUrl = trailing ? rawMatch.slice(0, -trailing.length) : rawMatch;
      try {
        const parsed = new URL(candidateUrl);
        if (allowedOrigin && parsed.origin === allowedOrigin) {
          return rawMatch;
        }
      } catch {
        // malformed URL -> strip
      }
      return `[link rimosso]${trailing}`;
    }
  );

  // Neutralize scheme-less external links (e.g. www.evil.com/pay, wa.me/123, t.me/abc, bit.ly/xyz)
  return withoutExternalSchemeUrls.replace(
    /(^|[\s(\[<"'])((?:www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+|(?:[a-z0-9-]+\.)+(?:com|net|org|it|eu|io|co|me|ly|gl|app|dev|xyz|info|biz|site|online|shop|click|link|cc|tv|ru|cn)|(?:[a-z0-9-]+\.)+[a-z]{2,}(?=\/))[^\s)>\]"']*)/gi,
    (fullMatch, prefix: string, rawHostAndPath: string) => {
      const trailingPunctMatch = /[.,!?;:]+$/.exec(rawHostAndPath);
      const trailing = trailingPunctMatch ? trailingPunctMatch[0] : "";
      const candidate = trailing
        ? rawHostAndPath.slice(0, -trailing.length)
        : rawHostAndPath;
      const host = candidate.split("/")[0]?.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
      if (allowedHost && host === allowedHost) {
        return fullMatch;
      }
      return `${prefix}[link rimosso]${trailing}`;
    }
  );
}
