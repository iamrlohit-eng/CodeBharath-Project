import crypto from 'crypto';
import { getLayer1Db } from '@/lib/db/layer1';
import { getLayer2Db } from '@/lib/db/layer2';
import { generateUserShaKey } from '@/lib/crypto/privacyUtils';
import { appendConsentEntry } from '@/lib/crypto/hashChain';

const FIRST_NAMES = [
  'Aarav', 'Ananya', 'Rohan', 'Priya', 'Vikram', 'Kavya', 'Siddharth', 'Meera',
  'Arjun', 'Divya', 'Nikhil', 'Sneha', 'Aditya', 'Pooja', 'Rahul', 'Isha',
  'Karthik', 'Nandini', 'Varun', 'Shruti', 'Manjunath', 'Lakshmi', 'Harish', 'Deepa',
];

const LAST_NAMES = [
  'Rao', 'Kulkarni', 'Sharma', 'Patil', 'Nair', 'Shetty', 'Iyer', 'Desai',
  'Reddy', 'Hegde', 'Verma', 'Joshi', 'Bhat', 'Gowda', 'Menon', 'Kamat',
];

const CITIES = [
  { city: 'Bengaluru', pin: '560001', area: 'Koramangala' },
  { city: 'Hubballi', pin: '580020', area: 'Vidyanagar' },
  { city: 'Mysuru', pin: '570001', area: 'Vijayanagar' },
  { city: 'Dharwad', pin: '580001', area: 'Saptapur' },
  { city: 'Belagavi', pin: '590001', area: 'Tilakwadi' },
  { city: 'Mangaluru', pin: '575001', area: 'Kadri' },
];

const PRODUCTS = [
  { name: 'Cotton Casual Kurta', price: 899 },
  { name: 'Linen Summer Shirt', price: 1499 },
  { name: 'Handwoven Stole', price: 1199 },
  { name: 'Canvas Tote Bag', price: 699 },
  { name: 'Ethnic Footwear Pair', price: 1899 },
  { name: 'Chanderi Dupatta', price: 1299 },
];

const ORDER_STATUSES = ['delivered', 'delivered', 'shipped', 'processing'];

const DEVICES = [
  'Android 14 / Chrome Mobile 131',
  'iOS 18 / Safari Mobile',
  'Windows 11 / Chrome 131',
  'Android 13 / Samsung Internet',
];

function syntheticPasswordHash(seedKey: string): string {
  return `pbkdf2_sha256$${crypto
    .createHash('sha256')
    .update(`synthetic_pw_${seedKey}`, 'utf8')
    .digest('hex')
    .slice(0, 32)}`;
}

export interface SeedSummary {
  totalUsers: number;
  primaryDemoUser: string;
  syntheticUsers: number;
  syntheticRange: string;
  totalOrders: number;
  totalProfiles: number;
  totalConsentEntries: number;
}

export function resetAndSeedDatabase(): SeedSummary {
  const layer1 = getLayer1Db();
  const layer2 = getLayer2Db();

  const now = Date.now();
  const sunitaRetentionIso = new Date(now + 23 * 24 * 60 * 60 * 1000).toISOString();
  const defaultRetentionIso = new Date(now + 90 * 24 * 60 * 60 * 1000).toISOString();
  const seededAtIso = new Date(now).toISOString();

  let totalOrders = 0;
  let totalProfiles = 0;
  let totalConsentEntries = 0;

  const syntheticNumbers: number[] = [];
  for (let num = 301; num <= 420; num++) {
    if (num !== 402) {
      syntheticNumbers.push(num);
    }
  }

  const insertUserStmt = layer1.prepare(`
    INSERT INTO users (
      user_id, sha_user_key, name, email, phone, address,
      password_hash, payment_token, retention_expires_at, is_erased
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);

  const insertOrderStmt = layer1.prepare(`
    INSERT INTO orders (order_id, user_id, product_name, amount, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertProfileStmt = layer2.prepare(`
    INSERT INTO user_profiles (
      user_id, location_history, preferences, device_info, marketing_tags, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  const seedLayer1Tx = layer1.transaction(() => {
    layer1.exec(`
      DELETE FROM users;
      DELETE FROM orders;
      DELETE FROM consent_ledger;
      DELETE FROM blocked_attempts;
      DELETE FROM access_logs;
      DELETE FROM erasure_certificates;
      DELETE FROM incidents;
      DELETE FROM privacy_requests;
      DELETE FROM locked_export_actors;
      DELETE FROM sqlite_sequence WHERE name IN ('consent_ledger', 'blocked_attempts');
    `);

    // 1. Primary Demo User: Sunita (user_402)
    insertUserStmt.run(
      'user_402',
      generateUserShaKey('user_402'),
      'Sunita Rao',
      'sunita.rao@gmail.com',
      '9845012310',
      '42, 3rd Cross, Indiranagar, Bengaluru 560038',
      syntheticPasswordHash('user_402'),
      'tok_visa_4242_sunita',
      sunitaRetentionIso
    );

    insertOrderStmt.run(
      'ord_402_01',
      'user_402',
      'Silk Dress',
      2499.0,
      'shipped',
      new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString()
    );
    insertOrderStmt.run(
      'ord_402_02',
      'user_402',
      'Handloom Silk Kurta Set',
      3299.0,
      'delivered',
      new Date(now - 18 * 24 * 60 * 60 * 1000).toISOString()
    );
    totalOrders += 2;

    // 2. 119 Synthetic Users (user_301 to user_420, skipping 402) => 120 users total
    for (const num of syntheticNumbers) {
      const idx = num - 300;
      const userId = `user_${num}`;
      const firstName = FIRST_NAMES[idx % FIRST_NAMES.length];
      const lastName = LAST_NAMES[(idx * 3) % LAST_NAMES.length];
      const cityInfo = CITIES[idx % CITIES.length];
      const product = PRODUCTS[idx % PRODUCTS.length];

      const fullName = `${firstName} ${lastName}`;
      const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${num}@example.com`;
      const phone = `98${String(10000000 + num * 7919).slice(0, 8)}`;
      const address = `${(idx * 7) % 99 + 1}, ${(idx % 5) + 1}th Main, ${cityInfo.area}, ${cityInfo.city} ${cityInfo.pin}`;

      insertUserStmt.run(
        userId,
        generateUserShaKey(userId),
        fullName,
        email,
        phone,
        address,
        syntheticPasswordHash(userId),
        `tok_card_${num}`,
        defaultRetentionIso
      );

      insertOrderStmt.run(
        `ord_${num}_01`,
        userId,
        product.name,
        product.price,
        ORDER_STATUSES[idx % ORDER_STATUSES.length],
        new Date(now - ((idx % 25) + 1) * 24 * 60 * 60 * 1000).toISOString()
      );
      totalOrders += 1;
    }

    // 3. Initial Hash-Chained Consents for Sunita (user_402)
    const sunitaConsents: Array<[string, string]> = [
      ['email', 'order_updates'],
      ['email', 'marketing'],
      ['phone', 'delivery'],
      ['phone', 'marketing_calls'],
      ['location', 'recommendations'],
    ];

    for (const [field, purpose] of sunitaConsents) {
      appendConsentEntry('user_402', field, purpose, 'GRANTED');
      totalConsentEntries += 1;
    }

    // Initial Hash-Chained Consents for 119 synthetic users
    for (const num of syntheticNumbers) {
      const userId = `user_${num}`;
      appendConsentEntry(userId, 'email', 'order_updates', 'GRANTED');
      appendConsentEntry(userId, 'email', 'marketing', 'GRANTED');
      totalConsentEntries += 2;
    }
  });

  const seedLayer2Tx = layer2.transaction(() => {
    layer2.exec('DELETE FROM user_profiles;');

    insertProfileStmt.run(
      'user_402',
      JSON.stringify([
        'Indiranagar, Bengaluru',
        'Koramangala, Bengaluru',
        'MG Road, Bengaluru',
      ]),
      JSON.stringify({
        categories: ['Silk Dresses', 'Ethnic Wear'],
        size: 'M',
        priceRangeINR: '1500-5000',
        preferredChannel: 'email',
      }),
      'Android 14 / Chrome Mobile 131 (Pixel 7a)',
      JSON.stringify(['festive_shopper', 'silk_dress_browser', 'bengaluru_metro']),
      seededAtIso
    );
    totalProfiles += 1;

    for (const num of syntheticNumbers) {
      const idx = num - 300;
      const userId = `user_${num}`;
      const cityInfo = CITIES[idx % CITIES.length];
      const product = PRODUCTS[idx % PRODUCTS.length];

      insertProfileStmt.run(
        userId,
        JSON.stringify([`${cityInfo.area}, ${cityInfo.city}`]),
        JSON.stringify({
          categories: [product.name.split(' ').slice(-1)[0]],
          preferredChannel: idx % 2 === 0 ? 'email' : 'phone',
        }),
        DEVICES[idx % DEVICES.length],
        JSON.stringify([`${cityInfo.city.toLowerCase()}_shopper`, 'repeat_visitor']),
        seededAtIso
      );
      totalProfiles += 1;
    }
  });

  seedLayer1Tx();
  seedLayer2Tx();

  return {
    totalUsers: 1 + syntheticNumbers.length,
    primaryDemoUser: 'user_402',
    syntheticUsers: syntheticNumbers.length,
    syntheticRange: 'user_301..user_420 (excluding duplicate 402)',
    totalOrders,
    totalProfiles,
    totalConsentEntries,
  };
}

export function ensureSeeded(): void {
  const layer1 = getLayer1Db();
  const row = layer1.prepare('SELECT COUNT(*) AS count FROM users').get() as {
    count: number;
  };
  if (row.count === 0) {
    resetAndSeedDatabase();
  }
}
