import { getSupabase } from './supabase.ts'
import { fetchAllRows } from './pages.ts'
import { addDaysYmd, chicagoYmd } from '../shared/chicago.ts'
import { rankDinners, scoreDinners, votedDinnerCount, type RankedDinner } from '../shared/vote.ts'
import type { DinnerRound, RoundDinner, RoundDinnerDish, RoundNight, RoundVote } from './types.ts'

export type RoundBundle = {
  round: DinnerRound | null
  dates: string[]
  dinners: RoundDinner[]
  dishes: RoundDinnerDish[]
  votes: RoundVote[]
  nights: RoundNight[]
}

const emptyBundle: RoundBundle = { round: null, dates: [], dinners: [], dishes: [], votes: [], nights: [] }

export async function loadRoundBundle(round: DinnerRound): Promise<RoundBundle> {
  const supabase = getSupabase()
  const [dates, dinners, nights] = await Promise.all([
    fetchAllRows<{ planned_on: string }>((from, to) =>
      supabase.from('round_dates').select('planned_on').eq('round_id', round.id).order('planned_on').range(from, to),
    ),
    fetchAllRows<RoundDinner>((from, to) =>
      supabase.from('round_dinners').select('*').eq('round_id', round.id).order('created_at').range(from, to),
    ),
    fetchAllRows<RoundNight>((from, to) =>
      supabase.from('round_nights').select('*').eq('round_id', round.id).order('planned_on').range(from, to),
    ),
  ])
  const dinnerIds = dinners.map((dinner) => dinner.id)
  const dishes = dinnerIds.length === 0
    ? []
    : await fetchAllRows<RoundDinnerDish>((from, to) =>
      supabase.from('round_dinner_dishes').select('*').in('dinner_id', dinnerIds).order('sort_order').range(from, to),
    )
  const votes = dinnerIds.length === 0
    ? []
    : await fetchAllRows<RoundVote>((from, to) =>
      supabase.from('round_votes').select('*').in('dinner_id', dinnerIds).order('dinner_id').order('user_id').range(from, to),
    )
  return {
    round,
    dates: dates.map((row) => row.planned_on),
    dinners,
    dishes,
    votes,
    nights,
  }
}

export async function loadCurrentRound(): Promise<RoundBundle> {
  const { data, error } = await getSupabase().from('dinner_rounds').select('*').neq('status', 'published').maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return emptyBundle
  return loadRoundBundle(data as DinnerRound)
}

export async function loadPublishedMenus(): Promise<RoundBundle[]> {
  const { data, error } = await getSupabase().rpc('active_published_round_ids')
  if (error) throw new Error(error.message)
  const ids = ((data ?? []) as { round_id: string }[]).map((row) => row.round_id)
  if (ids.length === 0) return []
  const rounds = await fetchAllRows<DinnerRound>((from, to) =>
    getSupabase().from('dinner_rounds').select('*').in('id', ids).range(from, to),
  )
  const byId = new Map(rounds.map((round) => [round.id, round]))
  const bundles: RoundBundle[] = []
  for (const id of ids) {
    const round = byId.get(id)
    if (!round) continue
    bundles.push(await loadRoundBundle(round))
  }
  return openPublishedMenus(bundles)
}

export function potDinners(dinners: RoundDinner[]): RoundDinner[] {
  return dinners.filter((dinner) => dinner.from_pot)
}

export function rankedResults(bundle: RoundBundle, voterCount: number): RankedDinner[] {
  const dinners = potDinners(bundle.dinners)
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
  const dinners = potDinners(bundle.dinners)
  const mine = bundle.votes.filter((vote) => vote.user_id === userId).map((vote) => vote.dinner_id)
  return { voted: votedDinnerCount(dinners.map((dinner) => dinner.id), mine), total: dinners.length }
}

export function nightLabel(kind: RoundNight['kind'], dinnerName?: string): string {
  if (kind === 'dinner') return dinnerName ?? 'Dinner'
  if (kind === 'leftovers') return 'Leftovers'
  if (kind === 'eating_out') return 'Eating out'
  if (kind === 'no_plan') return 'No plan'
  return 'Not planned yet'
}

export function madeItAvailable(plannedOn: string, todayChicago: string): boolean {
  return todayChicago >= plannedOn
}

export function showPublishedDinnerName(kind: RoundNight['kind'], dishCount: number): boolean {
  return kind !== 'dinner' || dishCount !== 1
}

export function formatDates(dates: string[]): string {
  if (dates.length === 0) return 'No dates yet'
  if (dates.length === 1) return dates[0]
  return `${dates[0]} to ${dates[dates.length - 1]}`
}

export const HOME_REDIRECT_PATHS = ['/suggest', '/vote', '/results', '/plan', '/menu', '/suggestions', '/recipes'] as const

export function upcomingChicagoDates(count = 14, todayChicago: string = chicagoYmd()): string[] {
  return Array.from({ length: count }, (_, index) => addDaysYmd(todayChicago, index))
}

export function togglePickedDate(dates: string[], picked: string): string[] {
  const value = picked.trim()
  if (!value) return dates
  if (dates.includes(value)) return dates.filter((item) => item !== value)
  return [...dates, value].sort()
}

export function formatPlanDay(ymd: string): string {
  const [year, month, day] = ymd.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

export function formatPlanDayCell(ymd: string): { weekday: string; day: string } {
  const [year, month, day] = ymd.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return {
    weekday: new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(date),
    day: String(day),
  }
}

export function selectedNightsLabel(count: number): string {
  return count === 1 ? '1 night selected' : `${count} nights selected`
}

export function isResultsPlanningStatus(status: DinnerRound['status'] | undefined): boolean {
  return status === 'results' || status === 'planning' || status === 'empty'
}

export function stageLabel(status: DinnerRound['status'] | undefined): string {
  if (!status) return 'No round yet'
  if (status === 'suggesting') return 'Suggesting'
  if (status === 'empty') return 'Nothing suggested'
  if (status === 'voting') return 'Voting'
  if (status === 'results' || status === 'planning') return 'Results'
  return 'Menu published'
}

export function menuStillVisible(dates: string[], todayChicago: string = chicagoYmd()): boolean {
  if (dates.length === 0) return false
  return dates[dates.length - 1] >= todayChicago
}

export function openPublishedMenus(menus: RoundBundle[], todayChicago: string = chicagoYmd()): RoundBundle[] {
  return menus
    .filter((menu) => menu.round && menuStillVisible(menu.dates, todayChicago))
    .sort((left, right) => {
      const leftStart = left.dates[0] ?? ''
      const rightStart = right.dates[0] ?? ''
      if (leftStart !== rightStart) return leftStart < rightStart ? -1 : 1
      const leftEnd = left.dates[left.dates.length - 1] ?? ''
      const rightEnd = right.dates[right.dates.length - 1] ?? ''
      if (leftEnd !== rightEnd) return leftEnd < rightEnd ? -1 : 1
      return (left.round?.published_at ?? '').localeCompare(right.round?.published_at ?? '')
    })
}

export const POT_REMOVE_CONFIRM = 'Remove this dinner from the Pot? Its votes will be deleted too.'

export function dishesForDinner(bundle: RoundBundle, dinnerId: string | null): RoundDinnerDish[] {
  if (!dinnerId) return []
  return bundle.dishes.filter((dish) => dish.dinner_id === dinnerId).sort((a, b) => a.sort_order - b.sort_order)
}
