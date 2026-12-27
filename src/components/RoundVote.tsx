import { PotDinners } from './PotDinners.tsx'
import type { RoundBundle } from '../lib/round.ts'

export function RoundVote({
  bundle,
  profileId,
  isCook,
  onOpenMeal,
  onReload,
  onError,
}: {
  bundle: RoundBundle
  profileId: string | undefined
  isCook: boolean
  onOpenMeal: (mealId: string) => void
  onReload: () => Promise<void>
  onError: (message: string) => void
}) {
  return (
    <PotDinners
      bundle={bundle}
      profileId={profileId}
      isCook={isCook}
      canVote
      onOpenMeal={onOpenMeal}
      onReload={onReload}
      onError={onError}
    />
  )
}
