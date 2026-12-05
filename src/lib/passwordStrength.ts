export type PasswordStrength = {
  score: number
  label: string
  checks: { label: string; passed: boolean }[]
}

export function evaluatePassword(pw: string): PasswordStrength {
  const checks = [
    { label: 'At least 8 characters', passed: pw.length >= 8 },
    { label: 'Uppercase letter', passed: /[A-Z]/.test(pw) },
    { label: 'Lowercase letter', passed: /[a-z]/.test(pw) },
    { label: 'Number', passed: /\d/.test(pw) },
    { label: 'Special character', passed: /[^A-Za-z0-9]/.test(pw) },
  ]
  const score = checks.filter((c) => c.passed).length
  const label = score <= 1 ? 'Weak' : score <= 3 ? 'Medium' : 'Strong'
  return { score, label, checks }
}
