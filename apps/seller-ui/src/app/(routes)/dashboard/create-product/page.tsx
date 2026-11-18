'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { getCurrentSeller, getSellerApiErrorMessage } from '../../../lib/sellerApi';
import { getSellerDiscountCodes, SellerDiscountCode } from '../../../lib/sellerDiscountApi';
import {
  createSellerProduct,
  deleteSellerProductImage,
  getProductCategories,
  getProductSubcategories,
  getSellerProducts,
  updateSellerProduct,
  uploadSellerProductImage,
  SellerProductInput,
  UploadedSellerProductImage,
} from '../../../lib/sellerProductApi';

const ReactQuill = dynamic(() => import('react-quill-new'), {
  ssr: false,
  loading: () => <div className="seller-rich-text-loading">Loading editor…</div>,
});

type FormValues = {
  highlights: string; title: string; slug: string; short_description: string; detailed_description: string;
  category: string; subcategory: string; tags: string; colors: string; sizes: string;
  stock: string; sale_price: string; regular_price: string; brand: string;
  video_url: string; warranty: string; cash_on_delivery: string;
};

const initialValues: FormValues = {
  highlights: '', title: '', slug: '', short_description: '', detailed_description: '', category: '',
  subcategory: '', tags: '', colors: '', sizes: '', stock: '0', sale_price: '',
  regular_price: '', brand: '', video_url: '', warranty: '', cash_on_delivery: '',
};

type PageState = 'checking' | 'unauthenticated' | 'shop-required' | 'ready' | 'error';
type CustomProperty = { label: string; values: string[]; draftValue: string };
type ProductSpecification = { name: string; value: string };
type ImageEnhancement = 'original' | 'remove-bg' | 'drop-shadow' | 'retouch' | 'upscale';

const fallbackCategories = ['Beverages', 'Electronics', 'Fashion', 'Groceries', 'Home & Kitchen', 'Snacks', 'Sports & Fitness'];
const fallbackSubcategories: Record<string, string[]> = {
  Electronics: ['Mobiles', 'Laptops', 'Accessories', 'Gaming'],
  Beverages: ['Soft Drinks', 'Juices'],
  Snacks: ['Chips'],
  Groceries: ['Staples'],
  Fashion: ['Men', 'Women', 'Kids', 'Footwear'],
  'Home & Kitchen': ['Furniture', 'Kitchen', 'Decor', 'Appliances'],
  'Sports & Fitness': ['Fitness', 'Outdoor', 'Team Sports', 'Accessories'],
};
const colorPresets = [
  { name: 'White', value: '#ffffff' }, { name: 'Red', value: '#ef233c' },
  { name: 'Green', value: '#22c55e' }, { name: 'Blue', value: '#315bea' },
  { name: 'Yellow', value: '#facc15' }, { name: 'Magenta', value: '#d600c9' },
  { name: 'Cyan', value: '#2dd4df' },
];
const sizeOptions = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
const richTextModules = {
  toolbar: [
    [{ font: [] }, { header: [1, 2, 3, false] }, { size: ['small', false, 'large', 'huge'] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ color: [] }, { background: [] }], [{ script: 'sub' }, { script: 'super' }],
    [{ list: 'ordered' }, { list: 'bullet' }], [{ indent: '-1' }, { indent: '+1' }],
    [{ align: [] }], ['blockquote', 'code-block', 'link', 'image', 'clean'],
  ],
};
const isUnauthorized = (error: unknown) => Boolean(error && typeof error === 'object' && 'response' in error && error.response && typeof error.response === 'object' && 'status' in error.response && error.response.status === 401);
const parseList = (value: string) => value.split(',').map((item) => item.trim()).filter(Boolean);
const optionalValue = (value: string) => value.trim() || undefined;

export default function NewSellerProductPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editProductId = searchParams.get('edit');
  const [values, setValues] = useState(initialValues);
  const [state, setState] = useState<PageState>('checking');
  const [error, setError] = useState('');
  const [imageError, setImageError] = useState('');
  const [images, setImages] = useState<UploadedSellerProductImage[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [removingImageId, setRemovingImageId] = useState<string | null>(null);
  const [categories, setCategories] = useState(fallbackCategories);
  const [subcategories, setSubcategories] = useState<string[]>([]);
  const [propertyLabel, setPropertyLabel] = useState('');
  const [customProperties, setCustomProperties] = useState<CustomProperty[]>([]);
  const [specifications, setSpecifications] = useState<ProductSpecification[]>([]);
  const [discountCodes, setDiscountCodes] = useState<SellerDiscountCode[]>([]);
  const [selectedDiscountCode, setSelectedDiscountCode] = useState('');
  const [draftMessage, setDraftMessage] = useState('');
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [editingImageId, setEditingImageId] = useState<string | null>(null);
  const [imageEnhancementOpen, setImageEnhancementOpen] = useState(false);
  const [imageEnhancement, setImageEnhancement] = useState<ImageEnhancement>('original');

  useEffect(() => {
    let active = true;
    void getCurrentSeller().then((seller) => {
      if (active) setState(seller.shop ? 'ready' : 'shop-required');
    }).catch((requestError: unknown) => {
      if (!active) return;
      if (isUnauthorized(requestError)) setState('unauthenticated');
      else { setError(getSellerApiErrorMessage(requestError)); setState('error'); }
    });
    void getProductCategories().then((items) => {
      if (active && items.length > 0) setCategories(items);
    }).catch(() => undefined);
    void getSellerDiscountCodes().then((items) => {
      if (active) setDiscountCodes(items);
    }).catch(() => undefined);
    if (editProductId) {
      void getSellerProducts().then((products) => {
        const product = products.find((item) => item.id === editProductId && !item.isDeleted);
        if (!product) { setError('This product is unavailable for editing.'); setState('error'); return; }
        setValues({
          highlights: (product.highlights ?? []).join('\n'), title: product.title, slug: product.slug,
          short_description: product.short_description, detailed_description: product.detailed_description,
          category: product.category, subcategory: product.subcategory, tags: product.tags.join(', '),
          colors: product.colors.join(', '), sizes: product.sizes.join(', '), stock: String(product.stock),
          sale_price: String(product.sale_price), regular_price: String(product.regular_price), brand: product.brand ?? '',
          video_url: product.video_url ?? '', warranty: product.warranty ?? '', cash_on_delivery: '',
        });
        setSpecifications((product.attributes ?? []).map(({ key, value }) => ({ name: key, value })));
      }).catch((requestError) => setError(getSellerApiErrorMessage(requestError)));
    }
    return () => { active = false; };
  }, [editProductId]);

  useEffect(() => {
    if (!values.category) { setSubcategories([]); return; }
    let active = true;
    setSubcategories(fallbackSubcategories[values.category] ?? []);
    void getProductSubcategories(values.category).then((items) => {
      if (active && items.length > 0) setSubcategories(items);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [values.category]);

  const update = (field: keyof FormValues, value: string) => setValues((current) => ({ ...current, [field]: value }));
  const toggleColor = (color: string) => {
    const selected = parseList(values.colors);
    update('colors', selected.includes(color) ? selected.filter((item) => item !== color).join(', ') : [...selected, color].join(', '));
  };
  const toggleSize = (size: string) => {
    const selected = parseList(values.sizes);
    update('sizes', selected.includes(size) ? selected.filter((item) => item !== size).join(', ') : [...selected, size].join(', '));
  };
  const addCustomColor = (event: ChangeEvent<HTMLInputElement>) => { if (event.target.value) toggleColor(event.target.value); };
  const addCustomProperty = () => {
    const label = propertyLabel.trim();
    if (!label) return;
    setCustomProperties((current) => [...current, { label, values: [], draftValue: '' }]);
    setPropertyLabel('');
  };
  const addPropertyValue = (index: number) => {
    setCustomProperties((current) => current.map((property, propertyIndex) => {
      if (propertyIndex !== index) return property;
      const value = property.draftValue.trim();
      if (!value || property.values.includes(value)) return { ...property, draftValue: '' };
      return { ...property, values: [...property.values, value], draftValue: '' };
    }));
  };
  const removePropertyValue = (propertyIndex: number, valueIndex: number) => {
    setCustomProperties((current) => current.map((property, index) => index === propertyIndex
      ? { ...property, values: property.values.filter((_, itemIndex) => itemIndex !== valueIndex) }
      : property));
  };
  const removeCustomProperty = (propertyIndex: number) => {
    setCustomProperties((current) => current.filter((_, index) => index !== propertyIndex));
  };
  const saveDraft = () => {
    try {
      window.localStorage.setItem('seller-product-draft', JSON.stringify({ values, images, customProperties, specifications, selectedDiscountCode }));
      setDraftMessage('Draft saved on this device.');
    } catch {
      setDraftMessage('Draft could not be saved on this device.');
    }
  };
  const addSpecification = () => setSpecifications((current) => [...current, { name: '', value: '' }]);
  const updateSpecification = (index: number, field: keyof ProductSpecification, value: string) => {
    setSpecifications((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  };
  const removeSpecification = (index: number) => {
    setSpecifications((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const uploadImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    setImageError('');
    if (editingImageId === null && images.length + selectedFiles.length > 8) { setImageError('A product can have at most 8 images.'); return; }
    setIsUploadingImages(true);
    try {
      for (const file of selectedFiles) {
        const image = await uploadSellerProductImage(file);
        if (editingImageId) {
          const previousImage = images.find((item) => item.fileId === editingImageId);
          if (previousImage) await deleteSellerProductImage(previousImage.fileId);
          setImages((current) => current.map((item) => item.fileId === editingImageId ? image : item));
          setEditingImageId(null);
        } else {
          setImages((current) => [...current, image]);
        }
      }
    } catch (uploadError) { setImageError(getSellerApiErrorMessage(uploadError)); }
    finally { setEditingImageId(null); setIsUploadingImages(false); }
  };
  const removeImage = async (image: UploadedSellerProductImage) => {
    setImageError(''); setRemovingImageId(image.fileId);
    try {
      await deleteSellerProductImage(image.fileId);
      setImages((current) => current.filter((item) => item.fileId !== image.fileId));
    } catch (deleteError) { setImageError(getSellerApiErrorMessage(deleteError)); }
    finally { setRemovingImageId(null); }
  };
  const openImagePicker = () => imageInputRef.current?.click();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError('');
    const stock = Number(values.stock); const salePrice = Number(values.sale_price); const regularPrice = Number(values.regular_price);
    if (state !== 'ready') { setError('Sign in as a seller with an owned shop to create products.'); return; }
    if (!values.stock.trim() || !values.sale_price.trim() || !values.regular_price.trim() || !Number.isSafeInteger(stock) || stock < 0 || !Number.isFinite(salePrice) || salePrice < 0 || !Number.isFinite(regularPrice) || regularPrice < 0) {
      setError('Enter a non-negative whole-number stock and valid prices.'); return;
    }
    const input: SellerProductInput = {
      highlights: values.highlights.split('\n').map(value => value.trim()).filter(Boolean),
      attributes: specifications.filter((item) => item.name.trim() && item.value.trim()).map((item) => ({ key: item.name.trim(), value: item.value.trim() })),
      title: values.title.trim(), slug: values.slug.trim(), short_description: values.short_description.trim(), detailed_description: values.detailed_description.trim(), category: values.category.trim(), subcategory: values.subcategory.trim(), tags: parseList(values.tags), colors: parseList(values.colors), sizes: parseList(values.sizes), stock, sale_price: salePrice, regular_price: regularPrice,
      ...(optionalValue(values.brand) ? { brand: optionalValue(values.brand) } : {}), ...(optionalValue(values.video_url) ? { video_url: optionalValue(values.video_url) } : {}), ...(optionalValue(values.warranty) ? { warranty: optionalValue(values.warranty) } : {}), ...(optionalValue(values.cash_on_delivery) ? { cash_on_delivery: optionalValue(values.cash_on_delivery) } : {}), ...(images.length > 0 ? { images: images.map(({ fileId }) => ({ fileId })) } : {}),
    };
    setIsSubmitting(true);
    try { if (editProductId) await updateSellerProduct(editProductId, input); else await createSellerProduct(input); router.push('/dashboard/all-products'); }
    catch (requestError) { setError(getSellerApiErrorMessage(requestError)); setIsSubmitting(false); }
  };

  const field = (id: keyof FormValues, label: string, options: { required?: boolean; type?: string; multiline?: boolean; hint?: string; placeholder?: string } = {}) => (
    <div className={`seller-product-field seller-product-field-${id}`}>
      <label htmlFor={`seller-product-${id}`}>{label}{options.required ? ' *' : ''}</label>
      {options.multiline ? <textarea id={`seller-product-${id}`} onChange={(event) => update(id, event.target.value)} placeholder={options.placeholder} required={options.required} value={values[id]} /> : <input autoComplete="off" id={`seller-product-${id}`} onChange={(event) => update(id, event.target.value)} placeholder={options.placeholder} required={options.required} type={options.type ?? 'text'} value={values[id]} />}
      {options.hint && <span className="seller-product-field-hint">{options.hint}</span>}
    </div>
  );

  return (
    <main className="store-shell seller-create-product-page">
      <section className="auth-panel seller-product-form-panel" aria-labelledby="seller-product-form-title">
        <div className="seller-product-page-heading"><h1 id="seller-product-form-title">{editProductId ? 'Edit Product' : 'Create Product'}</h1><p className="seller-product-breadcrumb"><Link href="/dashboard">Dashboard</Link><span aria-hidden="true">›</span>{editProductId ? 'Edit Product' : 'Create Product'}</p></div>
        {state === 'checking' && <p className="auth-notice" role="status">Checking seller session…</p>}
        {state === 'unauthenticated' && <div className="seller-products-notice"><p>Sign in as a seller to create products.</p><Link href="/login">Seller sign in</Link></div>}
        {state === 'shop-required' && <div className="seller-products-notice"><p>Create your shop before adding products.</p><Link href="/signup">Set up your shop</Link></div>}
        {state === 'error' && <div className="seller-products-notice seller-form-error" role="alert"><p>{error}</p><button className="auth-secondary" onClick={() => { setState('checking'); setError(''); }} type="button">Try again</button><Link href="/login">Return to seller sign in</Link></div>}
        {error && state === 'ready' && <p className="auth-error seller-form-error" role="alert">{error}</p>}
        {state === 'ready' && (
          <form className="auth-form seller-product-create-form" onSubmit={submit} noValidate>
            <div className="seller-product-col seller-product-col-image">
              <div className={`seller-image-upload${images.length > 0 ? ' has-image' : ''}`}>
                {images.length === 0 ? (
                  <label className="seller-image-dropzone" htmlFor="seller-product-images"><span className="seller-image-edit" aria-hidden="true">✎</span><strong>765 × 850</strong><span>Please choose an image<br />according to the expected ratio</span><small>Product image · up to 8 files</small></label>
                ) : (
                  <div className="seller-image-stage">
                    <img alt="Product upload preview" src={images[0].file_url} />
                    <div className="seller-image-actions">
                      <button aria-label="Enhance product image" className="seller-image-icon-button" disabled={isUploadingImages || isSubmitting} onClick={() => { setImageEnhancement('original'); setImageEnhancementOpen(true); }} title="Enhance product image" type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 16-.7 4.7L8 20l11-11-4-4L4 16Zm9-9 4 4M14 20h6" /></svg></button>
                      <button aria-label="Remove product image" className="seller-image-icon-button seller-image-remove-button" disabled={isUploadingImages || isSubmitting || removingImageId !== null} onClick={() => void removeImage(images[0])} title="Remove product image" type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 7h14m-9 4v6m4-6v6M9 7V5h6v2m-8 0 1 13h8l1-13" /></svg></button>
                    </div>
                    {images.length > 1 && <span className="seller-image-count">{images.length} images</span>}
                  </div>
                )}
                <input ref={imageInputRef} className="seller-image-file-input" accept="image/png,image/jpeg,image/webp" disabled={isUploadingImages || isSubmitting || (images.length >= 8 && editingImageId === null)} id="seller-product-images" multiple onChange={(event) => void uploadImages(event)} type="file" />
                {isUploadingImages && <p className="auth-notice" role="status">Uploading product image…</p>}{imageError && <p className="auth-error" role="alert">{imageError}</p>}
              </div>
            </div>
            {imageEnhancementOpen && images[0] && (
              <div className="seller-image-enhancement-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setImageEnhancementOpen(false); }}>
                <div aria-labelledby="seller-image-enhancement-title" aria-modal="true" className="seller-image-enhancement-modal" role="dialog">
                  <div className="seller-image-enhancement-header">
                    <h2 id="seller-image-enhancement-title">Enhance Product Image</h2>
                    <button aria-label="Close image enhancement dialog" className="seller-image-enhancement-close" onClick={() => setImageEnhancementOpen(false)} type="button">×</button>
                  </div>
                  <div className={`seller-image-enhancement-preview is-${imageEnhancement}`}>
                    <img alt="Enhanced product preview" src={images[0].file_url} />
                  </div>
                  <span className="seller-image-enhancement-label">AI Enhancements</span>
                  <div className="seller-image-enhancement-actions" role="group" aria-label="Image enhancements">
                    {([
                      ['remove-bg', 'Remove BG'],
                      ['drop-shadow', 'Drop Shadow'],
                      ['retouch', 'Retouch'],
                      ['upscale', 'Upscale'],
                    ] as const).map(([mode, label]) => (
                      <button aria-pressed={imageEnhancement === mode} className={imageEnhancement === mode ? 'is-active' : ''} key={mode} onClick={() => setImageEnhancement(mode)} type="button"><span aria-hidden="true">✣</span>{label}</button>
                    ))}
                  </div>
                  <div className="seller-image-enhancement-footer">
                    <button className="auth-secondary" onClick={() => { setEditingImageId(images[0].fileId); setImageEnhancementOpen(false); window.setTimeout(openImagePicker, 0); }} type="button">Replace image</button>
                    <button className="auth-secondary" onClick={() => setImageEnhancement('original')} type="button">Reset</button>
                    <button className="auth-submit" onClick={() => setImageEnhancementOpen(false)} type="button">Done</button>
                  </div>
                </div>
              </div>
            )}
            <div className="seller-product-col seller-product-col-main">
              {field('title', 'Product Title', { required: true, placeholder: 'Enter product title' })}
              {field('highlights', 'Highlights (up to 5, one per line)', { multiline: true, placeholder: 'What makes this product useful?' })}
              {field('short_description', 'Short Description (Max 150 words)', { required: true, multiline: true, placeholder: 'Enter product description for quick view' })}
              {field('tags', 'Tags', { hint: 'Separate multiple values with commas.', placeholder: 'apple,flagship' })}
              {field('warranty', 'Warranty', { placeholder: '1 Year / No Warranty' })}
              {field('slug', 'Slug', { required: true, placeholder: 'product_slug' })}
              {field('brand', 'Brand', { placeholder: 'Apple' })}
              <div className="seller-product-field seller-product-field-colors"><span className="seller-product-label">Colors</span><div className="seller-color-picker" role="group" aria-label="Product colors">{colorPresets.map((color) => { const selected = parseList(values.colors).includes(color.name); return <button aria-label={`Select ${color.name}`} aria-pressed={selected} className={`seller-color-swatch${selected ? ' is-selected' : ''}`} key={color.name} onClick={() => toggleColor(color.name)} style={{ backgroundColor: color.value }} title={color.name} type="button" />; })}<label className="seller-color-custom" aria-label="Add custom color" title="Add custom color"><span aria-hidden="true">+</span><input aria-label="Choose custom color" onChange={addCustomColor} type="color" /></label></div><span className="seller-product-field-hint">Choose one or more colors.</span></div>
              <div className="seller-product-field seller-custom-specifications">
                <span className="seller-product-label">Custom Specifications</span>
                {specifications.map((specification, index) => (
                  <div className="seller-specification-row" key={`specification-${index}`}>
                    <label>
                      <span>Specification Name</span>
                      <input aria-label={`Specification ${index + 1} name`} onChange={(event) => updateSpecification(index, 'name', event.target.value)} placeholder="e.g., Battery Life, Weight" value={specification.name} />
                    </label>
                    <label>
                      <span>Value</span>
                      <input aria-label={`Specification ${index + 1} value`} onChange={(event) => updateSpecification(index, 'value', event.target.value)} placeholder="e.g., 4000mAh, 1.5kg" value={specification.value} />
                    </label>
                    <button aria-label={`Remove specification ${index + 1}`} className="seller-specification-remove" onClick={() => removeSpecification(index)} type="button">
                      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 7h14m-9 4v6m4-6v6M9 7V5h6v2m-8 0 1 13h8l1-13" /></svg>
                    </button>
                  </div>
                ))}
                <button className="seller-add-specification" onClick={addSpecification} type="button"><span aria-hidden="true">⊕</span> Add Specification</button>
              </div>
              <div className="seller-product-field seller-custom-properties">
                <span className="seller-product-label">Custom Properties</span>
                {customProperties.map((property, index) => (
                  <div className="seller-property-card" key={`${property.label}-${index}`}>
                    <div className="seller-property-card-heading">
                      <span>{property.label}</span>
                      <button aria-label={`Remove ${property.label} property`} className="seller-property-remove" onClick={() => removeCustomProperty(index)} type="button">
                        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 7h14m-9 4v6m4-6v6M9 7V5h6v2m-8 0 1 13h8l1-13" /></svg>
                      </button>
                    </div>
                    <div className="seller-property-value-row">
                      <input aria-label={`${property.label} value`} onChange={(event) => setCustomProperties((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, draftValue: event.target.value } : item))} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addPropertyValue(index); } }} placeholder="Enter value..." value={property.draftValue} />
                      <button className="seller-property-add-button" onClick={() => addPropertyValue(index)} type="button">Add</button>
                    </div>
                    {property.values.length > 0 && <div className="seller-property-values" aria-label={`${property.label} values`}>{property.values.map((value, valueIndex) => <button aria-label={`Remove ${value}`} className="seller-property-value-chip" key={`${value}-${valueIndex}`} onClick={() => removePropertyValue(index, valueIndex)} type="button">{value}</button>)}</div>}
                  </div>
                ))}
                <div className="seller-property-add-row"><input aria-label="Custom property label" onChange={(event) => setPropertyLabel(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCustomProperty(); } }} placeholder="Enter property label (e.g., Material, Warranty)" value={propertyLabel} /><button className="seller-property-add-button" onClick={addCustomProperty} type="button">+ Add</button></div>
              </div>
              <div className="seller-product-field seller-product-field-sizes">
                <span className="seller-product-label">Sizes</span>
                <div className="seller-size-picker" role="group" aria-label="Product sizes">
                  {sizeOptions.map((size) => {
                    const selected = parseList(values.sizes).includes(size);
                    return <button aria-label={`Select size ${size}`} aria-pressed={selected} className={`seller-size-chip${selected ? ' is-selected' : ''}`} key={size} onClick={() => toggleSize(size)} type="button">{size}</button>;
                  })}
                </div>
              </div>
            </div>
            <div className="seller-product-col seller-product-col-side">
              <div className="seller-product-field seller-product-field-category"><label htmlFor="seller-product-category">Category *</label><div className="seller-select-control"><select id="seller-product-category" onChange={(event) => { update('category', event.target.value); update('subcategory', ''); }} required value={values.category}><option value="">Select Category</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select><span aria-hidden="true" className="seller-select-chevron"><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg></span></div></div>
              <div className="seller-product-field seller-product-field-subcategory"><label htmlFor="seller-product-subcategory">Subcategory *</label><div className="seller-select-control"><select disabled={!values.category} id="seller-product-subcategory" onChange={(event) => update('subcategory', event.target.value)} required value={values.subcategory}><option value="">Select Subcategory</option>{subcategories.map((subcategory) => <option key={subcategory} value={subcategory}>{subcategory}</option>)}</select><span aria-hidden="true" className="seller-select-chevron"><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg></span></div></div>
              <div className="seller-product-field seller-product-field-detailed_description seller-rich-text-field"><label htmlFor="seller-product-detailed_description">Detailed Description * (Min 100 words)</label><ReactQuill id="seller-product-detailed_description" modules={richTextModules} onChange={(value: string) => update('detailed_description', value)} placeholder="Write a detailed product description here..." theme="snow" value={values.detailed_description} /></div>
              {field('video_url', 'Video URL', { type: 'url', placeholder: 'https://www.youtube.com/embed/xyz123' })}
              {field('regular_price', 'Regular Price', { required: true, type: 'number', placeholder: '20' })}
              {field('sale_price', 'Sale Price', { required: true, type: 'number', placeholder: '15' })}
              {field('stock', 'Stock', { required: true, type: 'number', placeholder: '100' })}
              <div className="seller-product-field seller-cash-delivery-field"><label htmlFor="seller-product-cash_on_delivery">Cash On Delivery *</label><div className="seller-select-control"><select aria-label="Cash on delivery availability" className="seller-select-with-arrow" id="seller-product-cash_on_delivery" onChange={(event) => update('cash_on_delivery', event.target.value)} required value={values.cash_on_delivery}><option value="">Select availability</option><option value="Yes">Yes</option><option value="No">No</option></select><span aria-hidden="true" className="seller-select-chevron"><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg></span></div></div>
              <div className="seller-product-field seller-product-field-discount">
                <span className="seller-product-label">Select Discount Codes <span>(optional)</span></span>
                {discountCodes.length > 0 ? (
                  <div aria-label="Select discount code" className="seller-discount-picker" role="group">
                    {discountCodes.map((discount) => {
                      const selected = selectedDiscountCode === discount.discountCode;
                      const value = discount.discountType === 'percentage'
                        ? `${discount.discountValue}%`
                        : `$${discount.discountValue}`;

                      return (
                        <button
                          aria-pressed={selected}
                          className={`seller-discount-chip${selected ? ' is-selected' : ''}`}
                          key={discount.id}
                          onClick={() => setSelectedDiscountCode(selected ? '' : discount.discountCode)}
                          type="button"
                        >
                          {discount.public_name} ({value})
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span className="seller-product-field-hint">Create discount codes from the Discount codes page.</span>
                )}
              </div>
            </div>
            <div className="seller-product-actions"><button className="seller-product-draft-button" disabled={isSubmitting || isUploadingImages || removingImageId !== null} onClick={saveDraft} type="button">Save Draft</button><button className="auth-submit" disabled={isSubmitting || isUploadingImages || removingImageId !== null} type="submit">{isSubmitting ? 'Saving…' : editProductId ? 'Save changes' : 'Create product'}</button></div>
            {draftMessage && <p className="seller-draft-message" role="status">{draftMessage}</p>}
          </form>
        )}
      </section>
    </main>
  );
}
