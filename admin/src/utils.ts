export function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.';
}
