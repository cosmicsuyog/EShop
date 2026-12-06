import CatalogProductListing from '../components/catalog/CatalogProductListing';
import { Suspense } from 'react';

export default function OffersPage() {
  return <Suspense fallback={<main className="store-shell catalog-v2-page" />}><CatalogProductListing endpoint="/product/api/get-filtered-offers" title="All Offers" /></Suspense>;
}
