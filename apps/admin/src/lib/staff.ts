/** Staff sign in with a username. Supabase needs an email, so a username is stored as <username>@staff.phonestore.invalid (see the manage-staff function). */
export const STAFF_DOMAIN = 'staff.phonestore.invalid'
export const loginEmail = (input: string) => {
  const v = input.trim()
  return v.includes('@') ? v : `${v.toLowerCase()}@${STAFF_DOMAIN}`
}
export const displayLogin = (email: string | null) => (email && email.endsWith('@' + STAFF_DOMAIN) ? email.slice(0, -STAFF_DOMAIN.length - 1) : email)
