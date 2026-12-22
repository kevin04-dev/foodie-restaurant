import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().regex(/^\+?\d{9,15}$/, "Invalid phone number"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const loginSchema = z.object({
  // Normalise before validating so "Diner@Example.com " (what browsers and
  // phone keyboards often produce) matches the stored lowercase email.
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email(),
  password: z.string().min(1),
});

export const productSchema = z.object({
  name: z.string().min(2),
  description: z.string().max(2000).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  imageUrl: z.string().url().optional().nullable(),
  price: z.coerce.number().nonnegative(),
  discountedPrice: z.coerce.number().nonnegative().optional().nullable(),
  isAvailable: z.coerce.boolean().optional(),
  isFeatured: z.coerce.boolean().optional(),
  stockQuantity: z.coerce.number().int().optional(),
  trackStock: z.coerce.boolean().optional(),
  prepTimeMinutes: z.coerce.number().int().optional(),
  costPrice: z.coerce.number().nonnegative().optional().nullable(),
  removableIngredients: z.array(z.string().max(60)).max(30).optional(),
  branchId: z.string().uuid().optional().nullable(),
  // Menu information fields.
  calories: z.coerce.number().int().nonnegative().optional().nullable(),
  spiceLevel: z.enum(["NONE", "MILD", "MEDIUM", "HOT", "EXTRA_HOT"]).optional().nullable(),
  portion: z.enum(["SMALL", "REGULAR", "LARGE", "SHARING"]).optional().nullable(),
  allergens: z.array(z.string().max(40)).max(30).optional(),
  galleryImages: z.array(z.string().url()).max(10).optional(),
  // Dietary tags shown as storefront filters (VEGETARIAN, VEGAN, HALAL, GLUTEN_FREE…).
  dietaryTags: z.array(z.string().min(2).max(30)).max(10).optional(),
  isBestSeller: z.coerce.boolean().optional(),
  availableFrom: z.string().datetime().optional().nullable(),
  availableUntil: z.string().datetime().optional().nullable(),
  // Combo meals.
  isCombo: z.coerce.boolean().optional(),
  comboContents: z.array(z.object({ name: z.string().max(80), quantity: z.coerce.number().int().min(1).max(50) })).max(20).optional().nullable(),
  comboItems: z.array(z.object({ itemName: z.string().max(80), productId: z.string().uuid().optional().nullable(), quantity: z.coerce.number().int().min(1).max(50).default(1) })).max(20).optional(),
});

// One customization option group (e.g. Size, Crust, Sauce, Ice).
export const optionGroupSchema = z.object({
  name: z.string().min(1).max(50),
  type: z.enum(["SELECT", "MULTI"]).default("SELECT"),
  required: z.coerce.boolean().optional(),
  maxSelect: z.coerce.number().int().min(1).max(20).optional().nullable(),
  sortOrder: z.coerce.number().int().optional(),
  options: z
    .array(
      z.object({
        name: z.string().min(1).max(60),
        extraPrice: z.coerce.number().nonnegative().default(0),
        isDefault: z.coerce.boolean().optional(),
        isAvailable: z.coerce.boolean().optional(),
        sortOrder: z.coerce.number().int().optional(),
      }),
    )
    .min(1)
    .max(30),
});

export const collectionSchema = z.object({
  slug: z.string().min(2).max(60).regex(/^[a-z0-9-]+$/),
  name: z.string().min(2).max(60),
  description: z.string().max(300).optional().nullable(),
  imageUrl: z.string().url().optional().nullable(),
  accent: z.string().max(20).optional(),
  displayOrder: z.coerce.number().int().optional(),
  isActive: z.coerce.boolean().optional(),
});

export const categorySchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().max(500).optional().nullable(),
  imageUrl: z.string().url().optional().nullable(),
  displayOrder: z.coerce.number().int().optional(),
  isActive: z.coerce.boolean().optional(),
});

export const couponSchema = z.object({
  code: z.string().min(3).max(30).toUpperCase(),
  discountType: z.enum(["PERCENTAGE", "FIXED"]),
  discountValue: z.coerce.number().positive(),
  minOrderAmount: z.coerce.number().nonnegative().optional(),
  maxUses: z.coerce.number().int().positive().optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
  isActive: z.coerce.boolean().optional(),
});

export const checkoutSchema = z.object({
  restaurantId: z.string().uuid(),
  deliveryZoneId: z.string().uuid().optional().nullable(),
  deliveryAddress: z.string().min(3).default("Dine-in"),
  deliveryInstructions: z.string().max(500).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  paymentMethod: z.enum(["MPESA", "CASH_ON_DELIVERY", "CASH"]),
  couponCode: z.string().optional().nullable(),
  phone: z.string().regex(/^\+?\d{9,15}$/).optional(),
  // Dine-in table ordering via QR token, or explicit order type.
  tableToken: z.string().min(6).max(64).optional().nullable(),
  orderType: z.enum(["DELIVERY", "PICKUP", "DINE_IN"]).optional(),
  // Loyalty points the customer opts to redeem.
  redeemLoyaltyPoints: z.coerce.number().int().min(0).max(100000).optional(),
  // Optional referral code applied at first checkout.
  referralCode: z.string().max(32).optional().nullable(),
});

export const statusSchema = z.object({
  status: z.enum([
    "PENDING",
    "CONFIRMED",
    "PREPARING",
    "READY_FOR_PICKUP",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
  ]),
});

export const reviewSchema = z.object({
  productId: z.string().uuid(),
  restaurantId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().max(1000).optional().nullable(),
});
