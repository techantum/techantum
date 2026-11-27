import { redirect } from 'next/navigation';

/** Saved estimates are not edited in place — duplicate into the calculator instead. */
export default async function EditEstimateRedirectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/admin/cost-center/calculator?from=${id}`);
}
