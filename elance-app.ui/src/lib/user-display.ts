/**
 * Resolves the display name (Nom et prénom) of an operator for printed documents
 * such as the Bordereau d'envoi / Remise de caisse.
 *
 * Strictly avoids displaying email addresses as the primary operator identity.
 */
export function resolveOperatorDisplayName(
  user?: { fullname?: string | null; email?: string | null } | null,
  overrideFullName?: string | null
): string {
  const fromOverride = overrideFullName?.trim();
  if (fromOverride && !fromOverride.includes('@')) {
    return fromOverride;
  }

  const fromUser = user?.fullname?.trim();
  if (fromUser && !fromUser.includes('@')) {
    return fromUser;
  }

  return 'Utilisateur';
}
