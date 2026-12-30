import { describe, expect, it } from 'vitest'
import { ingredientSheet } from '../src/lib/print.ts'
import { combineIngredients } from '../src/shared/ingredients.ts'

const one = (line: string) => combineIngredients([line])

describe('combining ingredients', () => {
  it('adds matching ingredients and sorts them by name', () => {
    expect(combineIngredients(['1 orange\n1 egg', '1 Orange\n1 oz. Oregano'])).toEqual(['1 Egg', '2 Oranges', '1 oz Oregano'])
  })

  it('adds fractions, mixed numbers, decimals and ranges', () => {
    expect(combineIngredients(['1/3 cup milk', '⅔ cup milk'])).toEqual(['1 cup Milk'])
    expect(combineIngredients(['1-1/2 cups milk', '1¼ cups milk', '0.5 cup milk'])).toEqual(['3 1/4 cups Milk'])
    expect(combineIngredients(['2 to 3 tablespoons oil', '1 Tbsp. oil'])).toEqual(['3–4 tbsp Oil'])
  })

  it('converts between spoons and cups, and between ounces and pounds', () => {
    expect(combineIngredients(['1/4 cup honey', '4 tbsp honey'])).toEqual(['1/2 cup Honey'])
    expect(combineIngredients(['1/3 cup lemon juice', '1 tsp lemon juice', '1 Tbsp + 2 tsp Lemon juice'])).toEqual(['1/4 cup + 3 tbsp + 1 tsp Lemon juice'])
    expect(combineIngredients(['1 lb beef', '8 oz beef'])).toEqual(['1 1/2 lb Beef'])
    expect(combineIngredients(['1 T sugar', '1 t sugar'])).toEqual(['1 tbsp + 1 tsp Sugar'])
  })

  it('keeps amounts apart when they cannot be added', () => {
    expect(combineIngredients(['1 oz honey', '1 tbsp honey'])).toEqual(['1 oz Honey', '1 tbsp Honey'])
    expect(combineIngredients(['1 (15 oz) can beans', '1 (8 oz) can beans', '1 can (15 oz) beans'])).toEqual(['2 (15 oz) cans Beans', '1 (8 oz) can Beans'])
  })

  it('matches the same ingredient cut or described differently', () => {
    expect(combineIngredients(['1 large onion, finely chopped', '1/2 onion (diced)'])).toEqual(['1 1/2 Onions'])
    expect(combineIngredients(['2 cloves garlic, minced', '1 garlic clove', '4 cloves garlic chopped'])).toEqual(['7 cloves Garlic'])
    expect(combineIngredients(['2 boneless, skinless chicken breasts, cut into strips', '1 boneless skinless chicken breast'])).toEqual(['3 Boneless, skinless chicken breasts'])
  })

  it('never drops an item from a line that lists several', () => {
    expect(one('Tortilla chips, shredded cheddar, and sesame seeds, for serving')).toEqual(['Tortilla chips, shredded cheddar, and sesame seeds'])
    expect(one('2 eggs, plus 1 yolk')).toEqual(['2 Eggs, plus 1 yolk'])
  })

  it('reads container sizes and second measures', () => {
    expect(one('1 (8 ounce package) cream cheese (softened)')).toEqual(['1 (8 oz) package Cream cheese'])
    expect(one('11 ounce bag butterscotch chips')).toEqual(['1 (11 oz) bag Butterscotch chips'])
    expect(one('1/4 cup/50g butter, melted')).toEqual(['1/4 cup Butter'])
  })

  it('lists ingredients that have no amount', () => {
    expect(combineIngredients(['salt to taste\npinch of pepper', 'Salt'])).toEqual(['1 pinch Pepper', 'Salt'])
    expect(combineIngredients(['2 tbsp butter', 'Some Butter (for the pan)'])).toEqual(['2 tbsp Butter', 'Butter (extra, no amount given)'])
  })

  it('skips headings, blank lines and pasted directions', () => {
    expect(one('For the sauce:\n\n1 egg\nMix all ingredients in a large bowl and transfer to a baking dish. Cover and bake at 375 for about 25 minutes.')).toEqual(['1 Egg'])
  })
})

describe('the printed ingredient page', () => {
  it('combines the meals and names the ones with no saved ingredients', () => {
    const meals = ['Tacos', 'Soup', 'Typed meal'].map((name) => ({ dinnerId: name, mealId: name, name, note: null }))
    const sheet = ingredientSheet(meals, [
      { id: 'Tacos', ingredients: '1 onion' }, { id: 'Soup', ingredients: '2 onions' }, { id: 'Typed meal', ingredients: null },
    ])
    expect(sheet.title).toBe('Ingredient List')
    expect(sheet.footer).toEqual(['No ingredients saved for Typed meal'])
    expect(sheet.items.map((item) => item.name)).toEqual(['3 Onions'])
  })
})
