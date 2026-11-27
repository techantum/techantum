export function canAccessClient(input: {
  isSuperAdmin: boolean;
  userId: string;
  assignedManagerId?: string | null;
  isMember: boolean;
}) {
  if (input.isSuperAdmin) return true;
  if (input.assignedManagerId && input.assignedManagerId === input.userId) return true;
  return input.isMember;
}
