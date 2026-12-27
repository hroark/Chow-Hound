import { getSupabase } from './supabase.ts'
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

export async function loadCurrentRound(): Promise<RoundBundle> {
  const supabase = getSupabase()
  const { data: current } = await supabase.from('dinner_rounds').select('*').neq('status', 'published').maybeSingle()
  const round = (current as DinnerRound | null)
    ?? ((await supabase.from('dinner_rounds').select('*').eq('status', 'published').order('published_at', { ascending: false }).limit(1).maybeSingle()).data as DinnerRound | null)
  if (!round) {
    return { round: null, dates: [], dinners: [], dishes: [], votes: [], nights: [] }
  }
  const [dateRes, dinnerRes, voteRes, nightRes] = await Promise.all([
    supabase.from('round_dates').select('planned_on').eq('round_id', round.id).order('planned_on'),
    supabase.from('round_dinners').select('*').eq('round_id', round.id).order('created_at'),
    supabase.from('round_votes').select('*'),
    supabase.from('round_nights').select('*').eq('round_id', round.id).order('planned_on'),
  ])
  const dinners = (dinnerRes.data ?? []) as RoundDinner[]
  const dinnerIds = dinners.map((dinner) => dinner.id)
  const dishRes = dinnerIds.length === 0
    ? { data: [] }
    : await supabase.from('round_dinner_dishes').select('*').in('dinner_id', dinnerIds).order('sort_order')
  return {
    round,
    dates: ((dateRes.data ?? []) as { planned_on: string }[]).map((row) => row.planned_on),
    dinners,
    dishes: (dishRes.data ?? []) as RoundDinnerDish[],
    votes: ((voteRes.data ?? []) as RoundVote[]).filter((vote) => dinnerIds.includes(vote.dinner_id)),
    nights: (nightRes.data ?? []) as RoundNight[],
  }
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

export function formatDates(dates: string[]): string {
  if (dates.length === 0) return 'No dates yet'
  if (dates.length === 1) return dates[0]
  return `${dates[0]} to ${dates[dates.length - 1]}`
}

export function stageLabel(status: DinnerRound['status'] | undefined): string {
  if (!status) return 'No round yet'
  if (status === 'suggesting') return 'Suggesting'
  if (status === 'empty') return 'Nothing suggested'
  if (status === 'voting') return 'Voting'
  if (status === 'results') return 'Results'
  if (status === 'planning') return 'Planning'
  return 'Menu published'
}
