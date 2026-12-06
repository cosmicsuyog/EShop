import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '../generated/prisma/index.js';

const databaseUrl = new URL(process.env.DATABASE_URL ?? '');
if (
  databaseUrl.protocol !== 'mongodb:' ||
  databaseUrl.hostname !== '127.0.0.1' ||
  databaseUrl.port !== '27018' ||
  databaseUrl.pathname !== '/eshop_development' ||
  databaseUrl.searchParams.get('replicaSet') !== 'eshop-dev'
) {
  throw new Error('Demo catalog seeding is allowed only for the local eshop-dev database.');
}

const imageKitPrivateKey = process.env.IMAGEKIT_PRIVATE_KEY;
if (!imageKitPrivateKey) {
  throw new Error('IMAGEKIT_PRIVATE_KEY is required to upload demo catalog images.');
}

const prefix = 'local-demo-';
const password = process.env.LOCAL_DEMO_SELLER_PASSWORD ?? 'local-demo-password';
const prisma = new PrismaClient();

const shops = [
  {
    email: 'local-demo-fresh-sip@example.test',
    name: 'Fresh Sip Market',
    category: 'Beverages',
    bio: 'Small-batch drinks for everyday refreshment.',
    products: [
      {
        title: 'Sparkling Lemon Drink', slug: 'local-demo-sparkling-lemon-drink', subcategory: 'Soft Drinks',
        short: 'Bright lemon soda with a crisp, lightly sparkling finish.', price: 65, mrp: 80, stock: 36,
        highlights: ['Made with lemon juice', 'Lightly carbonated', 'Best served chilled'],
        attributes: [{ key: 'Volume', value: '330 ml' }, { key: 'Flavour', value: 'Lemon' }, { key: 'Pack size', value: '1 can' }],
        image: 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?auto=format&fit=crop&w=1200&q=85',
      },
      {
        title: 'Alphonso Mango Juice', slug: 'local-demo-alphonso-mango-juice', subcategory: 'Juices',
        short: 'Smooth mango juice made for sunny afternoons.', price: 95, mrp: 120, stock: 24,
        highlights: ['Alphonso mango pulp', 'No artificial colours', 'Ready to serve'],
        attributes: [{ key: 'Volume', value: '1 litre' }, { key: 'Flavour', value: 'Mango' }, { key: 'Shelf life', value: '6 months' }],
        image: 'https://images.unsplash.com/photo-1622597467836-f3285f2131b8?auto=format&fit=crop&w=1200&q=85',
      },
    ],
  },
  {
    email: 'local-demo-pantry-trail@example.test',
    name: 'Pantry Trail',
    category: 'Groceries',
    bio: 'Well-made pantry essentials for home cooking.',
    products: [
      {
        title: 'Stone Ground Turmeric', slug: 'local-demo-stone-ground-turmeric', subcategory: 'Staples',
        short: 'Fragrant ground turmeric for everyday Indian cooking.', price: 110, mrp: 135, stock: 42,
        highlights: ['Single-origin spice', 'Stone ground', 'Airtight pouch'],
        attributes: [{ key: 'Pack size', value: '250 g' }, { key: 'Shelf life', value: '12 months' }],
        image: 'https://images.unsplash.com/photo-1615485500704-8e990f9900f7?auto=format&fit=crop&w=1200&q=85',
      },
      {
        title: 'Aged Basmati Rice', slug: 'local-demo-aged-basmati-rice', subcategory: 'Staples',
        short: 'Long-grain basmati rice with a delicate aroma.', price: 240, mrp: 295, stock: 30,
        highlights: ['Naturally aged', 'Extra-long grains', 'Fluffy texture'],
        attributes: [{ key: 'Pack size', value: '1 kg' }, { key: 'Shelf life', value: '18 months' }],
        image: 'https://images.unsplash.com/photo-1586208958839-06c17cacdf08?auto=format&fit=crop&w=1200&q=85',
      },
    ],
  },
  {
    email: 'local-demo-tech-corner@example.test',
    name: 'Tech Corner',
    category: 'Electronics',
    bio: 'Useful desk accessories without the clutter.',
    products: [
      {
        title: 'Wireless Desk Mouse', slug: 'local-demo-wireless-desk-mouse', subcategory: 'Accessories',
        short: 'A quiet wireless mouse shaped for comfortable all-day work.', price: 899, mrp: 1199, stock: 18,
        highlights: ['Silent clicks', 'Bluetooth connection', '18-month battery life'],
        attributes: [{ key: 'Model', value: 'DC-M1' }, { key: 'Connectivity', value: 'Bluetooth' }, { key: 'Colour', value: 'Graphite' }],
        image: 'https://images.unsplash.com/photo-1527814050087-3793815479db?auto=format&fit=crop&w=1200&q=85',
      },
      {
        title: 'USB-C Travel Hub', slug: 'local-demo-usb-c-travel-hub', subcategory: 'Accessories',
        short: 'Compact USB-C hub with ports for a simple mobile workspace.', price: 1499, mrp: 1899, stock: 14,
        highlights: ['HDMI output', 'USB 3.0 ports', 'Aluminium body'],
        attributes: [{ key: 'Model', value: 'DC-H7' }, { key: 'Connectivity', value: 'USB-C' }, { key: 'Warranty', value: '1 year' }],
        image: 'https://images.unsplash.com/photo-1625842268584-8f3296236761?auto=format&fit=crop&w=1200&q=85',
      },
    ],
  },
  {
    email: 'local-demo-home-order@example.test',
    name: 'Home Order',
    category: 'Home & Kitchen',
    bio: 'Calm, practical pieces for an organised home.',
    products: [
      {
        title: 'Bamboo Storage Basket', slug: 'local-demo-bamboo-storage-basket', subcategory: 'Storage',
        short: 'Handwoven bamboo basket for shelves, toys, and linens.', price: 750, mrp: 950, stock: 16,
        highlights: ['Handwoven bamboo', 'Built-in handles', 'Lightweight and sturdy'],
        attributes: [{ key: 'Material', value: 'Bamboo' }, { key: 'Dimensions', value: '30 x 22 x 18 cm' }],
        image: 'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1200&q=85',
      },
      {
        title: 'Glass Pantry Jar Set', slug: 'local-demo-glass-pantry-jar-set', subcategory: 'Storage',
        short: 'Four clear glass jars for a neat, visible pantry.', price: 1299, mrp: 1599, stock: 20,
        highlights: ['Set of four jars', 'Airtight lids', 'Dishwasher-safe glass'],
        attributes: [{ key: 'Material', value: 'Borosilicate glass' }, { key: 'Dimensions', value: '500 ml each' }],
        image: 'https://images.unsplash.com/photo-1583947215259-38e31be8751f?auto=format&fit=crop&w=1200&q=85',
      },
    ],
  },
];

// Stable, free Unsplash source photos. We choose a different entry for each
// demo title rather than relying on a random-image endpoint at runtime.
const unsplashImages = [
  'https://images.unsplash.com/photo-1544145945-f90425340c7e',
  'https://images.unsplash.com/photo-1622597467836-f3285f2131b8',
  'https://images.unsplash.com/photo-1615485500704-8e990f9900f7',
  'https://images.unsplash.com/photo-1586208958839-06c17cacdf08',
  'https://images.unsplash.com/photo-1527814050087-3793815479db',
  'https://images.unsplash.com/photo-1625842268584-8f3296236761',
  'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea',
  'https://images.unsplash.com/photo-1583947215259-38e31be8751f',
  'https://images.unsplash.com/photo-1542291026-7eec264c27ff',
  'https://images.unsplash.com/photo-1498049794561-7780e7231661',
  'https://images.unsplash.com/photo-1519710164239-da123dc03ef4',
  'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085',
  'https://images.unsplash.com/photo-1512436991641-6745cdb1723f',
  'https://images.unsplash.com/photo-1483985988355-763728e1935b',
  'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b',
  'https://images.unsplash.com/photo-1493666438817-866a91353ca9',
];

const additions = [
  { email: 'local-demo-fresh-sip@example.test', category: 'Beverages', subcategory: 'Soft Drinks', titles: ['Peach Iced Tea', 'Classic Tonic Water', 'Berry Sparkler', 'Cold Brew Coffee', 'Coconut Water', 'Ginger Lime Soda', 'Apple Fizz', 'Hibiscus Cooler'] },
  { email: 'local-demo-pantry-trail@example.test', category: 'Groceries', subcategory: 'Staples', titles: ['Forest Honey', 'Black Pepper Grinder', 'Masala Chai Blend', 'Cold Pressed Mustard Oil', 'Red Lentil Pantry Pack', 'Organic Rolled Oats', 'Ceylon Cinnamon Sticks', 'Wildflower Millet'] },
  { email: 'local-demo-tech-corner@example.test', category: 'Electronics', subcategory: 'Accessories', titles: ['Compact Power Bank', 'Foldable Laptop Stand', 'Braided USB-C Cable', 'Desk Cable Organiser', 'Wireless Charging Pad', 'Travel Adapter Kit', 'Bluetooth Tracker Tag', 'Webcam Privacy Cover'] },
  { email: 'local-demo-home-order@example.test', category: 'Home & Kitchen', subcategory: 'Storage', titles: ['Cotton Dish Towel Set', 'Acacia Serving Board', 'Stackable Spice Drawer', 'Stoneware Dinner Plate', 'Linen Apron', 'Ceramic Oil Bottle', 'Reusable Storage Bag Set', 'Kitchen Counter Caddy'] },
  { email: 'local-demo-crunch-co@example.test', name: 'Crunch & Co.', category: 'Snacks', bio: 'Small snack breaks with generous flavour.', subcategory: 'Chips', titles: ['Sea Salt Potato Chips', 'Smoky Paprika Crisps', 'Sweet Chilli Corn Chips', 'Rosemary Olive Crackers', 'Roasted Cashew Mix', 'Dark Chocolate Almonds', 'Spiced Chickpea Bites', 'Mango Coconut Trail Mix', 'Tomato Basil Pita Chips', 'Sour Cream Pretzel Bites'] },
  { email: 'local-demo-kind-care@example.test', name: 'Kind Care Studio', category: 'Personal Care', bio: 'Gentle daily care for uncomplicated routines.', subcategory: 'Hand Care', titles: ['Aloe Hand Wash', 'Shea Hand Cream', 'Citrus Body Lotion', 'Oat Milk Soap Bar', 'Lavender Bath Salts', 'Mint Lip Balm', 'Daily Face Cleanser', 'Rosewater Toner', 'Coconut Hair Mask', 'Travel Care Pouch'] },
  { email: 'local-demo-quiet-corner@example.test', name: 'Quiet Corner Home', category: 'Home & Living', bio: 'Relaxed essentials for slower rooms.', subcategory: 'Soft Furnishings', titles: ['Woven Throw Blanket', 'Linen Cushion Cover', 'Cedar Candle Trio', 'Cotton Floor Mat', 'Reading Lamp Shade', 'Framed Botanical Print', 'Wool Bedside Rug', 'Rattan Planter Basket', 'Ceramic Table Vase', 'Soft Stripe Pillow'] },
  { email: 'local-demo-everyday-wear@example.test', name: 'Everyday Wear', category: 'Fashion', bio: 'Easy layers and dependable everyday pieces.', subcategory: 'Men', titles: ['Organic Cotton Tee', 'Relaxed Oxford Shirt', 'Canvas Weekend Cap', 'Merino Crew Socks', 'Lightweight Overshirt', 'Everyday Chino Pants', 'Classic Zip Hoodie', 'Woven Belt', 'Pocket Notebook Tote', 'Rainproof Day Jacket'] },
  { email: 'local-demo-move-well@example.test', name: 'Move Well Supply', category: 'Sports & Fitness', bio: 'Approachable equipment for active days.', subcategory: 'Fitness', titles: ['Cork Yoga Block', 'Resistance Band Set', 'Insulated Water Bottle', 'Recovery Massage Ball', 'Quick Dry Gym Towel', 'Adjustable Jump Rope', 'Pilates Ring', 'Trail Running Cap', 'Grip Training Set', 'Foldable Exercise Mat'] },
  { email: 'local-demo-carry-kind@example.test', name: 'Carry Kind', category: 'Accessories', bio: 'Useful carry pieces for work and weekends.', subcategory: 'Bags', titles: ['Waxed Canvas Tote', 'Compact Crossbody Bag', 'Leather Card Holder', 'Travel Wash Bag', 'Everyday Key Clip', 'Slim Laptop Sleeve', 'Canvas Market Pouch', 'Weekend Duffel Bag', 'Recycled Sunglasses Case', 'Umbrella Carry Sleeve'] },
];

const slugify = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const photoUrlFor = (category, title) => {
  const lock = [...`${category}-${title}`].reduce((hash, character) => ((hash * 31) + character.charCodeAt(0)) >>> 0, 17);
  const url = new URL(unsplashImages[lock % unsplashImages.length]);
  url.searchParams.set('auto', 'format');
  url.searchParams.set('fit', 'crop');
  url.searchParams.set('w', '1200');
  url.searchParams.set('h', '900');
  url.searchParams.set('q', '85');
  url.searchParams.set('crop', ['center', 'entropy', 'faces'][lock % 3]);
  return url.toString();
};

const makeDemoProduct = (shopSeed, title, index) => {
  const price = 85 + ((index * 137 + title.length * 19) % 1900);
  const discount = 80 + ((index * 17) % 180);
  const category = shopSeed.category;
  return {
    title,
    slug: `local-demo-${slugify(title)}`,
    subcategory: shopSeed.subcategory,
    short: `${title} is a carefully selected everyday find from ${shopSeed.name ?? shopSeed.category}.`,
    price,
    mrp: price + discount,
    stock: index % 13 === 0 ? 0 : 8 + ((index * 7) % 37),
    highlights: ['Local demo catalog item', 'Ready for storefront testing', 'Available while stock lasts'],
    attributes: [{ key: 'Collection', value: 'Local demo' }, { key: 'Category', value: category }],
    image: photoUrlFor(category, title),
    directImage: true,
  };
};

for (const addition of additions) {
  let shopSeed = shops.find((shop) => shop.email === addition.email);
  if (!shopSeed) {
    shopSeed = { email: addition.email, name: addition.name, category: addition.category, bio: addition.bio, products: [] };
    shops.push(shopSeed);
  }
  addition.titles.forEach((title, index) => shopSeed.products.push(makeDemoProduct({ ...shopSeed, subcategory: addition.subcategory }, title, index)));
}

const imageKitAuthorization = `Basic ${Buffer.from(`${imageKitPrivateKey}:`).toString('base64')}`;

async function uploadProductImage(sellerId, product) {
  const imageResponse = await fetch(product.image, { signal: AbortSignal.timeout(20_000) });
  if (!imageResponse.ok) throw new Error(`Could not download image for ${product.title}.`);
  const imageBytes = Buffer.from(await imageResponse.arrayBuffer());
  const form = new FormData();
  const fileName = `${product.slug}.jpg`;
  form.append('file', new Blob([imageBytes], { type: imageResponse.headers.get('content-type') ?? 'image/jpeg' }), fileName);
  form.append('fileName', fileName);
  form.append('folder', '/local-demo-products');
  const uploadResponse = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
    method: 'POST', headers: { Authorization: imageKitAuthorization }, body: form, signal: AbortSignal.timeout(30_000),
  });
  if (!uploadResponse.ok) throw new Error(`ImageKit upload failed for ${product.title}.`);
  const uploaded = await uploadResponse.json();
  if (typeof uploaded.fileId !== 'string' || typeof uploaded.url !== 'string') throw new Error(`ImageKit returned an invalid image for ${product.title}.`);
  return { fileId: uploaded.fileId, url: uploaded.url };
}

async function cleanup() {
  const products = await prisma.products.findMany({ where: { slug: { startsWith: prefix } }, select: { id: true } });
  await prisma.images.deleteMany({ where: { productId: { in: products.map(({ id }) => id) } } });
  await prisma.products.deleteMany({ where: { slug: { startsWith: prefix } } });
  const sellers = await prisma.sellers.findMany({ where: { email: { startsWith: prefix } }, select: { id: true } });
  await prisma.shops.deleteMany({ where: { sellerId: { in: sellers.map(({ id }) => id) } } });
  await prisma.sellers.deleteMany({ where: { id: { in: sellers.map(({ id }) => id) } } });
}

try {
  if (process.argv.includes('--cleanup')) {
    await cleanup();
    console.log('Removed only local-demo catalog database records. ImageKit files are retained.');
  } else {
    const passwordHash = await bcrypt.hash(password, 10);
    let createdProducts = 0;
    for (const shopSeed of shops) {
      const seller = await prisma.sellers.upsert({
        where: { email: shopSeed.email },
        update: { name: shopSeed.name, password: passwordHash },
        create: { name: shopSeed.name, email: shopSeed.email, password: passwordHash, phone_number: `000${String(createdProducts + 1000000).slice(-7)}`, country: 'IN' },
      });
      const shop = await prisma.shops.upsert({
        where: { sellerId: seller.id },
        update: { name: shopSeed.name, category: shopSeed.category, bio: shopSeed.bio, address: 'Local demo catalog' },
        create: { sellerId: seller.id, name: shopSeed.name, category: shopSeed.category, bio: shopSeed.bio, address: 'Local demo catalog' },
      });
      for (const seed of shopSeed.products) {
        const product = await prisma.products.upsert({
          where: { slug: seed.slug },
          update: { title: seed.title, category: shopSeed.category, subcategory: seed.subcategory, short_description: seed.short, detailed_description: seed.short, highlights: seed.highlights, attributes: seed.attributes, stock: seed.stock, sale_price: seed.price, regular_price: seed.mrp, tags: ['local-demo'], brand: shopSeed.name, colors: [], sizes: [], warranty: '1 year', cashOnDelivery: 'Yes', isDeleted: false, status: 'Active', isTestData: false, shopId: shop.id },
          create: { title: seed.title, slug: seed.slug, category: shopSeed.category, subcategory: seed.subcategory, short_description: seed.short, detailed_description: seed.short, highlights: seed.highlights, attributes: seed.attributes, stock: seed.stock, sale_price: seed.price, regular_price: seed.mrp, tags: ['local-demo'], brand: shopSeed.name, colors: [], sizes: [], warranty: '1 year', cashOnDelivery: 'Yes', isDeleted: false, status: 'Active', isTestData: false, shopId: shop.id },
          include: { images: true },
        });
        if (seed.directImage) {
          await prisma.images.upsert({
            where: { file_id: `local-demo-image-${seed.slug}` },
            update: { url: seed.image, sellerId: seller.id, productId: product.id },
            create: { file_id: `local-demo-image-${seed.slug}`, url: seed.image, sellerId: seller.id, productId: product.id },
          });
        } else if (product.images.length === 0) {
          const uploaded = await uploadProductImage(seller.id, seed);
          await prisma.images.create({ data: { file_id: uploaded.fileId, url: uploaded.url, sellerId: seller.id, productId: product.id } });
        }
        createdProducts += 1;
      }
    }
    console.log(JSON.stringify({ shops: shops.length, products: createdProducts, prefix, public: true, imageFolder: '/local-demo-products' }));
  }
} finally {
  await prisma.$disconnect();
}
