// Read the submitted native controls, not potentially stale Vue refs after browser autofill.
export function readLoginCredentials(form: FormData): { email: string; password: string } | null {
  const email = form.get('email')
  const password = form.get('password')
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) return null
  return { email: email.trim(), password }
}
