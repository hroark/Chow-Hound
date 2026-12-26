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
