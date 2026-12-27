export type Profile = {
  id: string
  email: string
  display_name: string
  is_admin: boolean
  is_active: boolean
}

export type Meal = {
  id: string
  name: string
  source_id: string | null
  source_url: string | null
  source_text: string | null
  ingredients: string | null
  directions: string | null
  prep_minutes: number | null
  cook_minutes: number | null
  servings: string | null
  is_favorite: boolean
  rating: number | null
  is_archived: boolean
}

export type Tag = { id: string; name: string }
export type MealTag = { meal_id: string; tag_id: string; origin: 'import' | 'app' }

export type Suggestion = {
  id: string
  user_id: string
  text: string
  status: 'pending' | 'accepted' | 'dismissed' | 'withdrawn'
  meal_id: string | null
  created_at: string
}

export type Message = {
  id: string
  user_id: string
  meal_id: string | null
  body: string
  created_at: string
}

export type VoteSession = {
  id: string
  status: 'draft' | 'open' | 'closed' | 'cancelled'
  opens_at: string
  closes_at: string
  winner_count: number
  used_random_tie_break: boolean
}

export type VoteCandidate = {
  id: string
  session_id: string
  meal_id: string
  is_winner: boolean
  sort_order: number
}

export type HistoryRow = {
  id: string
  meal_id: string
  meal_name: string
  cooked_on: string
  recorded_by: string
}

export type RoundStatus = 'suggesting' | 'empty' | 'voting' | 'results' | 'planning' | 'published'

export type DinnerRound = {
  id: string
  status: RoundStatus
  suggest_closes_at: string
  vote_closes_at: string
  voting_opened_at: string | null
  suggestions_closed_at: string | null
  created_by: string
  created_at: string
  published_at: string | null
}

export type RoundDinner = {
  id: string
  round_id: string
  suggested_by: string
  display_name: string
  dish_key: string
  from_pot: boolean
  created_at: string
}

export type RoundDinnerDish = {
  dinner_id: string
  meal_id: string
  dish_name: string
  sort_order: number
}

export type RoundVote = {
  dinner_id: string
  user_id: string
  score: -1 | 1
  updated_at: string
}

export type NightKind = 'dinner' | 'leftovers' | 'eating_out' | 'no_plan'

export type RoundNight = {
  round_id: string
  planned_on: string
  kind: NightKind | null
  dinner_id: string | null
}
