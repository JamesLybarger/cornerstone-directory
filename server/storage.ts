import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { eq, desc, and } from "drizzle-orm";
import crypto from "node:crypto";
import { isBusinessMember } from "@shared/church-policy";
import {
  users, businesses, products, orders, posts, bookings, resources, referrals,
  listings, purchases, sellerProfiles,
  type User, type InsertUser,
  type Business, type InsertBusiness,
  type Product, type InsertProduct,
  type Order, type InsertOrder,
  type Post, type InsertPost,
  type Booking, type InsertBooking,
  type Resource, type InsertResource,
  type Referral, type InsertReferral,
  type Listing, type InsertListing,
  type Purchase, type InsertPurchase,
  type SellerProfile, type InsertSellerProfile,
} from "@shared/schema";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

const db = drizzle(pool);
console.log("[DB] Connected to PostgreSQL");

// Create tables if they don't exist
async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      business_name TEXT,
      state TEXT,
      city TEXT,
      phone TEXT,
      bio TEXT,
      avatar_url TEXT,
      role TEXT NOT NULL DEFAULT 'member',
      membership_tier TEXT NOT NULL DEFAULT 'free',
      membership_price REAL,
      referral_code TEXT UNIQUE,
      referred_by INTEGER,
      referral_credit REAL NOT NULL DEFAULT 0,
      joined_at TEXT NOT NULL DEFAULT NOW()::TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE
    );

    CREATE TABLE IF NOT EXISTS church_listings (
      id SERIAL PRIMARY KEY,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      church_name TEXT NOT NULL,
      pastor_name TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'AZ',
      zip TEXT NOT NULL,
      website TEXT NOT NULL DEFAULT '',
      public_email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      service_times TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      logo_url TEXT NOT NULL DEFAULT '',
      participation TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','active_paid','active_complimentary','declined','refunded')),
      amount_cents INTEGER NOT NULL DEFAULT 0,
      checkout_session_id TEXT UNIQUE,
      checkout_attempt INTEGER NOT NULL DEFAULT 0,
      payment_intent_id TEXT UNIQUE,
      reviewed_by INTEGER,
      terms_version TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT NOW()::TEXT,
      updated_at TEXT NOT NULL DEFAULT NOW()::TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS church_unique_location ON church_listings (lower(btrim(church_name)), lower(btrim(address)), lower(btrim(city)), state);

    CREATE TABLE IF NOT EXISTS referrals (
      id SERIAL PRIMARY KEY,
      referrer_id INTEGER NOT NULL,
      referred_id INTEGER NOT NULL,
      credit_amount REAL NOT NULL DEFAULT 4.99,
      applied_to_renewal BOOLEAN DEFAULT FALSE,
      created_at TEXT NOT NULL DEFAULT NOW()::TEXT
    );

    CREATE TABLE IF NOT EXISTS businesses (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      business_name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      website TEXT,
      phone TEXT,
      email TEXT,
      city TEXT,
      state TEXT NOT NULL,
      is_nationwide BOOLEAN DEFAULT FALSE,
      logo_url TEXT,
      featured BOOLEAN DEFAULT FALSE,
      created_at TEXT NOT NULL DEFAULT NOW()::TEXT
    );

    ALTER TABLE businesses ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;

    -- One-time, reversible directory maintenance. Archive only the two
    -- confirmed duplicate administrator records, and only if the retained
    -- member listing still matches. The marker prevents re-archiving on restart.
    CREATE TABLE IF NOT EXISTS directory_maintenance_migrations (
      migration_key TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    DO $archive_purpose_duplicates$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM directory_maintenance_migrations
                     WHERE migration_key = 'purpose-duplicates-2027-01-01') THEN
        IF EXISTS (SELECT 1 FROM businesses WHERE id=6 AND user_id=8
                   AND business_name='Purpose Driven Consulting'
                   AND category='Consulting & Coaching' AND NOT is_archived)
           AND (SELECT count(*) FROM businesses
                WHERE user_id=1 AND (
                  (id=1 AND business_name='Purpose_Driven Consultants'
                   AND category='Consulting & Coaching')
                  OR (id=2 AND btrim(business_name)='Purpose-driven consulting'
                   AND category='Professional Services')
                )) = 2 THEN
          UPDATE businesses SET is_archived=TRUE
          WHERE user_id=1 AND (
            (id=1 AND business_name='Purpose_Driven Consultants'
             AND category='Consulting & Coaching')
            OR (id=2 AND btrim(business_name)='Purpose-driven consulting'
             AND category='Professional Services')
          );
        END IF;
        INSERT INTO directory_maintenance_migrations (migration_key)
          VALUES ('purpose-duplicates-2027-01-01') ON CONFLICT DO NOTHING;
      END IF;
    END;
    $archive_purpose_duplicates$;

    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      price REAL NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT,
      file_url TEXT,
      featured BOOLEAN DEFAULT FALSE,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TEXT NOT NULL DEFAULT NOW()::TEXT
    );

    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT NOW()::TEXT
    );

    CREATE TABLE IF NOT EXISTS posts (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      excerpt TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT,
      author_id INTEGER NOT NULL,
      published BOOLEAN DEFAULT FALSE,
      featured BOOLEAN DEFAULT FALSE,
      created_at TEXT NOT NULL DEFAULT NOW()::TEXT
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      session_type TEXT NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT NOW()::TEXT
    );

    CREATE TABLE IF NOT EXISTS resources (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      type TEXT NOT NULL,
      url TEXT,
      members_only BOOLEAN DEFAULT FALSE,
      image_url TEXT,
      created_at TEXT NOT NULL DEFAULT NOW()::TEXT
    );

    CREATE TABLE IF NOT EXISTS listings (
      id SERIAL PRIMARY KEY,
      seller_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      price REAL NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT,
      file_name TEXT,
      file_key TEXT,
      file_size INTEGER,
      approved BOOLEAN DEFAULT FALSE,
      active BOOLEAN DEFAULT TRUE,
      sales_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT NOW()::TEXT
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id SERIAL PRIMARY KEY,
      buyer_id INTEGER NOT NULL,
      listing_id INTEGER NOT NULL,
      seller_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      platform_fee REAL NOT NULL,
      seller_amount REAL NOT NULL,
      stripe_payment_intent_id TEXT,
      download_token TEXT UNIQUE,
      download_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT NOW()::TEXT
    );

    CREATE TABLE IF NOT EXISTS seller_profiles (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL UNIQUE,
      stripe_account_id TEXT,
      onboarding_complete BOOLEAN DEFAULT FALSE,
      payouts_enabled BOOLEAN DEFAULT FALSE,
      created_at TEXT NOT NULL DEFAULT NOW()::TEXT
    );
  `);

  // Seed admin if not present
  const existingAdmin = await db.select().from(users).where(eq(users.email, "admin@cornerstonedirectory.com")).then(r => r[0]);
  if (!existingAdmin) {
    const [admin] = await db.insert(users).values({
      email: "admin@cornerstonedirectory.com",
      password: process.env.ADMIN_INITIAL_PASSWORD || crypto.randomBytes(48).toString("hex"),
      firstName: "Platform",
      lastName: "Admin",
      businessName: "Cornerstone Directory",
      state: "UT",
      city: "St. George",
      role: "admin",
      membershipTier: "founding",
      membershipPrice: 59.99,
      referralCredit: 0,
      isActive: true,
      joinedAt: new Date().toISOString(),
    }).returning();
    await db.update(users).set({ referralCode: genReferralCode("Admin", admin.id) }).where(eq(users.id, admin.id));

    // Seed blog posts
    await db.insert(posts).values([
      {
        title: "Running Your Business as a Kingdom Steward",
        slug: "kingdom-steward-business",
        excerpt: "Discover how Proverbs 31 principles can transform the way you lead your company.",
        content: `<p>Scripture tells us that <strong>"The plans of the diligent lead to profit as surely as haste leads to poverty"</strong> (Proverbs 21:5). As Christian entrepreneurs, our businesses are not merely vehicles for profit — they are platforms for Kingdom impact.</p><h2>What Does Stewardship Mean?</h2><p>Stewardship is the responsible management of something entrusted to your care. God has entrusted you with talents, capital, relationships, and time. Your business is a stewardship opportunity — not just a livelihood.</p><h2>Three Pillars of Kingdom Business</h2><ul><li><strong>Integrity:</strong> Your word is your bond.</li><li><strong>Excellence:</strong> "Whatever you do, work at it with all your heart" (Col 3:23).</li><li><strong>Generosity:</strong> Margin is ministry. Profit enables purpose.</li></ul>`,
        category: "Leadership",
        imageUrl: "https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=800&q=80",
        authorId: 1,
        published: true,
        featured: true,
      },
      {
        title: "Faith Over Fear: Decision-Making in Uncertain Markets",
        slug: "faith-over-fear-decisions",
        excerpt: "How to make bold, Spirit-led business decisions even when the economy is uncertain.",
        content: `<p>Every entrepreneur faces seasons of uncertainty. Markets shift, clients leave, and circumstances change. But Scripture gives us an anchor: <strong>"Trust in the Lord with all your heart and lean not on your own understanding"</strong> (Proverbs 3:5).</p><h2>Practical Steps for Faith-Led Decisions</h2><p>1. Pray before every major decision. 2. Seek wise counsel. 3. Test against your values. 4. Act with courage when you have peace.</p>`,
        category: "Mindset",
        imageUrl: "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=800&q=80",
        authorId: 1,
        published: true,
        featured: false,
      },
      {
        title: "Building a Team That Shares Your Values",
        slug: "building-values-team",
        excerpt: "Hiring is a Kingdom act. Learn to attract people who align with your mission.",
        content: `<p>The right team multiplies your impact. The wrong team drains it. As you build your business, hiring aligned team members is one of the most important things you can do.</p><h2>Kingdom Culture Starts with You</h2><p>Before you can attract aligned people, you must define your culture. Write your values. Live them publicly. Lead by example.</p>`,
        category: "Team Building",
        imageUrl: "https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=800&q=80",
        authorId: 1,
        published: true,
        featured: false,
      },
    ]);

    // Seed products
    await db.insert(products).values([
      {
        title: "Faith Business Blueprint",
        description: "A 12-chapter digital workbook for building a faith-aligned business from the ground up.",
        price: 27.00,
        category: "digital",
        imageUrl: "https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=800&q=80",
        featured: true,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
      {
        title: "Biblical Business Principles Reference Guide",
        description: "200+ Bible verses organized by business topic: leadership, finance, integrity, hiring, and more.",
        price: 14.99,
        category: "digital",
        imageUrl: "https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=800&q=80",
        featured: true,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
    ]);

    // Seed resources
    await db.insert(resources).values([
      {
        title: "Morning Scripture for Business Leaders",
        description: "A daily devotional specifically written for entrepreneurs facing the pressures of leadership.",
        type: "devotional",
        membersOnly: false,
        imageUrl: "https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=800&q=80",
        createdAt: new Date().toISOString(),
      },
      {
        title: "Business Plan Template (Faith-Aligned)",
        description: "A full business plan template that incorporates mission, values, and Kingdom impact.",
        type: "template",
        membersOnly: true,
        imageUrl: "https://images.unsplash.com/photo-1484480974693-6ca0a78fb36b?w=800&q=80",
        createdAt: new Date().toISOString(),
      },
    ]);

    // Seed sample businesses
    await db.insert(businesses).values([
      {
        userId: 1,
        businessName: "Covenant Financial Advisors",
        description: "Faith-based financial planning and wealth management for Christian families.",
        category: "Financial Services",
        city: "St. George",
        state: "UT",
        isNationwide: false,
        featured: true,
        createdAt: new Date().toISOString(),
      },
      {
        userId: 1,
        businessName: "Cornerstone Marketing Co.",
        description: "Christian-owned marketing agency specializing in purpose-driven brands.",
        category: "Marketing",
        city: "Salt Lake City",
        state: "UT",
        isNationwide: true,
        featured: true,
        createdAt: new Date().toISOString(),
      },
    ]);

    console.log("[DB] Seeded initial data");
  }
}

// Initialize DB on startup
const databaseReady = initDb();
databaseReady.catch(err => console.error("[DB] Init error:", err));

// Generate a short unique referral code
function genReferralCode(firstName: string, id: number): string {
  const clean = firstName.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  return `${clean}${id}`;
}

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserByReferralCode(code: string): Promise<User | undefined>;
  createUser(user: InsertUser, generateReferral?: boolean): Promise<User>;
  updateUser(id: number, updates: Partial<InsertUser>): Promise<User | undefined>;
  getAllUsers(): Promise<User[]>;
  getMemberCount(): Promise<number>;
  getPaidMemberCount(): Promise<number>;
  ensureBusinessReferralCode(userId: number): Promise<void>;
  addReferralCredit(userId: number, amount: number): Promise<void>;
  createReferral(referral: InsertReferral): Promise<Referral>;
  getReferralsByReferrer(referrerId: number): Promise<Referral[]>;
  getAllBusinesses(): Promise<Business[]>;
  getAllBusinessesForAdmin(): Promise<Business[]>;
  setBusinessArchived(id: number, archived: boolean): Promise<Business | undefined>;
  getBusinessesByState(state: string): Promise<Business[]>;
  getFeaturedBusinesses(): Promise<Business[]>;
  createBusiness(business: InsertBusiness): Promise<Business>;
  getBusinessByUserId(userId: number): Promise<Business | undefined>;
  updateBusiness(id: number, updates: Partial<InsertBusiness>): Promise<Business | undefined>;
  getAllProducts(): Promise<Product[]>;
  getFeaturedProducts(): Promise<Product[]>;
  getProduct(id: number): Promise<Product | undefined>;
  createOrder(order: InsertOrder): Promise<Order>;
  getOrdersByUser(userId: number): Promise<Order[]>;
  getPublishedPosts(): Promise<Post[]>;
  getFeaturedPost(): Promise<Post | undefined>;
  getPost(slug: string): Promise<Post | undefined>;
  createBooking(booking: InsertBooking): Promise<Booking>;
  getBookingsByUser(userId: number): Promise<Booking[]>;
  getPublicResources(): Promise<Resource[]>;
  getMemberResources(): Promise<Resource[]>;
  // Marketplace listings
  createListing(listing: InsertListing): Promise<Listing>;
  getListing(id: number): Promise<Listing | undefined>;
  getApprovedListings(): Promise<Listing[]>;
  getListingsBySeller(sellerId: number): Promise<Listing[]>;
  getAllListings(): Promise<Listing[]>;
  updateListing(id: number, updates: Partial<InsertListing>): Promise<Listing | undefined>;
  deleteListing(id: number): Promise<void>;
  incrementListingSales(id: number): Promise<void>;
  // Purchases
  createPurchase(purchase: InsertPurchase): Promise<Purchase>;
  getPurchaseByToken(token: string): Promise<Purchase | undefined>;
  getPurchaseByPaymentIntent(paymentIntentId: string): Promise<Purchase | undefined>;
  getPurchasesByBuyer(buyerId: number): Promise<Purchase[]>;
  getPurchasesBySeller(sellerId: number): Promise<Purchase[]>;
  updatePurchaseStatus(id: number, status: string): Promise<void>;
  incrementDownloadCount(id: number): Promise<void>;
  hasBuyerPurchased(buyerId: number, listingId: number): Promise<boolean>;
  // Seller profiles
  getSellerProfile(userId: number): Promise<SellerProfile | undefined>;
  createSellerProfile(profile: InsertSellerProfile): Promise<SellerProfile>;
  updateSellerProfile(userId: number, updates: Partial<InsertSellerProfile>): Promise<SellerProfile | undefined>;
  deleteUsersExcept(keepIds: number[]): Promise<number>;
}

export const storage: IStorage = {
  async getUser(id) {
    return (await db.select().from(users).where(eq(users.id, id)))[0];
  },
  async getUserByEmail(email) {
    return (await db.select().from(users).where(eq(users.email, email)))[0];
  },
  async getUserByReferralCode(code) {
    return (await db.select().from(users).where(eq(users.referralCode, code)))[0];
  },
  async createUser(user, generateReferral = true) {
    const [created] = await db.insert(users).values(user).returning();
    if (!generateReferral) return created;
    const code = genReferralCode(created.firstName, created.id);
    await db.update(users).set({ referralCode: code }).where(eq(users.id, created.id));
    return { ...created, referralCode: code };
  },
  async updateUser(id, updates) {
    const [updated] = await db.update(users).set(updates).where(eq(users.id, id)).returning();
    return updated;
  },
  async getAllUsers() {
    return db.select().from(users);
  },
  async getMemberCount() {
    return (await db.select().from(users)).length;
  },
  async getPaidMemberCount() {
    const all = await db.select().from(users);
    return all.filter(u => isBusinessMember(u.membershipTier)).length;
  },
  async ensureBusinessReferralCode(userId) {
    const user = (await db.select().from(users).where(eq(users.id, userId)))[0];
    if (user && !user.referralCode && isBusinessMember(user.membershipTier)) {
      await db.update(users).set({referralCode: genReferralCode(user.firstName, user.id)}).where(eq(users.id, userId));
    }
  },
  async addReferralCredit(userId, amount) {
    const user = (await db.select().from(users).where(eq(users.id, userId)))[0];
    if (user) {
      await db.update(users).set({ referralCredit: (user.referralCredit || 0) + amount }).where(eq(users.id, userId));
    }
  },
  async createReferral(referral) {
    const [created] = await db.insert(referrals).values(referral).returning();
    return created;
  },
  async getReferralsByReferrer(referrerId) {
    return db.select().from(referrals).where(eq(referrals.referrerId, referrerId));
  },
  async getAllBusinesses() {
    await databaseReady;
    return db.select().from(businesses).where(eq(businesses.isArchived, false)).orderBy(desc(businesses.featured));
  },
  async getAllBusinessesForAdmin() {
    await databaseReady;
    return db.select().from(businesses).orderBy(businesses.isArchived, desc(businesses.featured), businesses.id);
  },
  async setBusinessArchived(id, archived) {
    await databaseReady;
    const [updated] = await db.update(businesses).set({ isArchived: archived }).where(eq(businesses.id, id)).returning();
    return updated;
  },
  async getBusinessesByState(state) {
    await databaseReady;
    return db.select().from(businesses).where(and(eq(businesses.state, state), eq(businesses.isArchived, false)));
  },
  async getFeaturedBusinesses() {
    await databaseReady;
    return db.select().from(businesses).where(and(eq(businesses.featured, true), eq(businesses.isArchived, false)));
  },
  async createBusiness(business) {
    await databaseReady;
    const [created] = await db.insert(businesses).values(business).returning();
    return created;
  },
  async getBusinessByUserId(userId) {
    await databaseReady;
    return (await db.select().from(businesses).where(and(eq(businesses.userId, userId), eq(businesses.isArchived, false))))[0];
  },
  async updateBusiness(id, updates) {
    await databaseReady;
    const [updated] = await db.update(businesses).set(updates).where(eq(businesses.id, id)).returning();
    return updated;
  },
  async getAllProducts() {
    return db.select().from(products).where(eq(products.isActive, true));
  },
  async getFeaturedProducts() {
    return db.select().from(products).where(and(eq(products.featured, true), eq(products.isActive, true)));
  },
  async getProduct(id) {
    return (await db.select().from(products).where(eq(products.id, id)))[0];
  },
  async createOrder(order) {
    const [created] = await db.insert(orders).values(order).returning();
    return created;
  },
  async getOrdersByUser(userId) {
    return db.select().from(orders).where(eq(orders.userId, userId));
  },
  async getPublishedPosts() {
    return db.select().from(posts).where(eq(posts.published, true)).orderBy(desc(posts.createdAt));
  },
  async getFeaturedPost() {
    return (await db.select().from(posts).where(and(eq(posts.featured, true), eq(posts.published, true))))[0];
  },
  async getPost(slug) {
    return (await db.select().from(posts).where(eq(posts.slug, slug)))[0];
  },
  async createBooking(booking) {
    const [created] = await db.insert(bookings).values(booking).returning();
    return created;
  },
  async getBookingsByUser(userId) {
    return db.select().from(bookings).where(eq(bookings.userId, userId)).orderBy(desc(bookings.createdAt));
  },
  async getPublicResources() {
    return db.select().from(resources).where(eq(resources.membersOnly, false));
  },
  async getMemberResources() {
    return db.select().from(resources);
  },
  // Marketplace listings
  async createListing(listing) {
    const [created] = await db.insert(listings).values(listing).returning();
    return created;
  },
  async getListing(id) {
    return (await db.select().from(listings).where(eq(listings.id, id)))[0];
  },
  async getApprovedListings() {
    return db.select().from(listings).where(and(eq(listings.approved, true), eq(listings.active, true))).orderBy(desc(listings.createdAt));
  },
  async getListingsBySeller(sellerId) {
    return db.select().from(listings).where(eq(listings.sellerId, sellerId)).orderBy(desc(listings.createdAt));
  },
  async getAllListings() {
    return db.select().from(listings).orderBy(desc(listings.createdAt));
  },
  async updateListing(id, updates) {
    const [updated] = await db.update(listings).set(updates).where(eq(listings.id, id)).returning();
    return updated;
  },
  async deleteListing(id) {
    await db.delete(listings).where(eq(listings.id, id));
  },
  async incrementListingSales(id) {
    const listing = (await db.select().from(listings).where(eq(listings.id, id)))[0];
    if (listing) await db.update(listings).set({ salesCount: (listing.salesCount || 0) + 1 }).where(eq(listings.id, id));
  },
  // Purchases
  async createPurchase(purchase) {
    const [created] = await db.insert(purchases).values(purchase).returning();
    return created;
  },
  async getPurchaseByToken(token) {
    return (await db.select().from(purchases).where(eq(purchases.downloadToken, token)))[0];
  },
  async getPurchaseByPaymentIntent(paymentIntentId) {
    return (await db.select().from(purchases).where(eq(purchases.stripePaymentIntentId, paymentIntentId)))[0];
  },
  async getPurchasesByBuyer(buyerId) {
    return db.select().from(purchases).where(eq(purchases.buyerId, buyerId)).orderBy(desc(purchases.createdAt));
  },
  async getPurchasesBySeller(sellerId) {
    return db.select().from(purchases).where(eq(purchases.sellerId, sellerId)).orderBy(desc(purchases.createdAt));
  },
  async updatePurchaseStatus(id, status) {
    await db.update(purchases).set({ status }).where(eq(purchases.id, id));
  },
  async incrementDownloadCount(id) {
    const p = (await db.select().from(purchases).where(eq(purchases.id, id)))[0];
    if (p) await db.update(purchases).set({ downloadCount: (p.downloadCount || 0) + 1 }).where(eq(purchases.id, id));
  },
  async hasBuyerPurchased(buyerId, listingId) {
    const p = await db.select().from(purchases).where(and(eq(purchases.buyerId, buyerId), eq(purchases.listingId, listingId), eq(purchases.status, "completed")));
    return p.length > 0;
  },
  // Seller profiles
  async getSellerProfile(userId) {
    return (await db.select().from(sellerProfiles).where(eq(sellerProfiles.userId, userId)))[0];
  },
  async createSellerProfile(profile) {
    const [created] = await db.insert(sellerProfiles).values(profile).returning();
    return created;
  },
  async updateSellerProfile(userId, updates) {
    const [updated] = await db.update(sellerProfiles).set(updates).where(eq(sellerProfiles.userId, userId)).returning();
    return updated;
  },
  async deleteUsersExcept(keepIds) {
    const { notInArray, sql } = await import("drizzle-orm");
    const result = await db.delete(users).where(and(notInArray(users.id, keepIds), sql`NOT EXISTS (SELECT 1 FROM church_listings WHERE owner_id = ${users.id}) AND NOT EXISTS (SELECT 1 FROM founder_invitations WHERE redeemed_user_id = ${users.id}) AND NOT EXISTS (SELECT 1 FROM referral_paid_memberships WHERE user_id = ${users.id}) AND NOT EXISTS (SELECT 1 FROM referral_earnings WHERE referrer_id = ${users.id} OR referred_id = ${users.id}) AND NOT EXISTS (SELECT 1 FROM referral_settlements WHERE member_id = ${users.id}) AND NOT EXISTS (SELECT 1 FROM referrals WHERE referrer_id = ${users.id} OR referred_id = ${users.id})`));
    return result.rowCount ?? 0;
  },
};
