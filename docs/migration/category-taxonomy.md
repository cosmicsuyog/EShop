# Category taxonomy migration note

Categories and subcategories are now defined by `Packages/types/categories.ts`, not inferred from product rows. Existing products are not rewritten or hidden; products with a legacy category remain readable by direct URL, while new creates and edits must use a taxonomy path from the shared constant. Review legacy rows before editing them, then migrate their category/subcategory to the nearest supported path.
