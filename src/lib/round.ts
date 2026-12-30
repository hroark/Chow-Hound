import { getSupabase } from './supabase.ts'
import { fetchAllRows } from './pages.ts'
import { isPotOpen, rankDinners, scoreDinners, votedDinnerCount, type RankedDinner } from '../shared/vote.ts'
import type { DinnerRound, RoundDinner, RoundDinnerDish, RoundVote } from './types.ts'

export type RoundBundle = {
  round: DinnerRound | null
  dinners: RoundDinner[]
  dishes: RoundDinnerDish[]
  votes: RoundVote[]
}

const emptyBundle: RoundBundle = { round: null, dinners: [], dishes: [], votes: [] }

export async function loadRoundBundle(round: DinnerRound): Promise<RoundBundle> {
  const supabase = getSupabase()
  const dinners = await fetchAllRows<RoundDinner>((from, to) =>
    supabase.from('round_dinners').select('*').eq('round_id', round.id).order('created_at').range(from, to),
  )
  const dinnerIds = dinners.map((dinner) => dinner.id)
  if (dinnerIds.length === 0) return { ...emptyBundle, round }
  const [dishes, votes] = await Promise.all([
    fetchAllRows<RoundDinnerDish>((from, to) =>
      supabase.from('round_dinner_dishes').select('*').in('dinner_id', dinnerIds).order('sort_order').range(from, to),
    ),
    fetchAllRows<RoundVote>((from, to) =>
      supabase.from('round_votes').select('*').in('dinner_id', dinnerIds).order('dinner_id').order('user_id').range(from, to),
    ),
  ])
  return { round, dinners, dishes, votes }
}

export async function loadCurrentRound(): Promise<RoundBundle> {
  const { data, error } = await getSupabase().from('dinner_rounds').select('*').neq('status', 'published').maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return emptyBundle
  return loadRoundBundle(data as DinnerRound)
}

/** The newest shared list stays on Home until the next one is shared. */
export async function loadChosenMeals(): Promise<RoundBundle | null> {
  const { data, error } = await getSupabase()
    .from('dinner_rounds')
    .select('*')
    .eq('status', 'published')
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data ? loadRoundBundle(data as DinnerRound) : null
}

export function roundIsOpen(round: DinnerRound | null, now: Date): boolean {
  if (!round) return false
  return isPotOpen({ now, endsAt: new Date(round.vote_closes_at), status: round.status })
}

export function mealIdsInPot(bundle: RoundBundle): string[] {
  return bundle.dinners.flatMap((dinner) => {
    const dishes = dishesForDinner(bundle, dinner.id)
    return dishes.length === 1 ? [dishes[0].meal_id] : []
  })
}

export function timeLeftLabel(endsAt: string, now: Date): string {
  const minutes = Math.ceil((new Date(endsAt).getTime() - now.getTime()) / 60_000)
  if (minutes <= 0) return 'Time is up'
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const unit = (count: number, name: string) => `${count} ${name}${count === 1 ? '' : 's'}`
  if (days > 0) return `${unit(days, 'day')}${hours > 0 ? ` ${unit(hours, 'hour')}` : ''} left`
  if (hours > 0) return `${unit(hours, 'hour')}${minutes % 60 > 0 ? ` ${unit(minutes % 60, 'minute')}` : ''} left`
  return `${unit(minutes, 'minute')} left`
}

export function rankedResults(bundle: RoundBundle, voterCount: number): RankedDinner[] {
  const dinners = bundle.dinners
  const names = Object.fromEntries(dinners.map((dinner) => [dinner.id, dinner.display_name]))
  return rankDinners(
    scoreDinners({
      dinnerIds: dinners.map((dinner) => dinner.id),
      voterCount,
      votes: bundle.votes.map((vote) => ({
        dinnerId: vote.dinner_id,
        userId: vote.user_id,
        score: vote.score,
      })),
    }),
    names,
  )
}

export function myVoteProgress(bundle: RoundBundle, userId: string | undefined): { voted: number; total: number } {
  const dinners = bundle.dinners
  const mine = bundle.votes.filter((vote) => vote.user_id === userId).map((vote) => vote.dinner_id)
  return { voted: votedDinnerCount(dinners.map((dinner) => dinner.id), mine), total: dinners.length }
}

export const HOME_REDIRECT_PATHS = ['/suggest', '/vote', '/results', '/plan', '/menu', '/suggestions', '/recipes'] as const

export const POT_REMOVE_CONFIRM = 'Remove this meal from the Pot? Its votes will be deleted too.'

export function dishesForDinner(bundle: RoundBundle, dinnerId: string): RoundDinnerDish[] {
  return bundle.dishes.filter((dish) => dish.dinner_id === dinnerId).sort((a, b) => a.sort_order - b.sort_order)
}

export type ChosenMeal = { dinnerId: string; mealId: string; name: string; note: string | null }

/** The shared list in the order it is shown and printed. */
export function chosenMealList(bundle: RoundBundle): ChosenMeal[] {
  return bundle.dinners.flatMap((dinner) => dishesForDinner(bundle, dinner.id).map((dish) => ({
    dinnerId: dinner.id,
    mealId: dish.meal_id,
    name: dish.dish_name,
    note: dinner.note,
  })))
}

/** When the Pot closed: at its end time, or earlier if the admin closed it by hand. */
export function votingClosedAt(round: DinnerRound): string {
  const closed = round.suggestions_closed_at
  return closed && new Date(closed) < new Date(round.vote_closes_at) ? closed : round.vote_closes_at
}

/** The admin can print the shared list until a new round starts. */
export function canPrintList(opts: { isAdmin: boolean; current: RoundBundle; chosen: RoundBundle | null }): boolean {
  if (!opts.isAdmin || opts.current.round || !opts.chosen) return false
  return chosenMealList(opts.chosen).length > 0
}
