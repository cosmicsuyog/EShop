db.cartItems.updateMany({ variantId: null }, { $set: { variantId: '' } });
