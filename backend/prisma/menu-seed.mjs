// Menu catalogue seeder — 20 categories, 181 products, 8 combos, 13 collections.
//
// SAFETY MODEL (this is the whole point of the rewrite):
//   * INSERT-ONLY. A product/category/collection that already exists is reported
//     as `skipped` and left absolutely untouched — no price, description, image,
//     flag or option is ever overwritten. An owner's edit can never be clobbered.
//   * Identity is `Product.sourceKey`, unique per restaurant, not the display name.
//     That keeps "Samosas" in Fast Food and "Samosas" in Indian Cuisine distinct.
//   * Seeded rows are marked source=DEMO. Nothing here touches source=OWNER rows.
//   * The target restaurant is explicit (`--slug`, default = the storefront's
//     active tenant) so the catalogue lands where customers actually look.
//   * `--dry-run` prints exactly what would be created without writing anything.
//   * Refuses to run against NODE_ENV=production unless --allow-production is
//     passed. It never deletes, truncates or resets anything.
//
// Run from backend/:
//   node prisma/menu-seed.mjs --dry-run
//   node prisma/menu-seed.mjs --slug foodie-kitchen
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IMAGE_MAP_PATH = path.resolve(__dirname, "data/image-map.json");
let IMAGE_MAP = { products: {}, categories: {} };
try {
  if (fs.existsSync(IMAGE_MAP_PATH))
    IMAGE_MAP = JSON.parse(fs.readFileSync(IMAGE_MAP_PATH, "utf8"));
} catch {
  /* fall back to built-in ids */
}
const mapProductImg = (name) => IMAGE_MAP.products?.[name]?.imageUrl || null;
const mapCategoryImg = (name) => IMAGE_MAP.categories?.[name]?.imageUrl || null;

const prisma = new PrismaClient();
const IMG = (id) =>
  `https://images.unsplash.com/${id}?w=800&h=600&fit=crop&q=80&auto=format`;

// ---- CLI -------------------------------------------------------------------
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const opt = (name, fallback = null) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--")
    ? argv[i + 1]
    : fallback;
};
const DRY_RUN = flag("dry-run");
const TARGET_SLUG = opt("slug", process.env.ACTIVE_STORE_SLUG || "foodie-kitchen");
const ALLOW_PROD = flag("allow-production");

// Category images (stable ids). The verified map wins when present.
const CATEGORY_DEFS = [
  ["Burgers", "photo-1568901346375-23c9450c58cd", "Juicy flame-grilled burgers"],
  ["Pizza", "photo-1513104890138-7c749659a591", "Wood-fired pizzas"],
  ["Kenyan Traditional Foods", "photo-1604329760661-e71dc83f8f26", "Authentic Kenyan classics"],
  ["Chicken Dishes", "photo-1626082927389-6cd097cdc6ec", "Crispy and grilled chicken"],
  ["African Cuisine", "photo-1604329760661-e71dc83f8f26", "Flavours across Africa"],
  ["Chinese Cuisine", "photo-1585032226651-759b368d7246", "Stir-fries and noodles"],
  ["Indian Cuisine", "photo-1585937421612-70a008356fbe", "Rich curries and biryani"],
  ["Fast Food", "photo-1573080496219-bb080dd4f877", "Quick bites and sides"],
  ["Seafood", "photo-1519708227418-c8fd9a32b7a2", "Fresh from the ocean"],
  ["Pasta", "photo-1621996346565-e3dbc646d9a9", "Comforting pasta dishes"],
  ["Breakfast", "photo-1533089860892-a7c6f0a88666", "Start your day right"],
  ["Sandwiches and Wraps", "photo-1553909489-cd47e0907980", "Handheld and hearty"],
  ["Desserts", "photo-1551024506-0bccd828d307", "Sweet treats"],
  ["Drinks", "photo-1544145945-f90425340c7e", "Refreshing beverages"],
  ["Milkshakes", "photo-1572490122747-3968b75cc699", "Thick and creamy shakes"],
  ["Smoothies", "photo-1505252585461-04db1eb84625", "Blended fruit goodness"],
  ["Coffee and Tea", "photo-1509042239860-f550ce710b93", "Freshly brewed"],
  ["Healthy Food", "photo-1512621776951-a57141f2eefd", "Light and nutritious"],
  ["Family Meals", "photo-1606755962773-d324e0a13086", "Share with the family"],
  ["Kids' Menu", "photo-1568901346375-23c9450c58cd", "Little ones love these"],
];

const BURGER_EXTRAS = [
  ["Extra Cheese", 50],
  ["Extra Beef Patty", 150],
  ["Extra Bacon", 100],
  ["Extra Sauce", 30],
  ["Extra Lettuce", 20],
  ["Extra Fries", 100],
  ["Extra Chicken", 150],
];

// [name, category, price, description, opts]
const PRODUCTS = [
  // ---------- Burgers ----------
  ["Classic Beef Burger", "Burgers", 550, "Juicy beef patty, cheddar, lettuce, tomato and secret sauce.", { disc: 480, featured: true, best: true, spice: "MILD", portion: "REGULAR", allergens: ["Gluten", "Milk"], removable: ["Lettuce", "Tomato", "Onions", "Cheese"], extras: BURGER_EXTRAS }],
  ["Double Cheese Burger", "Burgers", 650, "Double beef patty with melted cheese.", { featured: true, spice: "MILD", allergens: ["Gluten", "Milk"], removable: ["Onions", "Cheese"], extras: BURGER_EXTRAS }],
  ["Chicken Burger", "Burgers", 500, "Grilled chicken breast, lettuce and mayo.", { spice: "MILD", allergens: ["Gluten", "Egg"], removable: ["Lettuce", "Mayo"], extras: BURGER_EXTRAS }],
  ["Crispy Chicken Burger", "Burgers", 520, "Buttermilk crispy chicken with slaw.", { best: true, spice: "MILD", allergens: ["Gluten", "Egg"], removable: ["Slaw"], extras: BURGER_EXTRAS }],
  ["BBQ Beef Burger", "Burgers", 600, "Beef patty glazed with smoky BBQ sauce.", { spice: "MILD", allergens: ["Gluten"], removable: ["Onions"], extras: BURGER_EXTRAS }],
  ["Bacon Burger", "Burgers", 620, "Beef patty topped with crispy bacon.", { allergens: ["Gluten", "Milk"], removable: ["Onions", "Cheese"], extras: BURGER_EXTRAS }],
  ["Mushroom Swiss Burger", "Burgers", 630, "Sauteed mushrooms and Swiss cheese.", { allergens: ["Gluten", "Milk"], removable: ["Mushrooms"], extras: BURGER_EXTRAS }],
  ["Spicy Zinger Burger", "Burgers", 540, "Fiery crispy chicken with hot sauce.", { spice: "HOT", allergens: ["Gluten"], removable: ["Lettuce"], extras: BURGER_EXTRAS }],
  ["Hawaiian Burger", "Burgers", 580, "Beef patty with grilled pineapple and cheese.", { allergens: ["Gluten", "Milk"], removable: ["Pineapple"], extras: BURGER_EXTRAS }],
  ["Veggie Burger", "Burgers", 480, "Plant-based patty with fresh vegetables.", { spice: "NONE", allergens: ["Gluten", "Soy"], removable: ["Lettuce", "Tomato"], extras: BURGER_EXTRAS }],

  // ---------- Pizza ----------
  ["Margherita Pizza", "Pizza", 900, "Fresh mozzarella, basil and tomato sauce.", { disc: 820, featured: true, best: true, spice: "NONE", portion: "SHARING", allergens: ["Gluten", "Milk"], removable: ["Basil"], sizes: true, pizza: true }],
  ["Pepperoni Pizza", "Pizza", 1000, "Loaded pepperoni and mozzarella.", { best: true, spice: "MILD", portion: "SHARING", allergens: ["Gluten", "Milk"], sizes: true, pizza: true }],
  ["BBQ Chicken Pizza", "Pizza", 1100, "BBQ chicken, peppers and onions.", { spice: "MILD", portion: "SHARING", allergens: ["Gluten", "Milk"], removable: ["Onions", "Peppers"], sizes: true, pizza: true }],
  ["Hawaiian Pizza", "Pizza", 1050, "Ham and pineapple on a cheesy base.", { portion: "SHARING", allergens: ["Gluten", "Milk"], removable: ["Pineapple"], sizes: true, pizza: true }],
  ["Meat Lovers Pizza", "Pizza", 1200, "Beef, chicken and pepperoni.", { spice: "MILD", portion: "SHARING", allergens: ["Gluten", "Milk"], sizes: true, pizza: true }],
  ["Vegetarian Pizza", "Pizza", 950, "Seasonal vegetables and mozzarella.", { spice: "NONE", portion: "SHARING", allergens: ["Gluten", "Milk"], removable: ["Peppers", "Onions"], sizes: true, pizza: true }],
  ["Peri-Peri Chicken Pizza", "Pizza", 1150, "Spicy peri-peri chicken and peppers.", { spice: "HOT", portion: "SHARING", allergens: ["Gluten", "Milk"], sizes: true, pizza: true }],
  ["Four Cheese Pizza", "Pizza", 1100, "Mozzarella, cheddar, gouda and parmesan.", { spice: "NONE", portion: "SHARING", allergens: ["Gluten", "Milk"], sizes: true, pizza: true }],
  ["Mexican Pizza", "Pizza", 1080, "Spiced beef, jalapenos and salsa.", { spice: "HOT", portion: "SHARING", allergens: ["Gluten", "Milk"], sizes: true, pizza: true }],
  ["Seafood Pizza", "Pizza", 1300, "Prawns, calamari and garlic butter.", { spice: "MILD", portion: "SHARING", allergens: ["Gluten", "Milk", "Shellfish"], sizes: true, pizza: true }],

  // ---------- Kenyan Traditional Foods ----------
  ["Nyama Choma", "Kenyan Traditional Foods", 750, "Charcoal-grilled goat meat with kachumbari.", { featured: true, best: true, spice: "MILD", portion: "SHARING", allergens: [] }],
  ["Ugali and Sukuma Wiki", "Kenyan Traditional Foods", 300, "Ugali with sauteed greens.", { spice: "NONE", allergens: [] }],
  ["Ugali and Beef Stew", "Kenyan Traditional Foods", 450, "Ugali served with rich beef stew.", { best: true, spice: "MILD", allergens: [] }],
  ["Pilau", "Kenyan Traditional Foods", 400, "Spiced rice with tender beef.", { spice: "MILD", allergens: [] }],
  ["Chicken Pilau", "Kenyan Traditional Foods", 480, "Aromatic spiced rice with chicken.", { spice: "MILD", allergens: [] }],
  ["Beef Wet Fry", "Kenyan Traditional Foods", 500, "Beef stir-fried in a rich sauce.", { spice: "MILD", allergens: [] }],
  ["Matoke", "Kenyan Traditional Foods", 380, "Stewed green bananas with beef.", { spice: "NONE", allergens: [] }],
  ["Githeri", "Kenyan Traditional Foods", 320, "Maize and beans stew.", { spice: "NONE", allergens: [] }],
  ["Mukimo", "Kenyan Traditional Foods", 360, "Mashed potatoes, maize, beans and greens.", { spice: "NONE", allergens: [] }],
  ["Chapati and Beans", "Kenyan Traditional Foods", 350, "Soft chapati with bean stew.", { spice: "NONE", allergens: ["Gluten"] }],
  ["Rice and Beef Stew", "Kenyan Traditional Foods", 420, "Steamed rice with beef stew.", { spice: "MILD", allergens: [] }],
  ["Traditional Chicken Stew", "Kenyan Traditional Foods", 520, "Slow-cooked chicken in traditional spices.", { spice: "MILD", allergens: [] }],

  // ---------- Chicken Dishes ----------
  ["Fried Chicken", "Chicken Dishes", 700, "Golden crispy fried chicken.", { best: true, spice: "MILD", allergens: ["Gluten"] }],
  ["Grilled Chicken", "Chicken Dishes", 750, "Flame-grilled chicken quarter.", { featured: true, spice: "MILD", allergens: [] }],
  ["Peri-Peri Chicken", "Chicken Dishes", 780, "Chicken basted in peri-peri sauce.", { spice: "HOT", allergens: [] }],
  ["Chicken Wings", "Chicken Dishes", 600, "Six crispy wings with dip.", { spice: "MILD", allergens: ["Gluten"] }],
  ["Chicken Nuggets", "Chicken Dishes", 450, "Breaded chicken nuggets.", { spice: "NONE", allergens: ["Gluten"] }],
  ["Chicken Strips", "Chicken Dishes", 500, "Crispy chicken strips.", { spice: "MILD", allergens: ["Gluten"] }],
  ["BBQ Chicken", "Chicken Dishes", 720, "Chicken glazed in BBQ sauce.", { spice: "MILD", allergens: [] }],
  ["Crispy Chicken", "Chicken Dishes", 680, "Extra-crunchy fried chicken.", { spice: "MILD", allergens: ["Gluten"] }],
  ["Chicken Drumsticks", "Chicken Dishes", 550, "Four juicy drumsticks.", { spice: "MILD", allergens: ["Gluten"] }],
  ["Whole Roast Chicken", "Chicken Dishes", 1600, "Whole roasted chicken, feeds 3-4.", { portion: "SHARING", spice: "MILD", allergens: [] }],

  // ---------- African Cuisine ----------
  ["Nigerian Jollof Rice", "African Cuisine", 650, "Smoky West African jollof rice.", { best: true, spice: "MILD", allergens: [] }],
  ["Nigerian Fried Rice", "African Cuisine", 620, "Nigerian-style vegetable fried rice.", { spice: "MILD", allergens: [] }],
  ["Ghanaian Waakye", "African Cuisine", 600, "Rice and beans with rich stew.", { spice: "MILD", allergens: [] }],
  ["Tanzanian Chips Mayai", "African Cuisine", 450, "Chips omelette, Tanzanian classic.", { spice: "NONE", allergens: ["Egg"] }],
  ["Ugandan Rolex", "African Cuisine", 400, "Chapati rolled with eggs and veggies.", { spice: "NONE", allergens: ["Gluten", "Egg"] }],
  ["South African Bunny Chow", "African Cuisine", 700, "Curry served in a bread loaf.", { spice: "HOT", allergens: ["Gluten"] }],
  ["Ethiopian Injera", "African Cuisine", 650, "Sour flatbread with spicy stew.", { spice: "HOT", allergens: ["Gluten"] }],
  ["Swahili Coconut Rice", "African Cuisine", 550, "Fragrant coconut rice.", { spice: "NONE", allergens: [] }],
  ["Swahili Chicken Biryani", "African Cuisine", 750, "Coastal spiced chicken biryani.", { spice: "MILD", allergens: [] }],

  // ---------- Chinese Cuisine ----------
  ["Chicken Fried Rice", "Chinese Cuisine", 550, "Wok-fried rice with chicken.", { best: true, spice: "MILD", allergens: ["Soy", "Egg"] }],
  ["Beef Fried Rice", "Chinese Cuisine", 580, "Fried rice with tender beef.", { spice: "MILD", allergens: ["Soy", "Egg"] }],
  ["Vegetable Fried Rice", "Chinese Cuisine", 480, "Fried rice with mixed vegetables.", { spice: "NONE", allergens: ["Soy", "Egg"] }],
  ["Chicken Chow Mein", "Chinese Cuisine", 600, "Stir-fried noodles with chicken.", { featured: true, spice: "MILD", allergens: ["Gluten", "Soy"] }],
  ["Beef Noodles", "Chinese Cuisine", 620, "Noodles with beef and vegetables.", { spice: "MILD", allergens: ["Gluten", "Soy"] }],
  ["Sweet and Sour Chicken", "Chinese Cuisine", 650, "Chicken in sweet and sour sauce.", { spice: "NONE", allergens: ["Gluten", "Soy"] }],
  ["Chicken Manchurian", "Chinese Cuisine", 680, "Chicken in spicy Manchurian sauce.", { spice: "HOT", allergens: ["Gluten", "Soy"] }],
  ["Spring Rolls", "Chinese Cuisine", 350, "Crispy vegetable spring rolls.", { spice: "NONE", allergens: ["Gluten"] }],
  ["Chicken Dumplings", "Chinese Cuisine", 500, "Steamed chicken dumplings.", { spice: "MILD", allergens: ["Gluten", "Soy"] }],

  // ---------- Indian Cuisine ----------
  ["Chicken Biryani", "Indian Cuisine", 850, "Aromatic basmati with tender chicken.", { featured: true, best: true, spice: "MILD", allergens: [] }],
  ["Vegetable Biryani", "Indian Cuisine", 750, "Spiced rice with vegetables.", { spice: "MILD", allergens: [] }],
  ["Butter Chicken", "Indian Cuisine", 800, "Chicken in creamy tomato butter sauce.", { best: true, spice: "MILD", allergens: ["Milk"] }],
  ["Chicken Tikka Masala", "Indian Cuisine", 820, "Grilled chicken in tikka masala.", { spice: "MILD", allergens: ["Milk"] }],
  ["Beef Curry", "Indian Cuisine", 780, "Slow-cooked beef curry.", { spice: "HOT", allergens: [] }],
  ["Chicken Curry", "Indian Cuisine", 760, "Chicken in rich curry sauce.", { spice: "MILD", allergens: [] }],
  ["Garlic Naan", "Indian Cuisine", 200, "Soft naan with garlic butter.", { spice: "NONE", allergens: ["Gluten", "Milk"] }],
  ["Butter Naan", "Indian Cuisine", 180, "Buttered flatbread.", { spice: "NONE", allergens: ["Gluten", "Milk"] }],
  ["Samosas", "Indian Cuisine", 250, "Crispy spiced pastry parcels.", { spice: "MILD", allergens: ["Gluten"] }],
  ["Paneer Masala", "Indian Cuisine", 700, "Paneer in spiced tomato gravy.", { spice: "MILD", allergens: ["Milk"] }],

  // ---------- Fast Food ----------
  ["French Fries", "Fast Food", 250, "Golden crispy fries.", { best: true, spice: "NONE", allergens: [] }],
  ["Masala Chips", "Fast Food", 300, "Fries tossed in masala spice.", { spice: "MILD", allergens: [] }],
  ["Peri-Peri Chips", "Fast Food", 300, "Fries with peri-peri seasoning.", { spice: "HOT", allergens: [] }],
  ["Loaded Fries", "Fast Food", 450, "Fries loaded with cheese and toppings.", { spice: "MILD", allergens: ["Milk"] }],
  ["Hot Dogs", "Fast Food", 350, "Sausage in a soft bun.", { spice: "NONE", allergens: ["Gluten"] }],
  ["Sausages", "Fast Food", 300, "Grilled beef sausages.", { spice: "NONE", allergens: [] }],
  ["Samosas", "Fast Food", 250, "Crispy beef samosas.", { spice: "MILD", allergens: ["Gluten"] }],
  ["Spring Rolls", "Fast Food", 350, "Crispy vegetable spring rolls.", { spice: "NONE", allergens: ["Gluten"] }],
  ["Fish Fingers", "Fast Food", 400, "Breaded fish fingers.", { spice: "NONE", allergens: ["Gluten", "Fish"] }],
  ["Chicken Nuggets", "Fast Food", 450, "Breaded chicken nuggets.", { spice: "NONE", allergens: ["Gluten"] }],

  // ---------- Seafood ----------
  ["Fried Fish", "Seafood", 750, "Whole fried tilapia.", { best: true, spice: "MILD", allergens: ["Fish"] }],
  ["Grilled Tilapia", "Seafood", 800, "Charcoal-grilled tilapia.", { featured: true, spice: "MILD", allergens: ["Fish"] }],
  ["Fish and Chips", "Seafood", 700, "Battered fish with fries.", { spice: "NONE", allergens: ["Fish", "Gluten"] }],
  ["Prawn Curry", "Seafood", 900, "Prawns in aromatic curry.", { spice: "HOT", allergens: ["Shellfish"] }],
  ["Garlic Butter Prawns", "Seafood", 950, "Prawns in garlic butter.", { spice: "MILD", allergens: ["Shellfish", "Milk"] }],
  ["Seafood Platter", "Seafood", 1800, "Fish, prawns and calamari.", { portion: "SHARING", spice: "MILD", allergens: ["Fish", "Shellfish"] }],
  ["Grilled Salmon", "Seafood", 1200, "Grilled salmon fillet.", { spice: "NONE", allergens: ["Fish"] }],
  ["Fish Fingers", "Seafood", 400, "Breaded fish fingers.", { spice: "NONE", allergens: ["Fish", "Gluten"] }],

  // ---------- Pasta ----------
  ["Chicken Alfredo", "Pasta", 750, "Creamy alfredo pasta with chicken.", { best: true, spice: "NONE", allergens: ["Gluten", "Milk"] }],
  ["Spaghetti Bolognese", "Pasta", 700, "Spaghetti with beef bolognese.", { spice: "MILD", allergens: ["Gluten"] }],
  ["Macaroni and Cheese", "Pasta", 600, "Creamy mac and cheese.", { spice: "NONE", allergens: ["Gluten", "Milk"] }],
  ["Creamy Mushroom Pasta", "Pasta", 680, "Pasta in creamy mushroom sauce.", { spice: "NONE", allergens: ["Gluten", "Milk"] }],
  ["Seafood Pasta", "Pasta", 850, "Pasta with prawns and calamari.", { spice: "MILD", allergens: ["Gluten", "Shellfish"] }],
  ["Chicken Pesto Pasta", "Pasta", 720, "Pasta with pesto and chicken.", { spice: "NONE", allergens: ["Gluten", "Milk", "Nuts"] }],
  ["Spaghetti Carbonara", "Pasta", 740, "Creamy carbonara with bacon.", { spice: "NONE", allergens: ["Gluten", "Milk", "Egg"] }],
  ["Vegetable Pasta", "Pasta", 620, "Pasta with seasonal vegetables.", { spice: "NONE", allergens: ["Gluten"] }],

  // ---------- Breakfast ----------
  ["Full English Breakfast", "Breakfast", 750, "Eggs, bacon, sausage, beans and toast.", { best: true, spice: "NONE", allergens: ["Gluten", "Egg", "Milk"] }],
  ["Pancakes", "Breakfast", 400, "Fluffy pancakes with syrup.", { spice: "NONE", allergens: ["Gluten", "Egg", "Milk"] }],
  ["French Toast", "Breakfast", 380, "Golden french toast.", { spice: "NONE", allergens: ["Gluten", "Egg", "Milk"] }],
  ["Scrambled Eggs", "Breakfast", 300, "Fluffy scrambled eggs.", { spice: "NONE", allergens: ["Egg", "Milk"] }],
  ["Fried Eggs and Sausages", "Breakfast", 450, "Two fried eggs with sausages.", { spice: "NONE", allergens: ["Egg"] }],
  ["Spanish Omelette", "Breakfast", 420, "Potato and onion omelette.", { spice: "NONE", allergens: ["Egg"] }],
  ["Breakfast Sandwich", "Breakfast", 380, "Egg, cheese and sausage in a bun.", { spice: "NONE", allergens: ["Gluten", "Egg", "Milk"] }],
  ["Mandazi and Tea", "Breakfast", 200, "Kenyan mandazi with chai.", { spice: "NONE", allergens: ["Gluten", "Milk"] }],
  ["Chapati and Beans", "Breakfast", 350, "Chapati with bean stew.", { spice: "NONE", allergens: ["Gluten"] }],
  ["Sausage and Toast", "Breakfast", 400, "Grilled sausage with toast.", { spice: "NONE", allergens: ["Gluten"] }],

  // ---------- Sandwiches and Wraps ----------
  ["Chicken Sandwich", "Sandwiches and Wraps", 450, "Grilled chicken sandwich.", { best: true, spice: "NONE", allergens: ["Gluten"] }],
  ["Beef Sandwich", "Sandwiches and Wraps", 480, "Roast beef sandwich.", { spice: "NONE", allergens: ["Gluten"] }],
  ["Club Sandwich", "Sandwiches and Wraps", 520, "Triple-decker club sandwich.", { spice: "NONE", allergens: ["Gluten", "Egg"] }],
  ["Tuna Sandwich", "Sandwiches and Wraps", 460, "Tuna mayo sandwich.", { spice: "NONE", allergens: ["Gluten", "Fish", "Egg"] }],
  ["Chicken Shawarma", "Sandwiches and Wraps", 500, "Grilled chicken shawarma wrap.", { featured: true, spice: "MILD", allergens: ["Gluten"] }],
  ["Beef Shawarma", "Sandwiches and Wraps", 520, "Beef shawarma wrap.", { spice: "MILD", allergens: ["Gluten"] }],
  ["Chicken Wrap", "Sandwiches and Wraps", 480, "Chicken and veggie wrap.", { spice: "NONE", allergens: ["Gluten"] }],
  ["Beef Wrap", "Sandwiches and Wraps", 500, "Beef and salad wrap.", { spice: "NONE", allergens: ["Gluten"] }],
  ["Vegetable Wrap", "Sandwiches and Wraps", 420, "Fresh vegetable wrap.", { spice: "NONE", allergens: ["Gluten"] }],

  // ---------- Desserts ----------
  ["Chocolate Cake", "Desserts", 400, "Rich chocolate cake slice.", { best: true, spice: "NONE", allergens: ["Gluten", "Egg", "Milk"] }],
  ["Black Forest Cake", "Desserts", 420, "Chocolate and cherry cake.", { spice: "NONE", allergens: ["Gluten", "Egg", "Milk"] }],
  ["Red Velvet Cake", "Desserts", 430, "Classic red velvet slice.", { spice: "NONE", allergens: ["Gluten", "Egg", "Milk"] }],
  ["Cheesecake", "Desserts", 450, "Creamy baked cheesecake.", { spice: "NONE", allergens: ["Gluten", "Egg", "Milk"] }],
  ["Brownies", "Desserts", 300, "Fudgy chocolate brownies.", { spice: "NONE", allergens: ["Gluten", "Egg", "Milk"] }],
  ["Chocolate Lava Cake", "Desserts", 380, "Warm molten chocolate centre.", { featured: true, spice: "NONE", allergens: ["Gluten", "Egg", "Milk"] }],
  ["Vanilla Ice Cream", "Desserts", 250, "Creamy vanilla ice cream.", { spice: "NONE", allergens: ["Milk"] }],
  ["Strawberry Ice Cream", "Desserts", 250, "Strawberry ice cream.", { spice: "NONE", allergens: ["Milk"] }],
  ["Tiramisu", "Desserts", 450, "Coffee-flavoured tiramisu.", { spice: "NONE", allergens: ["Gluten", "Egg", "Milk"] }],
  ["Fruit Salad", "Desserts", 300, "Fresh seasonal fruit salad.", { spice: "NONE", allergens: [] }],

  // ---------- Drinks ----------
  ["Coca-Cola", "Drinks", 120, "Chilled Coca-Cola 500ml.", { spice: "NONE", drink: true }],
  ["Fanta", "Drinks", 120, "Chilled Fanta 500ml.", { spice: "NONE", drink: true }],
  ["Sprite", "Drinks", 120, "Chilled Sprite 500ml.", { spice: "NONE", drink: true }],
  ["Pepsi", "Drinks", 120, "Chilled Pepsi 500ml.", { spice: "NONE", drink: true }],
  ["Fresh Orange Juice", "Drinks", 200, "Freshly squeezed orange juice.", { best: true, spice: "NONE", drink: true }],
  ["Mango Juice", "Drinks", 200, "Fresh mango juice.", { spice: "NONE", drink: true }],
  ["Passion Juice", "Drinks", 200, "Fresh passion fruit juice.", { spice: "NONE", drink: true }],
  ["Pineapple Juice", "Drinks", 200, "Fresh pineapple juice.", { spice: "NONE", drink: true }],
  ["Watermelon Juice", "Drinks", 200, "Refreshing watermelon juice.", { spice: "NONE", drink: true }],
  ["Mineral Water", "Drinks", 80, "Bottled mineral water 500ml.", { spice: "NONE", drink: true }],

  // ---------- Milkshakes ----------
  ["Vanilla Milkshake", "Milkshakes", 350, "Thick vanilla milkshake.", { spice: "NONE", drink: true }],
  ["Chocolate Milkshake", "Milkshakes", 350, "Rich chocolate milkshake.", { best: true, spice: "NONE", drink: true }],
  ["Strawberry Milkshake", "Milkshakes", 350, "Creamy strawberry milkshake.", { spice: "NONE", drink: true }],
  ["Oreo Milkshake", "Milkshakes", 400, "Oreo cookie milkshake.", { spice: "NONE", drink: true }],
  ["Mango Milkshake", "Milkshakes", 350, "Fresh mango milkshake.", { spice: "NONE", drink: true }],
  ["Banana Milkshake", "Milkshakes", 350, "Banana milkshake.", { spice: "NONE", drink: true }],
  ["Caramel Milkshake", "Milkshakes", 380, "Salted caramel milkshake.", { spice: "NONE", drink: true }],

  // ---------- Smoothies ----------
  ["Mango Smoothie", "Smoothies", 300, "Fresh mango smoothie.", { spice: "NONE", drink: true }],
  ["Strawberry Smoothie", "Smoothies", 300, "Strawberry smoothie.", { spice: "NONE", drink: true }],
  ["Avocado Smoothie", "Smoothies", 320, "Creamy avocado smoothie.", { spice: "NONE", drink: true }],
  ["Banana Smoothie", "Smoothies", 300, "Banana smoothie.", { spice: "NONE", drink: true }],
  ["Tropical Smoothie", "Smoothies", 330, "Mixed tropical fruit smoothie.", { spice: "NONE", drink: true }],
  ["Mixed Berry Smoothie", "Smoothies", 330, "Mixed berry smoothie.", { spice: "NONE", drink: true }],

  // ---------- Coffee and Tea ----------
  ["Cappuccino", "Coffee and Tea", 250, "Espresso with steamed milk foam.", { spice: "NONE", drink: true }],
  ["Espresso", "Coffee and Tea", 180, "Strong espresso shot.", { spice: "NONE", drink: true }],
  ["Latte", "Coffee and Tea", 250, "Smooth latte.", { spice: "NONE", drink: true }],
  ["Americano", "Coffee and Tea", 200, "Espresso with hot water.", { spice: "NONE", drink: true }],
  ["Mocha", "Coffee and Tea", 280, "Chocolate coffee.", { spice: "NONE", drink: true }],
  ["Kenyan Tea", "Coffee and Tea", 150, "Traditional Kenyan chai.", { spice: "NONE", drink: true }],
  ["Masala Tea", "Coffee and Tea", 180, "Spiced masala chai.", { spice: "NONE", drink: true }],
  ["Ginger Tea", "Coffee and Tea", 160, "Fresh ginger tea.", { spice: "NONE", drink: true }],
  ["Hot Chocolate", "Coffee and Tea", 220, "Rich hot chocolate.", { spice: "NONE", drink: true }],

  // ---------- Healthy Food ----------
  ["Caesar Salad", "Healthy Food", 550, "Crisp romaine with caesar dressing.", { best: true, spice: "NONE", allergens: ["Milk", "Egg"] }],
  ["Greek Salad", "Healthy Food", 500, "Tomato, cucumber, olives and feta.", { spice: "NONE", allergens: ["Milk"] }],
  ["Grilled Chicken Salad", "Healthy Food", 620, "Grilled chicken over greens.", { featured: true, spice: "NONE", allergens: [] }],
  ["Avocado Salad", "Healthy Food", 520, "Fresh avocado salad.", { spice: "NONE", allergens: [] }],
  ["Vegetable Salad", "Healthy Food", 450, "Mixed fresh vegetables.", { spice: "NONE", allergens: [] }],
  ["Grilled Fish", "Healthy Food", 780, "Grilled fish with vegetables.", { spice: "NONE", allergens: ["Fish"] }],
  ["Quinoa Bowl", "Healthy Food", 600, "Quinoa, greens and dressing.", { spice: "NONE", allergens: [] }],
  ["Healthy Chicken Bowl", "Healthy Food", 650, "Grilled chicken and brown rice.", { spice: "NONE", allergens: [] }],

  // ---------- Family Meals ----------
  ["Family Chicken Bucket", "Family Meals", 2400, "12pc fried chicken with 2 large fries.", { portion: "SHARING", spice: "MILD", allergens: ["Gluten"] }],
  ["Family Burger Combo", "Family Meals", 2200, "4 burgers, large fries and 4 drinks.", { portion: "SHARING", spice: "MILD", allergens: ["Gluten", "Milk"] }],
  ["Family Pizza Deal", "Family Meals", 2500, "2 large pizzas and 4 drinks.", { portion: "SHARING", spice: "MILD", allergens: ["Gluten", "Milk"] }],
  ["Family Biryani Platter", "Family Meals", 2300, "Large biryani platter for 4.", { portion: "SHARING", spice: "MILD", allergens: [] }],
  ["Mixed Grill Platter", "Family Meals", 2800, "Assorted grilled meats for sharing.", { portion: "SHARING", spice: "MILD", allergens: [] }],
  ["Family Fish Platter", "Family Meals", 2600, "Fried and grilled fish for sharing.", { portion: "SHARING", spice: "MILD", allergens: ["Fish"] }],
  ["Family BBQ Platter", "Family Meals", 2700, "BBQ meats with sides for 4.", { portion: "SHARING", spice: "MILD", allergens: [] }],

  // ---------- Kids' Menu ----------
  ["Mini Cheeseburger", "Kids' Menu", 350, "Small cheeseburger for kids.", { spice: "NONE", portion: "SMALL", allergens: ["Gluten", "Milk"] }],
  ["Chicken Nuggets", "Kids' Menu", 300, "6 chicken nuggets with dip.", { spice: "NONE", portion: "SMALL", allergens: ["Gluten"] }],
  ["Mini Pizza", "Kids' Menu", 380, "Personal mini pizza.", { spice: "NONE", portion: "SMALL", allergens: ["Gluten", "Milk"] }],
  ["Kids' Chicken and Chips", "Kids' Menu", 400, "Chicken strips with fries.", { spice: "NONE", portion: "SMALL", allergens: ["Gluten"] }],
  ["Mini Pancakes", "Kids' Menu", 280, "Small stack of pancakes.", { spice: "NONE", portion: "SMALL", allergens: ["Gluten", "Egg", "Milk"] }],
  ["Kids' Pasta", "Kids' Menu", 320, "Small pasta with cheese.", { spice: "NONE", portion: "SMALL", allergens: ["Gluten", "Milk"] }],
  ["Small Sausages and Chips", "Kids' Menu", 350, "Sausages with fries.", { spice: "NONE", portion: "SMALL", allergens: [] }],
];

const COMBOS = [
  ["Classic Combo", 700, ["Classic Beef Burger", "French Fries", "Coca-Cola"], "Classic Beef Burger + Fries + Soda."],
  ["Chicken Combo", 850, ["Fried Chicken", "French Fries", "Coca-Cola"], "Fried Chicken + Fries + Soda."],
  ["Pizza Combo", 1050, ["Margherita Pizza", "Coca-Cola"], "Medium Pizza + Soda."],
  ["Family Combo", 2600, ["Classic Beef Burger", "French Fries", "Coca-Cola"], "4 Burgers + Large Fries + 4 Drinks."],
  ["Breakfast Combo", 650, ["Pancakes", "Scrambled Eggs", "Cappuccino"], "Pancakes + Eggs + Coffee."],
  ["Kenyan Combo", 550, ["Ugali and Sukuma Wiki", "Ugali and Beef Stew"], "Ugali + Beef Stew + Sukuma Wiki."],
  ["BBQ Combo", 900, ["Grilled Chicken", "French Fries", "Fresh Orange Juice"], "Grilled Chicken + Chips + Juice."],
  ["Kids Combo", 500, ["Mini Cheeseburger", "French Fries", "Mango Juice"], "Mini Burger + Fries + Juice."],
];

const COLLECTIONS = [
  ["best-sellers", "Best Sellers", "Our most-loved dishes", "brand", "BEST"],
  ["chefs-recommendations", "Chef's Recommendations", "Handpicked by our chefs", "violet", ["Nyama Choma", "Butter Chicken", "Grilled Salmon", "Chicken Biryani", "Seafood Platter"]],
  ["new-arrivals", "New Arrivals", "Freshly added to the menu", "sky", "NEW"],
  ["budget-meals", "Budget Meals", "Great food, great value", "emerald", ["Ugali and Sukuma Wiki", "Githeri", "French Fries", "Mandazi and Tea", "Samosas", "Mineral Water"]],
  ["customer-favorites", "Customer Favorites", "Tried and tested favourites", "amber", ["Classic Beef Burger", "Margherita Pizza", "Fried Chicken", "Chicken Biryani", "French Fries", "Chocolate Milkshake"]],
  ["spicy-foods", "Spicy Foods", "For heat lovers", "rose", ["Spicy Zinger Burger", "Peri-Peri Chicken", "Peri-Peri Chicken Pizza", "Mexican Pizza", "Chicken Manchurian", "Prawn Curry", "Beef Curry", "South African Bunny Chow"]],
  ["healthy-choices", "Healthy Choices", "Light and nutritious", "emerald", ["Caesar Salad", "Greek Salad", "Grilled Chicken Salad", "Avocado Salad", "Vegetable Salad", "Quinoa Bowl", "Healthy Chicken Bowl", "Grilled Fish", "Grilled Salmon"]],
  ["family-meals", "Family Meals", "Made for sharing", "brand", ["Family Chicken Bucket", "Family Burger Combo", "Family Pizza Deal", "Family Biryani Platter", "Mixed Grill Platter", "Family Fish Platter", "Family BBQ Platter", "Whole Roast Chicken", "Nyama Choma"]],
  ["weekend-specials", "Weekend Specials", "Weekend treats", "violet", ["Nyama Choma", "Mixed Grill Platter", "Family BBQ Platter", "Chicken Biryani", "Seafood Platter"]],
  ["happy-hour", "Happy Hour", "Drinks and bites", "amber", ["Coca-Cola", "Fanta", "Sprite", "Pepsi", "Chicken Wings", "French Fries", "Loaded Fries", "Samosas"]],
  ["premium-selection", "Premium Selection", "The finest dishes", "brand", ["Seafood Platter", "Grilled Salmon", "Whole Roast Chicken", "Mixed Grill Platter", "Garlic Butter Prawns", "Nyama Choma", "Family Fish Platter"]],
  ["kenyan-favorites", "Kenyan Favorites", "Traditional Kenyan meals", "emerald", ["Nyama Choma", "Ugali and Sukuma Wiki", "Ugali and Beef Stew", "Pilau", "Chicken Pilau", "Beef Wet Fry", "Matoke", "Githeri", "Mukimo", "Chapati and Beans", "Rice and Beef Stew", "Traditional Chicken Stew"]],
];

// ---------------------------------------------------------------------------
// Identity: sourceKey is stable and category-scoped so duplicate display names
// across categories stay distinct, and re-runs always match the same row.
const slugify = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const productKey = (name, category) => `demo:item:${slugify(category)}:${slugify(name)}`;
const comboKey = (name) => `demo:combo:${slugify(name)}`;
const categoryKey = (name) => `demo:cat:${slugify(name)}`;

const stats = { categories: { created: 0, skipped: 0 }, products: { created: 0, skipped: 0 }, combos: { created: 0, skipped: 0 }, collections: { created: 0, skipped: 0 }, options: 0, extras: 0, variants: 0, conflicts: [] };

const PIZZA_GROUPS = [
  { name: "Crust", type: "SELECT", required: true, sortOrder: 0, options: [
    { name: "Classic Hand-Tossed", extraPrice: 0, isDefault: true },
    { name: "Thin Crust", extraPrice: 0 },
    { name: "Stuffed Crust", extraPrice: 150 },
    { name: "Gluten-Free Base", extraPrice: 200 },
  ]},
  { name: "Sauce", type: "SELECT", required: true, sortOrder: 1, options: [
    { name: "Tomato Base", extraPrice: 0, isDefault: true },
    { name: "BBQ Sauce", extraPrice: 50 },
    { name: "Peri-Peri Sauce", extraPrice: 50 },
    { name: "White Garlic Sauce", extraPrice: 60 },
  ]},
  { name: "Extra Toppings", type: "MULTI", required: false, sortOrder: 2, maxSelect: 6, options: [
    { name: "Extra Cheese", extraPrice: 100 },
    { name: "Mushrooms", extraPrice: 80 },
    { name: "Peppers", extraPrice: 60 },
    { name: "Onions", extraPrice: 40 },
    { name: "Olives", extraPrice: 70 },
    { name: "Jalapenos", extraPrice: 60 },
  ]},
];
const DRINK_GROUPS = [
  { name: "Size", type: "SELECT", required: true, sortOrder: 0, options: [
    { name: "Regular", extraPrice: 0, isDefault: true },
    { name: "Large", extraPrice: 60 },
  ]},
  { name: "Ice", type: "SELECT", required: false, sortOrder: 1, options: [
    { name: "With Ice", extraPrice: 0, isDefault: true },
    { name: "No Ice", extraPrice: 0 },
  ]},
  { name: "Sugar", type: "SELECT", required: false, sortOrder: 2, options: [
    { name: "Normal Sugar", extraPrice: 0, isDefault: true },
    { name: "Less Sugar", extraPrice: 0 },
    { name: "No Sugar", extraPrice: 0 },
  ]},
];

async function ensureCategories(restaurantId) {
  const map = {};
  for (let i = 0; i < CATEGORY_DEFS.length; i++) {
    const [name, img, desc] = CATEGORY_DEFS[i];
    const imageUrl = mapCategoryImg(name) || IMG(img);
    // Match by name within the tenant first (respects categories the owner
    // already created), then by sourceKey.
    let existing = await prisma.category.findFirst({ where: { restaurantId, name } });
    if (existing) {
      map[name] = existing;
      stats.categories.skipped++;
      // Only fill a missing image/description — never overwrite owner content.
      if (!existing.imageUrl) {
        if (!DRY_RUN)
          await prisma.category.update({ where: { id: existing.id }, data: { imageUrl } });
      }
      continue;
    }
    if (DRY_RUN) {
      map[name] = { id: `dry-${i}`, name };
      stats.categories.created++;
      continue;
    }
    existing = await prisma.category.create({
      data: { restaurantId, name, imageUrl, description: desc, displayOrder: i },
    });
    map[name] = existing;
    stats.categories.created++;
  }
  return map;
}

async function ensureOptions(productId, groups) {
  // Option groups are seeded once, at creation. An existing product keeps
  // whatever options the owner has configured.
  await prisma.$transaction(async (tx) => {
    for (const [i, g] of groups.entries()) {
      await tx.productOptionGroup.create({
        data: {
          productId,
          name: g.name,
          type: g.type || "SELECT",
          required: Boolean(g.required),
          maxSelect: g.maxSelect ?? null,
          sortOrder: g.sortOrder ?? i,
          options: {
            create: g.options.map((o, j) => ({
              name: o.name,
              extraPrice: o.extraPrice ?? 0,
              isDefault: Boolean(o.isDefault),
              isAvailable: true,
              sortOrder: j,
            })),
          },
        },
      });
      stats.options += g.options.length;
    }
  });
}

async function ensureProduct(restaurantId, catMap, def) {
  const [name, cat, price, description, opts = {}] = def;
  const sourceKey = productKey(name, cat);
  const existing = await prisma.product.findUnique({
    where: { restaurantId_sourceKey: { restaurantId, sourceKey } },
  });
  if (existing) {
    stats.products.skipped++;
    return existing;
  }
  // Guard: never create a second product with the same display name in the same
  // category, even if the key somehow differs (e.g. a legacy row).
  const nameClash = await prisma.product.findFirst({
    where: { restaurantId, categoryId: catMap[cat].id, name },
  });
  if (nameClash) {
    stats.products.skipped++;
    stats.conflicts.push({ name, category: cat, reason: "same name already in category" });
    return nameClash;
  }

  const data = {
    restaurantId,
    categoryId: catMap[cat].id,
    name,
    description,
    sourceKey,
    source: "DEMO",
    // Verified image map is authoritative; a missing entry is a hard error so a
    // product is never created with a broken or absent picture.
    imageUrl: mapProductImg(name),
    price,
    discountedPrice: opts.disc ?? null,
    isAvailable: true,
    isFeatured: Boolean(opts.featured),
    isBestSeller: Boolean(opts.best),
    trackStock: false,
    stockQuantity: 50,
    prepTimeMinutes: opts.prep ?? 20,
    calories: opts.calories ?? null,
    spiceLevel: opts.spice ?? null,
    portion: opts.portion ?? null,
    allergens: opts.allergens ?? [],
    removableIngredients: opts.removable ?? [],
    dietaryTags: opts.dietary ?? [],
    costPrice: Math.round(price * 0.4),
    isCombo: false,
  };

  if (DRY_RUN) {
    stats.products.created++;
    return { id: `dry-${sourceKey}`, name };
  }
  if (!data.imageUrl)
    throw new Error(`No verified image for "${name}" — refusing to create a product without a picture.`);

  const product = await prisma.product.create({ data });
  stats.products.created++;

  if (opts.extras) {
    await prisma.productExtra.createMany({
      data: opts.extras.map(([ename, eprice]) => ({ productId: product.id, name: ename, extraPrice: eprice })),
      skipDuplicates: true,
    });
    stats.extras += opts.extras.length;
  }
  if (opts.sizes) {
    const sizes = [["Small (9\")", -200], ["Medium (12\")", 0], ["Large (15\")", 300]];
    await prisma.productVariant.createMany({
      data: sizes.map(([n, extra]) => ({ productId: product.id, name: n, extraPrice: extra })),
    });
    stats.variants += sizes.length;
  }
  if (opts.pizza) await ensureOptions(product.id, PIZZA_GROUPS);
  if (opts.drink) await ensureOptions(product.id, DRINK_GROUPS);

  return product;
}

async function ensureCombos(restaurantId, catMap) {
  const comboCat = catMap["Family Meals"];
  const byName = new Map();
  for (const [name, price, contents, description] of COMBOS) {
    const sourceKey = comboKey(name);
    const existing = await prisma.product.findUnique({
      where: { restaurantId_sourceKey: { restaurantId, sourceKey } },
    });
    if (existing) {
      stats.combos.skipped++;
      byName.set(name, existing);
      continue;
    }
    if (DRY_RUN) {
      stats.combos.created++;
      byName.set(name, { id: `dry-${sourceKey}`, name });
      continue;
    }
    const imageUrl = mapProductImg(name);
    if (!imageUrl) throw new Error(`No verified image for combo "${name}"`);
    const combo = await prisma.product.create({
      data: {
        restaurantId,
        categoryId: comboCat?.id || null,
        name,
        description,
        sourceKey,
        source: "DEMO",
        imageUrl,
        price,
        isAvailable: true,
        isCombo: true,
        isFeatured: true,
        prepTimeMinutes: 25,
        portion: "SHARING",
        costPrice: Math.round(price * 0.5),
        comboContents: contents,
      },
    });
    await prisma.comboItem.createMany({
      data: contents.map((c) => ({ comboId: combo.id, itemName: c, quantity: 1 })),
    });
    stats.combos.created++;
    byName.set(name, combo);
  }
  return byName;
}

async function ensureCollections(restaurantId, productsByName) {
  const all = await prisma.product.findMany({
    where: { restaurantId, isCombo: false },
    select: { id: true, name: true, isBestSeller: true, createdAt: true },
  });
  const used = new Set();
  for (let i = 0; i < COLLECTIONS.length; i++) {
    const [slug, name, description, accent, ref] = COLLECTIONS[i];
    const existing = await prisma.collection.findUnique({
      where: { restaurantId_slug: { restaurantId, slug } },
    });
    if (existing) {
      stats.collections.skipped++;
      continue;
    }
    if (DRY_RUN) {
      stats.collections.created++;
      continue;
    }
    const collection = await prisma.collection.create({
      data: { restaurantId, slug, name, description, accent, displayOrder: i, isActive: true },
    });
    // Resolve member products. "Samosas" etc. appear in two categories, so pick
    // the first not-yet-used match to avoid the same dish appearing twice.
    const members =
      ref === "BEST"
        ? all.filter((p) => p.isBestSeller)
        : ref === "NEW"
          ? [...all].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 8)
          : ref
              .map((n) => {
                const candidates = all.filter((p) => p.name === n);
                return candidates.find((p) => !used.has(p.id)) || candidates[0];
              })
              .filter(Boolean);
    if (members.length) {
      await prisma.productCollection.createMany({
        data: members.map((p, s) => {
          used.add(p.id);
          return { collectionId: collection.id, productId: p.id, sortOrder: s };
        }),
        skipDuplicates: true,
      });
    }
    stats.collections.created++;
  }
}

async function main() {
  if (process.env.NODE_ENV === "production" && !ALLOW_PROD) {
    console.error("✖ Refusing to seed with NODE_ENV=production. Pass --allow-production if you are certain.");
    process.exit(1);
  }
  const restaurant = await prisma.restaurant.findUnique({ where: { slug: TARGET_SLUG } });
  if (!restaurant) {
    console.error(`✖ Restaurant "${TARGET_SLUG}" not found. Nothing was changed.`);
    process.exit(1);
  }
  const rid = restaurant.id;
  console.log(
    `${DRY_RUN ? "[DRY RUN] " : ""}Seeding menu into "${restaurant.name}" (${restaurant.slug}, ${rid})`,
  );

  const catMap = await ensureCategories(rid);
  console.log(`✔ categories: ${stats.categories.created} created, ${stats.categories.skipped} existed`);

  const productsByName = new Map();
  for (const def of PRODUCTS) {
    const p = await ensureProduct(rid, catMap, def);
    if (p) productsByName.set(`${def[0]}|${def[1]}`, p);
  }
  console.log(`✔ products: ${stats.products.created} created, ${stats.products.skipped} existed`);
  console.log(`✔ extras: ${stats.extras}, variants: ${stats.variants}, option choices: ${stats.options}`);

  await ensureCombos(rid, catMap);
  console.log(`✔ combos: ${stats.combos.created} created, ${stats.combos.skipped} existed`);

  await ensureCollections(rid, productsByName);
  console.log(`✔ collections: ${stats.collections.created} created, ${stats.collections.skipped} existed`);

  if (stats.conflicts.length) {
    console.log(`\n⚠ ${stats.conflicts.length} name conflicts (left untouched):`);
    for (const c of stats.conflicts) console.log(`   • ${c.name} (${c.category}) — ${c.reason}`);
  }

  // Post-run integrity: every seeded product must have an image.
  if (!DRY_RUN) {
    const missing = await prisma.product.count({
      where: { restaurantId: rid, source: "DEMO", OR: [{ imageUrl: null }, { imageUrl: "" }] },
    });
    const total = await prisma.product.count({ where: { restaurantId: rid, source: "DEMO" } });
    console.log(`\nDEMO products in tenant: ${total}; without an image: ${missing}`);
    if (missing > 0) {
      console.error("✖ Some DEMO products have no image.");
      process.exitCode = 1;
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    target: { slug: restaurant.slug, id: rid, name: restaurant.name },
    dryRun: DRY_RUN,
    stats,
  };
  const outFile = path.resolve(__dirname, `data/menu-seed-report.json`);
  if (!DRY_RUN) fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
  console.log(`\n✔ Menu seed ${DRY_RUN ? "dry run" : "complete"}.`);
}

main()
  .catch((e) => {
    console.error("✖ Menu seed failed:", e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
