import 'dotenv/config';
import mongoose from 'mongoose';
import { config } from '../config/env.js';
import Category from '../models/Category.js';
import MenuItem from '../models/MenuItem.js';

const CATEGORIES = [
  { name: 'Starters', description: 'Crispy and flavorful appetizers to begin your meal', displayOrder: 1 },
  { name: 'Soups', description: 'Warm and comforting soups', displayOrder: 2 },
  { name: 'Biryani', description: 'Aromatic rice dishes with rich flavors', displayOrder: 3 },
  { name: 'Rice', description: 'Plain and flavored rice dishes', displayOrder: 4 },
  { name: 'Indian Breads', description: 'Freshly baked traditional breads', displayOrder: 5 },
  { name: 'Gravies', description: 'Rich and creamy curry dishes', displayOrder: 6 },
  { name: 'Chinese', description: 'Indo-Chinese favorites', displayOrder: 7 },
  { name: 'Desserts', description: 'Sweet treats to end your meal', displayOrder: 8 },
  { name: 'Beverages', description: 'Refreshing drinks and traditional beverages', displayOrder: 9 },
  { name: 'Combos', description: 'Value combo meals', displayOrder: 10 },
];

const MENU_ITEMS = [
  // ─── STARTERS (6) ───
  {
    categoryIndex: 0, name: 'Chicken 65', description: 'Spicy deep-fried chicken tossed with curry leaves and red chilies',
    price: 180, foodType: 'non-veg', spiceLevel: 4, preparationTime: 15,
    ingredients: ['Chicken', 'Red chilies', 'Curry leaves', 'Ginger', 'Garlic', 'Corn flour'],
    allergens: ['Gluten'], tags: ['spicy', 'crispy', 'popular'], calories: 280,
    healthClassification: 'not_healthy', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['starter', 'snack'], isBestSeller: true,
  },
  {
    categoryIndex: 0, name: 'Paneer Tikka', description: 'Marinated cottage cheese grilled in tandoor with bell peppers',
    price: 160, foodType: 'veg', spiceLevel: 2, preparationTime: 15,
    ingredients: ['Paneer', 'Bell peppers', 'Onion', 'Yogurt', 'Spices'],
    allergens: ['Dairy'], tags: ['grilled', 'popular'], calories: 220,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'not_reviewed',
    mealTypes: ['starter', 'snack'], isBestSeller: true,
  },
  {
    categoryIndex: 0, name: 'Gobi Manchurian', description: 'Crispy cauliflower florets tossed in tangy Manchurian sauce',
    price: 140, foodType: 'veg', spiceLevel: 3, preparationTime: 12,
    ingredients: ['Cauliflower', 'Corn flour', 'Soy sauce', 'Garlic', 'Ginger', 'Green chilies'],
    allergens: ['Gluten', 'Soy'], tags: ['crispy', 'indo-chinese'], calories: 250,
    healthClassification: 'not_healthy', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['starter', 'snack'],
  },
  {
    categoryIndex: 0, name: 'Chicken Lollipop', description: 'Juicy chicken winglets marinated and deep-fried to perfection',
    price: 190, foodType: 'non-veg', spiceLevel: 3, preparationTime: 18,
    ingredients: ['Chicken wings', 'Soy sauce', 'Ginger', 'Garlic', 'Corn flour', 'Red food color'],
    allergens: ['Gluten', 'Soy'], tags: ['crispy', 'indulgent'], calories: 320,
    healthClassification: 'not_healthy', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['starter', 'snack'],
  },
  {
    categoryIndex: 0, name: 'Veg Spring Rolls', description: 'Crunchy rolls filled with mixed vegetables and served with sweet chili sauce',
    price: 120, foodType: 'veg', spiceLevel: 1, preparationTime: 10,
    ingredients: ['Cabbage', 'Carrot', 'Spring onion', 'Spring roll sheet', 'Corn flour'],
    allergens: ['Gluten'], tags: ['crispy'], calories: 190,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'not_reviewed',
    mealTypes: ['starter', 'snack'],
  },
  {
    categoryIndex: 0, name: 'Fish Amritsari', description: 'Batter-fried river fish with traditional Punjabi spices',
    price: 220, foodType: 'non-veg', spiceLevel: 2, preparationTime: 15,
    ingredients: ['Fish', 'Gram flour', 'Ajwain', 'Lemon', 'Spices'],
    allergens: ['Gluten', 'Fish'], tags: ['crispy', 'punjabi'], calories: 290,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'not_reviewed',
    mealTypes: ['starter'],
  },

  // ─── SOUPS (4) ───
  {
    categoryIndex: 1, name: 'Tomato Shorba', description: 'Silky smooth tomato soup tempered with cumin and fresh cream',
    price: 90, foodType: 'veg', spiceLevel: 1, preparationTime: 10,
    ingredients: ['Tomatoes', 'Onion', 'Cumin', 'Fresh cream', 'Butter'],
    allergens: ['Dairy'], tags: ['creamy', 'light'], calories: 120,
    healthClassification: 'moderate', calorieType: 'low', diabetesSuitability: 'not_reviewed',
    mealTypes: ['starter', 'lunch', 'dinner'],
  },
  {
    categoryIndex: 1, name: 'Chicken clear soup', description: 'Light and flavorful clear broth with tender chicken pieces',
    price: 110, foodType: 'non-veg', spiceLevel: 1, preparationTime: 12,
    ingredients: ['Chicken', 'Carrot', 'Celery', 'Onion', 'Black pepper'],
    allergens: [], tags: ['light', 'healthy'], calories: 80,
    healthClassification: 'healthy', calorieType: 'low', diabetesSuitability: 'yes', nutritionVerified: true,
    mealTypes: ['starter', 'lunch', 'dinner'],
  },
  {
    categoryIndex: 1, name: 'Mushroom Soup', description: 'Creamy mushroom soup with herbs and a hint of garlic',
    price: 100, foodType: 'veg', spiceLevel: 0, preparationTime: 10,
    ingredients: ['Mushrooms', 'Onion', 'Garlic', 'Fresh cream', 'Thyme'],
    allergens: ['Dairy'], tags: ['creamy', 'earthy'], calories: 130,
    healthClassification: 'moderate', calorieType: 'low', diabetesSuitability: 'not_reviewed',
    mealTypes: ['starter', 'lunch', 'dinner'],
  },
  {
    categoryIndex: 1, name: 'Sweet Corn Soup', description: 'Classic sweet corn soup with vegetables and black pepper',
    price: 85, foodType: 'veg', spiceLevel: 0, preparationTime: 10,
    ingredients: ['Sweet corn', 'Carrot', 'Beans', 'Corn flour', 'Black pepper'],
    allergens: ['Gluten'], tags: ['light', 'mild'], calories: 110,
    healthClassification: 'moderate', calorieType: 'low', diabetesSuitability: 'not_reviewed',
    mealTypes: ['starter', 'lunch', 'dinner'],
  },

  // ─── BIRYANI (6) ───
  {
    categoryIndex: 2, name: 'Chicken Dum Biryani', description: 'Fragrant basmati rice layered with tender chicken and slow-cooked dum style',
    price: 250, foodType: 'non-veg', spiceLevel: 3, preparationTime: 30,
    ingredients: ['Basmati rice', 'Chicken', 'Yogurt', 'Fried onions', 'Mint', 'Saffron', 'Whole spices'],
    allergens: ['Dairy'], tags: ['aromatic', 'popular', 'house special'], calories: 520,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'], isBestSeller: true,
  },
  {
    categoryIndex: 2, name: 'Mutton Biryani', description: 'Rich and aromatic biryani with succulent mutton pieces',
    price: 320, foodType: 'non-veg', spiceLevel: 3, preparationTime: 40,
    ingredients: ['Basmati rice', 'Mutton', 'Yogurt', 'Fried onions', 'Saffron', 'Whole spices'],
    allergens: ['Dairy'], tags: ['aromatic', 'premium'], calories: 580,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 2, name: 'Veg Biryani', description: 'Fragrant rice cooked with mixed vegetables and aromatic spices',
    price: 180, foodType: 'veg', spiceLevel: 2, preparationTime: 25,
    ingredients: ['Basmati rice', 'Mixed vegetables', 'Yogurt', 'Fried onions', 'Mint', 'Whole spices'],
    allergens: ['Dairy'], tags: ['aromatic', 'filling'], calories: 380,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 2, name: 'Paneer Biryani', description: 'Aromatic rice with soft paneer cubes and garden vegetables',
    price: 200, foodType: 'veg', spiceLevel: 2, preparationTime: 25,
    ingredients: ['Basmati rice', 'Paneer', 'Mixed vegetables', 'Yogurt', 'Saffron', 'Whole spices'],
    allergens: ['Dairy'], tags: ['aromatic', 'protein-rich'], calories: 420,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 2, name: 'Prawn Biryani', description: 'Coastal-style biryani with succulent prawns and coastal spices',
    price: 300, foodType: 'non-veg', spiceLevel: 3, preparationTime: 35,
    ingredients: ['Basmati rice', 'Prawns', 'Coconut', 'Fried onions', 'Curry leaves', 'Whole spices'],
    allergens: ['Shellfish'], tags: ['aromatic', 'coastal'], calories: 480,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 2, name: 'Egg Biryani', description: 'Fragrant rice layered with boiled eggs and aromatic masala',
    price: 170, foodType: 'non-veg', spiceLevel: 2, preparationTime: 25,
    ingredients: ['Basmati rice', 'Eggs', 'Yogurt', 'Fried onions', 'Mint', 'Whole spices'],
    allergens: ['Dairy', 'Eggs'], tags: ['aromatic', 'affordable'], calories: 400,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },

  // ─── RICE (4) ───
  {
    categoryIndex: 3, name: 'Jeera Rice', description: 'Fluffy basmati rice tempered with cumin and ghee',
    price: 100, foodType: 'veg', spiceLevel: 0, preparationTime: 15,
    ingredients: ['Basmati rice', 'Cumin', 'Ghee', 'Bay leaf'],
    allergens: ['Dairy'], tags: ['simple', 'aromatic'], calories: 300,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 3, name: 'Peas Pulao', description: 'Fragrant rice with sweet green peas and mild spices',
    price: 110, foodType: 'veg', spiceLevel: 0, preparationTime: 15,
    ingredients: ['Basmati rice', 'Green peas', 'Cumin', 'Ghee', 'Whole spices'],
    allergens: ['Dairy'], tags: ['mild', 'filling'], calories: 310,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 3, name: 'Curd Rice', description: 'Cooling yogurt rice tempered with mustard seeds and curry leaves',
    price: 90, foodType: 'veg', spiceLevel: 0, preparationTime: 5,
    ingredients: ['Rice', 'Yogurt', 'Mustard seeds', 'Curry leaves', 'Ginger'],
    allergens: ['Dairy'], tags: ['cooling', 'comfort', 'light'], calories: 220,
    healthClassification: 'healthy', calorieType: 'moderate', diabetesSuitability: 'yes', nutritionVerified: true,
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 3, name: 'Ghee Rice', description: 'Rich and aromatic rice cooked in pure ghee with whole spices',
    price: 120, foodType: 'veg', spiceLevel: 0, preparationTime: 15,
    ingredients: ['Basmati rice', 'Ghee', 'Cashews', 'Raisins', 'Whole spices'],
    allergens: ['Dairy', 'Nuts'], tags: ['rich', 'aromatic'], calories: 350,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },

  // ─── INDIAN BREADS (5) ───
  {
    categoryIndex: 4, name: 'Butter Naan', description: 'Soft tandoori bread brushed with butter',
    price: 50, foodType: 'veg', spiceLevel: 0, preparationTime: 8,
    ingredients: ['Maida', 'Yogurt', 'Butter', 'Yeast'],
    allergens: ['Gluten', 'Dairy'], tags: ['soft', 'classic'], calories: 260,
    healthClassification: 'not_healthy', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 4, name: 'Garlic Naan', description: 'Naan topped with minced garlic and fresh coriander',
    price: 55, foodType: 'veg', spiceLevel: 1, preparationTime: 8,
    ingredients: ['Maida', 'Yogurt', 'Butter', 'Garlic', 'Coriander'],
    allergens: ['Gluten', 'Dairy'], tags: ['aromatic', 'classic'], calories: 270,
    healthClassification: 'not_healthy', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 4, name: 'Tandoori Roti', description: 'Whole wheat bread baked in clay tandoor',
    price: 40, foodType: 'veg', spiceLevel: 0, preparationTime: 7,
    ingredients: ['Whole wheat flour', 'Water', 'Salt'],
    allergens: ['Gluten'], tags: ['healthy', 'classic', 'fiber'], calories: 180,
    healthClassification: 'healthy', calorieType: 'moderate', diabetesSuitability: 'yes', nutritionVerified: true,
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 4, name: 'Cheese Naan', description: 'Naan stuffed with melted mozzarella cheese',
    price: 70, foodType: 'veg', spiceLevel: 0, preparationTime: 10,
    ingredients: ['Maida', 'Cheese', 'Yogurt', 'Butter'],
    allergens: ['Gluten', 'Dairy'], tags: ['cheesy', 'indulgent'], calories: 320,
    healthClassification: 'not_healthy', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 4, name: 'Laccha Paratha', description: 'Multi-layered flaky whole wheat paratha',
    price: 45, foodType: 'veg', spiceLevel: 0, preparationTime: 8,
    ingredients: ['Whole wheat flour', 'Ghee', 'Salt'],
    allergens: ['Gluten', 'Dairy'], tags: ['flaky', 'layered'], calories: 250,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },

  // ─── GRAVIES (10) ───
  {
    categoryIndex: 5, name: 'Butter Chicken', description: 'Tender chicken in rich tomato-butter gravy with cream',
    price: 240, foodType: 'non-veg', spiceLevel: 2, preparationTime: 20,
    ingredients: ['Chicken', 'Tomatoes', 'Butter', 'Cream', 'Cashews', 'Spices'],
    allergens: ['Dairy', 'Nuts'], tags: ['creamy', 'popular', 'mild'], calories: 420,
    healthClassification: 'not_healthy', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'], isBestSeller: true,
  },
  {
    categoryIndex: 5, name: 'Paneer Butter Masala', description: 'Soft paneer cubes in velvety tomato-butter gravy',
    price: 200, foodType: 'veg', spiceLevel: 2, preparationTime: 15,
    ingredients: ['Paneer', 'Tomatoes', 'Butter', 'Cream', 'Cashews', 'Spices'],
    allergens: ['Dairy', 'Nuts'], tags: ['creamy', 'popular'], calories: 380,
    healthClassification: 'not_healthy', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'], isBestSeller: true,
  },
  {
    categoryIndex: 5, name: 'Chicken Tikka Masala', description: 'Grilled chicken tikka simmered in spiced tomato gravy',
    price: 230, foodType: 'non-veg', spiceLevel: 3, preparationTime: 20,
    ingredients: ['Chicken', 'Tomatoes', 'Onion', 'Cream', 'Spices'],
    allergens: ['Dairy'], tags: ['popular', 'spicy'], calories: 400,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 5, name: 'Dal Makhani', description: 'Slow-cooked black lentils in rich butter and cream',
    price: 170, foodType: 'veg', spiceLevel: 1, preparationTime: 20,
    ingredients: ['Black lentils', 'Kidney beans', 'Butter', 'Cream', 'Tomatoes'],
    allergens: ['Dairy'], tags: ['creamy', 'comfort', 'protein-rich'], calories: 350,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'not_reviewed',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 5, name: 'Palak Paneer', description: 'Cottage cheese cubes in smooth spinach gravy',
    price: 180, foodType: 'veg', spiceLevel: 1, preparationTime: 15,
    ingredients: ['Paneer', 'Spinach', 'Onion', 'Garlic', 'Cream'],
    allergens: ['Dairy'], tags: ['healthy', 'green', 'iron-rich'], calories: 280,
    healthClassification: 'healthy', calorieType: 'moderate', diabetesSuitability: 'yes', nutritionVerified: true,
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 5, name: 'Chicken Curry', description: 'Classic homestyle chicken curry with aromatic spices',
    price: 210, foodType: 'non-veg', spiceLevel: 3, preparationTime: 25,
    ingredients: ['Chicken', 'Onion', 'Tomatoes', 'Ginger', 'Garlic', 'Spices'],
    allergens: [], tags: ['homestyle', 'classic'], calories: 360,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'not_reviewed',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 5, name: 'Chole Masala', description: 'Spicy and tangy chickpea curry - a North Indian classic',
    price: 160, foodType: 'veg', spiceLevel: 3, preparationTime: 20,
    ingredients: ['Chickpeas', 'Onion', 'Tomatoes', 'Ginger', 'Garlic', 'Chole masala'],
    allergens: [], tags: ['protein-rich', 'fiber', 'punjabi'], calories: 300,
    healthClassification: 'healthy', calorieType: 'moderate', diabetesSuitability: 'yes', nutritionVerified: true,
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 5, name: 'Mutton Rogan Josh', description: 'Aromatic Kashmiri-style slow-cooked mutton in rich gravy',
    price: 310, foodType: 'non-veg', spiceLevel: 3, preparationTime: 35,
    ingredients: ['Mutton', 'Yogurt', 'Onion', 'Kashmiri chilies', 'Whole spices'],
    allergens: ['Dairy'], tags: ['premium', 'aromatic', 'kashmiri'], calories: 480,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 5, name: 'Malai Kofta', description: 'Deep-fried paneer-potato dumplings in creamy cashew gravy',
    price: 190, foodType: 'veg', spiceLevel: 0, preparationTime: 20,
    ingredients: ['Paneer', 'Potato', 'Cashews', 'Cream', 'Corn flour'],
    allergens: ['Dairy', 'Nuts', 'Gluten'], tags: ['creamy', 'indulgent'], calories: 400,
    healthClassification: 'not_healthy', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 5, name: 'Egg Curry', description: 'Hard-boiled eggs in spiced onion-tomato gravy',
    price: 150, foodType: 'non-veg', spiceLevel: 2, preparationTime: 15,
    ingredients: ['Eggs', 'Onion', 'Tomatoes', 'Spices', 'Coriander'],
    allergens: ['Eggs'], tags: ['protein-rich', 'homestyle'], calories: 280,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'not_reviewed',
    mealTypes: ['lunch', 'dinner'],
  },

  // ─── CHINESE (5) ───
  {
    categoryIndex: 6, name: 'Hakka Noodles', description: 'Stir-fried noodles with mixed vegetables in Indo-Chinese style',
    price: 140, foodType: 'veg', spiceLevel: 2, preparationTime: 12,
    ingredients: ['Noodles', 'Cabbage', 'Carrot', 'Spring onion', 'Soy sauce', 'Vinegar'],
    allergens: ['Gluten', 'Soy'], tags: ['indo-chinese', 'filling'], calories: 340,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner', 'snack'],
  },
  {
    categoryIndex: 6, name: 'Chicken Fried Rice', description: 'Wok-tossed rice with chicken, vegetables, and soy sauce',
    price: 170, foodType: 'non-veg', spiceLevel: 1, preparationTime: 12,
    ingredients: ['Rice', 'Chicken', 'Egg', 'Carrot', 'Beans', 'Soy sauce'],
    allergens: ['Gluten', 'Soy', 'Eggs'], tags: ['wok-tossed', 'filling'], calories: 400,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 6, name: 'Veg Manchurian Gravy', description: 'Veg balls in tangy Manchurian gravy with garlic and ginger',
    price: 150, foodType: 'veg', spiceLevel: 2, preparationTime: 15,
    ingredients: ['Cabbage', 'Carrot', 'Corn flour', 'Soy sauce', 'Garlic', 'Ginger'],
    allergens: ['Gluten', 'Soy'], tags: ['tangy', 'indo-chinese'], calories: 280,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 6, name: 'Chilli Chicken', description: 'Spicy Indo-Chinese chicken with bell peppers and onions',
    price: 200, foodType: 'non-veg', spiceLevel: 4, preparationTime: 15,
    ingredients: ['Chicken', 'Bell peppers', 'Onion', 'Soy sauce', 'Green chilies', 'Corn flour'],
    allergens: ['Gluten', 'Soy'], tags: ['spicy', 'indo-chinese', 'popular'], calories: 350,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },
  {
    categoryIndex: 6, name: 'Schezwan Fried Rice', description: 'Fiery fried rice tossed in homemade Schezwan sauce',
    price: 160, foodType: 'veg', spiceLevel: 4, preparationTime: 12,
    ingredients: ['Rice', 'Mixed vegetables', 'Schezwan sauce', 'Soy sauce', 'Garlic'],
    allergens: ['Gluten', 'Soy'], tags: ['spicy', 'fiery'], calories: 370,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['lunch', 'dinner'],
  },

  // ─── DESSERTS (5) ───
  {
    categoryIndex: 7, name: 'Gulab Jamun', description: 'Soft milk-solid dumplings soaked in cardamom-flavored sugar syrup',
    price: 80, foodType: 'veg', spiceLevel: 0, preparationTime: 5,
    ingredients: ['Milk powder', 'Maida', 'Sugar', 'Cardamom', 'Ghee'],
    allergens: ['Gluten', 'Dairy'], tags: ['sweet', 'classic', 'popular'], calories: 280,
    healthClassification: 'not_healthy', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['dessert'], isBestSeller: true,
  },
  {
    categoryIndex: 7, name: 'Rasmalai', description: 'Delicate cottage cheese patties in saffron-flavored thickened milk',
    price: 100, foodType: 'veg', spiceLevel: 0, preparationTime: 5,
    ingredients: ['Paneer', 'Milk', 'Saffron', 'Cardamom', 'Pistachios'],
    allergens: ['Dairy', 'Nuts'], tags: ['sweet', 'rich', 'bengali'], calories: 300,
    healthClassification: 'not_healthy', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['dessert'],
  },
  {
    categoryIndex: 7, name: 'Kulfi', description: 'Traditional Indian ice cream with cardamom, pistachios, and saffron',
    price: 70, foodType: 'veg', spiceLevel: 0, preparationTime: 5,
    ingredients: ['Milk', 'Sugar', 'Cardamom', 'Pistachios', 'Saffron'],
    allergens: ['Dairy', 'Nuts'], tags: ['frozen', 'traditional'], calories: 220,
    healthClassification: 'not_healthy', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['dessert', 'snack'],
  },
  {
    categoryIndex: 7, name: 'Gajar Ka Halwa', description: 'Warm carrot pudding slow-cooked with milk, ghee, and cardamom',
    price: 90, foodType: 'veg', spiceLevel: 0, preparationTime: 5,
    ingredients: ['Carrots', 'Milk', 'Ghee', 'Sugar', 'Cardamom', 'Cashews'],
    allergens: ['Dairy', 'Nuts'], tags: ['warm', 'winter', 'classic'], calories: 310,
    healthClassification: 'not_healthy', calorieType: 'high', diabetesSuitability: 'no',
    mealTypes: ['dessert'],
  },
  {
    categoryIndex: 7, name: 'Phirni', description: 'Creamy ground rice pudding set in earthen cups with pistachios',
    price: 75, foodType: 'veg', spiceLevel: 0, preparationTime: 5,
    ingredients: ['Ground rice', 'Milk', 'Sugar', 'Cardamom', 'Pistachios'],
    allergens: ['Dairy', 'Nuts'], tags: ['creamy', 'mughlai'], calories: 230,
    healthClassification: 'not_healthy', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['dessert'],
  },

  // ─── BEVERAGES (4) ───
  {
    categoryIndex: 8, name: 'Masala Chai', description: 'Traditional Indian spiced tea brewed with milk and fresh ginger',
    price: 40, foodType: 'veg', spiceLevel: 0, preparationTime: 5,
    ingredients: ['Tea leaves', 'Milk', 'Ginger', 'Cardamom', 'Cinnamon', 'Sugar'],
    allergens: ['Dairy'], tags: ['warm', 'traditional', 'refreshing'], calories: 80,
    healthClassification: 'moderate', calorieType: 'low', diabetesSuitability: 'not_reviewed',
    mealTypes: ['drink', 'breakfast'],
  },
  {
    categoryIndex: 8, name: 'Mango Lassi', description: 'Chilled yogurt-based drink blended with ripe Alphonso mango',
    price: 70, foodType: 'veg', spiceLevel: 0, preparationTime: 5,
    ingredients: ['Yogurt', 'Mango', 'Sugar', 'Cardamom'],
    allergens: ['Dairy'], tags: ['chilled', 'refreshing', 'popular'], calories: 180,
    healthClassification: 'moderate', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['drink'], isBestSeller: true,
  },
  {
    categoryIndex: 8, name: 'Fresh Lime Soda', description: 'Freshly squeezed lime with soda, sweet or salty',
    price: 40, foodType: 'veg', spiceLevel: 0, preparationTime: 3,
    ingredients: ['Lime', 'Soda', 'Sugar', 'Salt'],
    allergens: [], tags: ['refreshing', 'light', 'summer'], calories: 60,
    healthClassification: 'healthy', calorieType: 'low', diabetesSuitability: 'yes', nutritionVerified: true,
    mealTypes: ['drink'],
  },
  {
    categoryIndex: 8, name: 'Rose Milk', description: 'Chilled milk infused with rose syrup and garnished with nuts',
    price: 60, foodType: 'veg', spiceLevel: 0, preparationTime: 3,
    ingredients: ['Milk', 'Rose syrup', 'Sugar', 'Pistachios'],
    allergens: ['Dairy', 'Nuts'], tags: ['chilled', 'floral'], calories: 160,
    healthClassification: 'not_healthy', calorieType: 'moderate', diabetesSuitability: 'no',
    mealTypes: ['drink'],
  },

  // ─── COMBOS (1) ───
  {
    categoryIndex: 9, name: 'Thali Meal', description: 'Complete meal: 2 rotis + dal + sabzi + rice + raita + salad',
    price: 250, foodType: 'veg', spiceLevel: 2, preparationTime: 20,
    ingredients: ['Roti', 'Dal', 'Seasonal sabzi', 'Rice', 'Raita', 'Salad'],
    allergens: ['Gluten', 'Dairy'], tags: ['value', 'complete meal', 'filling'], calories: 650,
    healthClassification: 'moderate', calorieType: 'high', diabetesSuitability: 'not_reviewed',
    mealTypes: ['lunch', 'dinner'], isBestSeller: true,
  },
];

async function seedMenuData() {
  console.log('Starting menu seed (50 items)...');

  try {
    await mongoose.connect(config.mongodb.uri);
    console.log('Connected to MongoDB');

    // Clear existing data
    const catDel = await Category.deleteMany({});
    const itemDel = await MenuItem.deleteMany({});
    console.log(`Cleared ${catDel.deletedCount} categories and ${itemDel.deletedCount} menu items`);

    // Insert categories
    const createdCategories = await Category.insertMany(CATEGORIES);
    console.log(`Created ${createdCategories.length} categories`);

    // Build a name-to-id map for combos
    const categoryNameMap = {};
    createdCategories.forEach((cat, i) => {
      categoryNameMap[i] = cat._id;
    });

    // Prepare items with resolved categoryId
    const itemsToInsert = MENU_ITEMS.map(item => {
      const { categoryIndex, ...rest } = item;
      return {
        ...rest,
        categoryId: categoryNameMap[categoryIndex],
        isAvailable: true,
        isActive: true,
        stockStatus: 'in_stock',
      };
    });

    const createdItems = await MenuItem.insertMany(itemsToInsert);
    console.log(`Created ${createdItems.length} menu items`);

    // Set up combo item references
    const thali = createdItems.find(i => i.name === 'Thali Meal');
    if (thali) {
      const dalMakhani = createdItems.find(i => i.name === 'Dal Makhani');
      const jeeraRice = createdItems.find(i => i.name === 'Jeera Rice');
      const butterNaan = createdItems.find(i => i.name === 'Butter Naan');
      const gulabJamun = createdItems.find(i => i.name === 'Gulab Jamun');

      if (dalMakhani && jeeraRice && butterNaan && gulabJamun) {
        await MenuItem.findByIdAndUpdate(thali._id, {
          comboItems: [
            { itemId: dalMakhani._id, name: dalMakhani.name, quantity: 1 },
            { itemId: jeeraRice._id, name: jeeraRice.name, quantity: 1 },
            { itemId: butterNaan._id, name: butterNaan.name, quantity: 2 },
            { itemId: gulabJamun._id, name: gulabJamun.name, quantity: 1 },
          ],
        });
        console.log('Configured Thali Meal combo items');
      }
    }

    // Set up recommendation relationships
    const recommendations = {
      'Chicken Dum Biryani': ['Butter Chicken', 'Raita', 'Gulab Jamun'],
      'Paneer Butter Masala': ['Butter Naan', 'Jeera Rice', 'Gulab Jamun'],
      'Butter Chicken': ['Garlic Naan', 'Chicken Dum Biryani', 'Rasmalai'],
      'Chicken 65': ['Chicken Fried Rice', 'Chilli Chicken', 'Mango Lassi'],
      'Gulab Jamun': ['Butter Chicken', 'Paneer Butter Masala', 'Masala Chai'],
    };

    for (const [itemName, recNames] of Object.entries(recommendations)) {
      const item = createdItems.find(i => i.name === itemName);
      if (!item) continue;
      const recIds = recNames
        .map(name => createdItems.find(i => i.name === name)?._id)
        .filter(Boolean);
      if (recIds.length > 0) {
        await MenuItem.findByIdAndUpdate(item._id, { recommendedItemIds: recIds });
      }
    }
    console.log('Configured recommendation relationships');

    // Summary
    const summary = {};
    for (const item of createdItems) {
      const cat = CATEGORIES[MENU_ITEMS[createdItems.indexOf(item)]?.categoryIndex];
      const catName = cat?.name || 'Unknown';
      summary[catName] = (summary[catName] || 0) + 1;
    }
    console.log('\nSeed summary:');
    Object.entries(summary).forEach(([cat, count]) => {
      console.log(`  ${cat}: ${count} items`);
    });
    console.log(`\nTotal: ${createdItems.length} items`);

  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

seedMenuData();
