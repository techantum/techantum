import { redirect } from 'next/navigation';

/** Estimates are created only via Cost Calculator. */
export default function NewEstimateRedirectPage() {
  redirect('/admin/cost-center/calculator');
}
