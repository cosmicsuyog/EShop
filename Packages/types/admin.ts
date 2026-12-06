export type PaginationMeta = {
  totalProducts?: number;
  totalOrders?: number;
  currentPage: number;
  totalPages: number;
};

export type AdminOrder = {
  id: string;
  totalCents: number;
  currency: string;
  status: string;
  deliveryStatus: string;
  createdAt: string;
  user: { id: string; name: string; email: string } | null;
  shop: { id: string; name: string } | null;
};

export type AdminProductRow = {
  id: string;
  title: string;
  slug: string;
  sale_price: number;
  stock: number;
  createdAt: string;
  rattings: number;
  images: Array<{ id: string; url: string; file_id: string }>;
  shop: { name: string } | null;
};
