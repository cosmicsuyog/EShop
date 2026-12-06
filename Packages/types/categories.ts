export type CategoryDefinition = {
  name: string;
  slug: string;
  subcategories: readonly string[];
  attributeSuggestions: readonly string[];
};

/** The catalog taxonomy shared by product APIs and both storefronts. */
export const CATALOG_CATEGORIES: readonly CategoryDefinition[] = [
  {
    name: 'Beverages',
    slug: 'beverages',
    subcategories: ['Soft Drinks', 'Juices'],
    attributeSuggestions: ['Volume', 'Flavour', 'Pack size', 'Shelf life', 'Veg/Non-veg'],
  },
  { name: 'Snacks', slug: 'snacks', subcategories: ['Chips'], attributeSuggestions: ['Flavour', 'Pack size'] },
  { name: 'Groceries', slug: 'groceries', subcategories: ['Staples'], attributeSuggestions: ['Pack size', 'Shelf life'] },
  {
    name: 'Electronics',
    slug: 'electronics',
    subcategories: ['Accessories'],
    attributeSuggestions: ['Model', 'Connectivity', 'Warranty', 'Colour'],
  },
  { name: 'Home & Kitchen', slug: 'home-kitchen', subcategories: ['Storage'], attributeSuggestions: ['Material', 'Dimensions'] },
  // Existing catalog taxonomy retained so existing products remain editable.
  { name: 'Accessories', slug: 'accessories', subcategories: ['Bags'], attributeSuggestions: ['Material', 'Colour'] },
  { name: 'Kitchen', slug: 'kitchen', subcategories: ['Coffee & Tea'], attributeSuggestions: ['Material', 'Capacity'] },
  { name: 'Personal Care', slug: 'personal-care', subcategories: ['Hand Care'], attributeSuggestions: ['Volume', 'Ingredients'] },
  { name: 'Home & Living', slug: 'home-living', subcategories: ['Soft Furnishings', 'Lighting', 'Drinkware'], attributeSuggestions: ['Material', 'Dimensions'] },
  { name: 'Fashion', slug: 'fashion', subcategories: ['Men', 'Women', 'Kids', 'Footwear'], attributeSuggestions: ['Size', 'Colour', 'Material'] },
  { name: 'Sports & Fitness', slug: 'sports-fitness', subcategories: ['Fitness', 'Outdoor', 'Team Sports', 'Accessories'], attributeSuggestions: ['Size', 'Material'] },
] as const;

export const findCategory = (name: string) =>
  CATALOG_CATEGORIES.find((category) => category.name === name);

export const getCategoryNames = () => CATALOG_CATEGORIES.map((category) => category.name);

export const getSubcategoryNames = (categoryName: string) =>
  findCategory(categoryName)?.subcategories.slice() ?? [];

export const isValidCategoryPath = (categoryName: string, subcategoryName: string) => {
  const category = findCategory(categoryName);
  return Boolean(category && category.subcategories.includes(subcategoryName));
};
