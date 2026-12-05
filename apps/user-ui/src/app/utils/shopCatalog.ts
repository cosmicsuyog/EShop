export const shopCategories = [
  { value: 'clothing', label: 'Clothing & Apparel' },
  { value: 'electronics', label: 'Electronics & Gadgets' },
  { value: 'grocery', label: 'Grocery & Supermarkets' },
  { value: 'restaurant', label: 'Restaurants & Cafes' },
  { value: 'beauty', label: 'Beauty & Personal Care' },
  { value: 'furniture', label: 'Furniture & Home Decor' },
  { value: 'books', label: 'Books & Stationery' },
  { value: 'toys', label: 'Toys & Games' },
  { value: 'sports', label: 'Sports & Fitness' },
  { value: 'technology', label: 'Technology & Electronics' },
  { value: 'home', label: 'Home & Living' },
  { value: 'health', label: 'Health & Wellness' },
  { value: 'other', label: 'Other' },
] as const;

// Kept local so the shops page does not depend on seller UI internals.
export const countries = [
  'Australia', 'Austria', 'Belgium', 'Brazil', 'Bulgaria', 'Canada', 'China',
  'Croatia', 'Cyprus', 'Czech Republic', 'Denmark', 'Estonia', 'Finland',
  'France', 'Germany', 'Greece', 'Hong Kong', 'Hungary', 'India', 'Indonesia',
  'Ireland', 'Italy', 'Japan', 'Latvia', 'Lithuania', 'Luxembourg', 'Malaysia',
  'Malta', 'Mexico', 'Netherlands', 'New Zealand', 'Norway', 'Philippines',
  'Poland', 'Portugal', 'Romania', 'Singapore', 'Slovakia', 'Slovenia', 'South Africa',
  'South Korea', 'Spain', 'Sweden', 'Switzerland', 'Thailand', 'Turkey',
  'United Arab Emirates', 'United Kingdom', 'United States', 'Vietnam',
] as const;
