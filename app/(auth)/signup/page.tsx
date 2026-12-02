import { redirect } from 'next/navigation'

// Public account creation is disabled. The only supported entry point is login.
export default function SignupPage(): never {
  redirect('/login')
}
