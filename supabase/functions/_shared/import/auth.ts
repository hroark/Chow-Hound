export type ImportActor = {
  is_admin: boolean
  is_active: boolean
} | null

export function canImportRecipes(actor: ImportActor): boolean {
  return Boolean(actor?.is_active && actor.is_admin)
}

export function assertCanImportRecipes(actor: ImportActor): void {
  if (!canImportRecipes(actor)) {
    throw new Error('Recipe Keeper import is limited to the admin login.')
  }
}
