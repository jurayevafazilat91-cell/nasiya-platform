// The keyboard must not suggest, correct or learn the cabinet's code (D-053).
export const SECRET = { secureTextEntry: true, autoCapitalize: "none", autoCorrect: false, spellCheck: false, autoComplete: "off", textContentType: "none", importantForAutofill: "no" } as const;
