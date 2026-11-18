'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { getSellerApiErrorMessage, getCurrentSeller } from '../../../lib/sellerApi';
import { deleteSellerProduct, getSellerProducts, restoreSellerProduct, SellerProduct } from '../../../lib/sellerProductApi';

type PageState = 'checking' | 'unauthenticated' | 'shop-required' | 'ready' | 'error';

const isUnauthorized = (error: unknown) => Boolean(error && typeof error === 'object' && 'response' in error && error.response && typeof error.response === 'object' && 'status' in error.response && error.response.status === 401);
const formatPrice = (price: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(price);

export default function SellerProductsPage() {
  const [state, setState] = useState<PageState>('checking');
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [error, setError] = useState('');
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [productToDelete, setProductToDelete] = useState<SellerProduct | null>(null);
  const [productToRestore, setProductToRestore] = useState<SellerProduct | null>(null);

  const loadProducts = useCallback(async () => {
    setState('checking');
    setError('');
    try {
      const seller = await getCurrentSeller();
      if (!seller.shop) { setState('shop-required'); return; }
      setProducts(await getSellerProducts());
      setState('ready');
    } catch (requestError) {
      if (isUnauthorized(requestError)) setState('unauthenticated');
      else { setError(getSellerApiErrorMessage(requestError)); setState('error'); }
    }
  }, []);

  useEffect(() => { void loadProducts(); }, [loadProducts]);

  const changeProductState = async (product: SellerProduct, action: 'delete' | 'restore') => {
    setBusyProductId(product.id);
    setError('');
    try {
      if (action === 'delete') await deleteSellerProduct(product.id);
      else await restoreSellerProduct(product.id);
      await loadProducts();
    } catch (requestError) { setError(getSellerApiErrorMessage(requestError)); }
    finally { setBusyProductId(null); }
  };

  const query = searchTerm.trim().toLowerCase();
  const visibleProducts = products.filter((product) => !query || [product.title, product.category, product.subcategory, product.slug].some((value) => value.toLowerCase().includes(query)));

  return (
    <main className="store-shell">
      <section className="seller-products-page">
        <div className="seller-products-heading">
          <div><p className="catalog-eyebrow">SELL WITH ESHOP</p><h1>All Products</h1></div>
          <div className="seller-header-nav-actions">
            <Link className="auth-submit seller-products-add" href="/dashboard/create-product"><span aria-hidden="true">+</span> Add Product</Link>
          </div>
        </div>
        {state === 'checking' && <p className="auth-notice" role="status">Checking seller session and loading products…</p>}
        {state === 'unauthenticated' && <div className="seller-products-notice"><p>Sign in as a seller to manage your products.</p><Link href="/login">Seller sign in</Link></div>}
        {state === 'shop-required' && <div className="seller-products-notice"><p>Create your shop before adding products.</p><Link href="/signup">Set up your shop</Link></div>}
        {error && <p className="auth-error seller-form-error" role="alert">{error}</p>}
        {state === 'error' && <button className="auth-secondary" onClick={() => void loadProducts()} type="button">Try again</button>}
        {state === 'ready' && <>
          {products.length > 0 && <label className="seller-products-search"><span className="sr-only">Search products</span><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg><input onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search products..." type="search" value={searchTerm} /></label>}
          {products.length === 0 ? <div className="seller-products-empty"><p>You have not added any products yet.</p><Link href="/dashboard/create-product">Create your first product</Link></div> : <div className="seller-all-products-table-wrapper"><table className="seller-all-products-table"><thead><tr><th scope="col">Image</th><th scope="col">Product Name</th><th scope="col">Price</th><th scope="col">Stock</th><th scope="col">Category</th><th scope="col">Rating</th><th scope="col">Actions</th></tr></thead><tbody>
            {visibleProducts.map((product) => <tr className={product.isDeleted ? 'is-deleted' : undefined} key={product.id}>
              <td><div className="seller-product-table-image">{product.images[0]?.url ? <img alt="" src={product.images[0].url} /> : <span aria-hidden="true">E</span>}</div></td>
              <td><Link className="seller-product-table-title" href={`/products/${product.slug}`}>{product.title}</Link></td>
               <td>${formatPrice(product.sale_price)}</td><td>{product.stock} left</td><td>{product.category}</td><td className="seller-product-rating"><svg aria-hidden="true" className="seller-product-rating-icon" viewBox="0 0 24 24"><polygon points="12,2.5 14.95,8.55 21.6,9.5 16.8,14.2 17.95,20.8 12,17.7 6.05,20.8 7.2,14.2 2.4,9.5 9.05,8.55" /></svg><span>{product.rattings}</span></td>
              <td><div className="seller-product-table-actions"><Link aria-label={`View ${product.title}`} className="seller-product-action-icon" href={`/products/${product.slug}`} title="View product"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></svg></Link>
                {!product.isDeleted && <Link aria-label={`Edit ${product.title}`} className="seller-product-action-icon seller-product-action-edit" href={`/dashboard/products/${product.id}/edit`} title="Edit product"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 16-.8 4.8L8 20l10.8-10.8-4-4L4 16Z" /><path d="m13.5 6.5 4 4M14 20h6" /></svg></Link>}
                <button aria-label={`View analytics for ${product.title}`} className="seller-product-action-icon seller-product-action-analytics" onClick={() => setError('Product analytics are not available yet.')} title="View analytics" type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 19V9M12 19V5M19 19v-7" /></svg></button>
                {product.isDeleted ? <button aria-label={`Restore ${product.title}`} className="seller-product-action-icon" disabled={busyProductId === product.id} onClick={() => setProductToRestore(product)} type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.3-5.7" /><path d="M4 5v5h5" /></svg></button> : <button aria-label={`Delete ${product.title}`} className="seller-product-action-icon seller-product-action-danger" disabled={busyProductId === product.id} onClick={() => setProductToDelete(product)} type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 7h14M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5m4-5v5" /></svg></button>}
              </div></td>
            </tr>)}
            {visibleProducts.length === 0 && <tr><td className="seller-products-no-results" colSpan={7}>No products match your search.</td></tr>}
          </tbody></table></div>}
        </>}
      </section>
      {productToDelete && (
        <div className="seller-product-delete-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setProductToDelete(null); }}>
          <div aria-labelledby="seller-product-delete-title" aria-modal="true" className="seller-product-delete-modal" role="dialog">
            <div className="seller-product-delete-modal-header">
              <h2 id="seller-product-delete-title">Delete Product</h2>
              <button aria-label="Close delete product dialog" className="seller-product-delete-modal-close" onClick={() => setProductToDelete(null)} type="button">×</button>
            </div>
            <p className="seller-product-delete-message">Are you sure you want to delete <strong>{productToDelete.title}</strong>? This product will be moved to a deleted state and permanently removed after 24 hours. You can recover it within this time.</p>
            <div className="seller-product-delete-modal-actions">
              <button className="seller-product-delete-cancel" onClick={() => setProductToDelete(null)} type="button">Cancel</button>
              <button className="seller-product-delete-confirm" disabled={busyProductId === productToDelete.id} onClick={() => { const product = productToDelete; setProductToDelete(null); void changeProductState(product, 'delete'); }} type="button">{busyProductId === productToDelete.id ? 'Deleting…' : 'Delete'}</button>
            </div>
          </div>
        </div>
      )}
      {productToRestore && (
        <div className="seller-product-delete-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setProductToRestore(null); }}>
          <div aria-labelledby="seller-product-restore-title" aria-modal="true" className="seller-product-delete-modal" role="dialog">
            <div className="seller-product-delete-modal-header">
              <h2 id="seller-product-restore-title">Restore Product</h2>
              <button aria-label="Close restore product dialog" className="seller-product-delete-modal-close" onClick={() => setProductToRestore(null)} type="button">×</button>
            </div>
            <p className="seller-product-delete-message">Are you sure you want to restore <strong>{productToRestore.title}</strong>? The product will become visible in your catalog again.</p>
            <div className="seller-product-delete-modal-actions">
              <button className="seller-product-delete-cancel" onClick={() => setProductToRestore(null)} type="button">Cancel</button>
              <button className="seller-product-restore-confirm" disabled={busyProductId === productToRestore.id} onClick={() => { const product = productToRestore; setProductToRestore(null); void changeProductState(product, 'restore'); }} type="button">{busyProductId === productToRestore.id ? 'Restoring…' : 'Restore'}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
