export type DeliveryStatus =
  | 'Ordered'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered';

export type OrderItem = {
  id: string;
  orderId: string;
  productId: string;
  sellerId: string;
  title: string;
  quantity: number;
  unitPriceCents: number;
  subtotalCents: number;
  discountCents: number;
  selectedOptions?: Record<string, string> | null;
};

export type Order = {
  id: string;
  userId: string;
  status: 'Pending' | 'Paid' | 'Failed';
  deliveryStatus?: DeliveryStatus;
  totalCents: number;
  currency: string;
  shippingAddress: string;
  couponCode: string | null;
  createdAt: string;
  items: OrderItem[];
};

export type CouponVerifyResponse = {
  valid: boolean;
  discountAmount: number;
  discount: number;
  discountProductId: string;
  discountType: string;
  message: string;
};
