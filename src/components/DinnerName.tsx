import { dishesForDinner, type RoundBundle } from '../lib/round.ts'
import { MealNote } from './MealNote.tsx'
import type { RoundDinner } from '../lib/types.ts'

export function DinnerName({
  bundle,
  dinner,
  onOpenMeal,
}: {
  bundle: RoundBundle
  dinner: RoundDinner
  onOpenMeal: (mealId: string) => void
}) {
  const dishes = dishesForDinner(bundle, dinner.id)
  return (
    <div>
      <strong>
        {dishes.length === 0 ? dinner.display_name : dishes.map((dish, index) => (
          <span key={dish.meal_id}>
            {index > 0 ? ' + ' : null}
            <button type="button" className="linkish" onClick={() => onOpenMeal(dish.meal_id)}>{dish.dish_name}</button>
          </span>
        ))}
      </strong>
      <MealNote note={dinner.note} />
    </div>
  )
}
