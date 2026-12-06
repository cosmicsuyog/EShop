# Order API

Customer and seller requests use credentialed session cookies through API Gateway at `http://localhost:8000`. The gateway strips the `/order` prefix before forwarding to Order Service on port 6004.

| Method | Gateway route | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/order/api/create-payment-session` | Customer | Validate the authenticated customer's address/cart, reserve stock, and create or reuse a Stripe Checkout Session |
| `POST` | `/order/api/payment-session` | Customer | Backward-compatible alias for `create-payment-session` |
| `POST` | `/order/api/create-payment-intent` | Customer | Validate the cart/address/coupon and create or reuse a Stripe PaymentIntent for PaymentElement |
| `GET` | `/order/api/payment-intent?sessionId=<order-id>` | Customer | Return the client secret for the authenticated customer's pending PaymentIntent |
| `GET` | `/order/api/verify-payment-session?sessionId=cs_...` | Customer | Verify that a Stripe session belongs to the signed-in customer |
| `GET` | `/order/api/orders` | Customer | List the current customer's recent orders |
| `GET` | `/order/api/orders/:orderId` | Customer | Read one owned order and its line items |
| `GET` | `/order/api/get-user-orders` | Customer | Profile “My Orders” list used by the storefront |
| `PUT` | `/order/api/verify-coupon` | Customer | Validate a seller coupon against the current cart |
| `GET` | `/order/api/get-seller-orders` | Seller | List orders containing the authenticated seller's items |
| `GET` | `/order/api/get-order-details/:id` | Customer or seller owner | Read an authorized order with items, coupon, and shipping data |
| `PUT` | `/order/api/update-status/:orderId` | Seller | Advance delivery status (`Ordered` → `Packed` → `Shipped` → `Out for Delivery` → `Delivered`) |
| `GET` | `/order/api/seller/orders` | Seller | Read paid line items owned by the authenticated seller |
| `GET` | `/order/api/seller/notifications` | Seller | Read that seller's order notifications |

Example checkout request (the authenticated customer's identity comes from the session cookie):

```json
{
  "checkoutKey": "a-unique-client-generated-id",
  "selectedAddressId": "507f1f77bcf86cd799439011",
  "cart": [{ "id": "507f1f77bcf86cd799439012", "quantity": 1 }],
  "coupon": { "code": "SAVE10" },
  "paymentMethod": "online"
}
```

The hosted response contains `orderId`, `checkoutUrl`, `totalCents`, and `currency`. The PaymentElement response contains `sessionId`, `clientSecret`, `totalCents`, and `currency`; the client secret is only returned to the authenticated customer. A repeat request with the same key and unchanged checkout details reuses the pending order and PaymentIntent; use a new key after changing cart, coupon, or address.

Stripe posts directly to `POST http://localhost:6004/api/create-order`. This route accepts a raw JSON body and verifies `Stripe-Signature` with `ORDER_STRIPE_WEBHOOK_SECRET` (or the documented alias `STRIPE_WEBHOOK_SECRET`). It does not accept customer cookies as proof of payment. The legacy `/api/stripe-webhook` path remains available for existing local scripts. See [local checkout setup](../development/order-checkout.md).
