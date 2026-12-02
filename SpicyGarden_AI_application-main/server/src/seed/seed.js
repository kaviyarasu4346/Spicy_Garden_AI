import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { config } from '../config/env.js';
import Category from '../models/Category.js';
import MenuItem from '../models/MenuItem.js';
import AdminUser from '../models/AdminUser.js';
import RestaurantConfig from '../models/RestaurantConfig.js';

const images = {
  chickenBiryani: 'https://images.unsplash.com/photo-1631515243349-e9cb8ab90514?w=800',
  paneer: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800',
  biryani: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=800',
  curry: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=800',
  indianFood: 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=800',
  butterChicken: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=800',
  naan: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=800',
  noodles: 'https://images.unsplash.com/photo-1505253758473-96b7015fcd40?w=800',
  dessert: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?w=800',
  limeJuice: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=800',
};

function crop(url, params = 'w=800&h=600&fit=crop') {
  return `${url}&${params}`;
}

const categoriesData = [
  { name: 'Starters', description: 'Crispy and flavorful appetizers to kick off your meal', displayOrder: 1 },
  { name: 'Soups', description: 'Warm and comforting soups to soothe your soul', displayOrder: 2 },
  { name: 'Biryani', description: 'Aromatic rice dishes slow-cooked with spices and meat or vegetables', displayOrder: 3 },
  { name: 'Rice', description: 'Fluffy rice preparations to accompany your curries', displayOrder: 4 },
  { name: 'Indian Breads', description: 'Freshly baked breads from our tandoor', displayOrder: 5 },
  { name: 'Gravies', description: 'Rich and creamy curries cooked to perfection', displayOrder: 6 },
  { name: 'Chinese', description: 'Indo-Chinese fusion favorites', displayOrder: 7 },
  { name: 'Desserts', description: 'Sweet treats to end your meal on a high note', displayOrder: 8 },
  { name: 'Beverages', description: 'Refreshing drinks to complement your food', displayOrder: 9 },
  { name: 'Combos', description: 'Value combos for families and groups', displayOrder: 10 },
];

function buildMenuItems(categoryMap) {
  return [
    // Starters
    {
      name: 'Chicken 65',
      description: 'Spicy deep-fried chicken tossed with curry leaves, red chilies, and a blend of South Indian spices.',
      price: 280,
      foodType: 'non-veg',
      spiceLevel: 4,
      ingredients: ['Chicken', 'Red chili powder', 'Curry leaves', 'Ginger', 'Garlic', 'Corn flour', 'Rice flour', 'Yogurt'],
      allergens: ['Gluten'],
      preparationTime: 15,
      image: crop(images.indianFood),
      tags: ['spicy', 'fried', 'south indian', 'appetizer'],
      categoryId: categoryMap['Starters'],
      customisationOptions: [
        { name: 'Portion', options: ['Half', 'Full'], price: 0 },
      ],
    },
    {
      name: 'Paneer Tikka',
      description: 'Marinated cottage cheese cubes grilled to smoky perfection in our tandoor.',
      price: 260,
      foodType: 'veg',
      spiceLevel: 2,
      ingredients: ['Paneer', 'Yogurt', 'Onion', 'Capsicum', 'Tandoori masala', 'Lemon juice'],
      allergens: ['Dairy'],
      preparationTime: 18,
      image: crop(images.paneer, 'w=800&h=600&fit=crop&q=80'),
      tags: ['grilled', 'paneer', 'tandoor', 'appetizer'],
      categoryId: categoryMap['Starters'],
      customisationOptions: [
        { name: 'Spice Level', options: ['Mild', 'Medium', 'Hot'], price: 0 },
      ],
    },
    {
      name: 'Gobi Manchurian',
      description: 'Crispy cauliflower florets tossed in a tangy, sweet and spicy Manchurian sauce.',
      price: 200,
      foodType: 'veg',
      spiceLevel: 3,
      ingredients: ['Cauliflower', 'Corn flour', 'Soy sauce', 'Garlic', 'Ginger', 'Green chili', 'Vinegar'],
      allergens: ['Gluten', 'Soy'],
      preparationTime: 14,
      image: crop(images.indianFood, 'w=800&h=600&fit=crop&q=80'),
      tags: ['indo-chinese', 'cauliflower', 'fried', 'appetizer'],
      categoryId: categoryMap['Starters'],
      customisationOptions: [
        { name: 'Style', options: ['Dry', 'Gravy'], price: 0 },
      ],
    },
    {
      name: 'Fish Fry',
      description: 'Fresh fish fillets marinated in spices and shallow fried until golden and crispy.',
      price: 320,
      foodType: 'non-veg',
      spiceLevel: 3,
      ingredients: ['Fish', 'Red chili powder', 'Turmeric', 'Ginger', 'Garlic', 'Lemon juice', 'Rice flour'],
      allergens: ['Fish'],
      preparationTime: 16,
      image: crop(images.curry, 'w=800&h=600&fit=crop&q=80'),
      tags: ['seafood', 'fried', 'spicy', 'appetizer'],
      categoryId: categoryMap['Starters'],
      customisationOptions: [
        { name: 'Portion', options: ['Half', 'Full'], price: 0 },
      ],
    },
    {
      name: 'Mushroom 65',
      description: 'Juicy button mushrooms coated in a spicy gram flour batter and deep fried with curry leaves.',
      price: 220,
      foodType: 'vegan',
      spiceLevel: 3,
      ingredients: ['Mushroom', 'Gram flour', 'Rice flour', 'Red chili powder', 'Curry leaves', 'Garlic'],
      allergens: [],
      preparationTime: 12,
      image: crop(images.indianFood, 'w=800&h=600&fit=crop&q=90'),
      tags: ['mushroom', 'vegan', 'fried', 'south indian'],
      categoryId: categoryMap['Starters'],
      customisationOptions: [],
    },

    // Soups
    {
      name: 'Tomato Shorba',
      description: 'A velvety smooth tomato soup flavored with cumin, coriander, and a hint of cream.',
      price: 140,
      foodType: 'veg',
      spiceLevel: 1,
      ingredients: ['Tomato', 'Onion', 'Garlic', 'Cumin', 'Coriander', 'Cream', 'Butter'],
      allergens: ['Dairy'],
      preparationTime: 10,
      image: crop(images.curry, 'w=800&h=600&fit=crop&q=75'),
      tags: ['soup', 'tomato', 'creamy', 'mild'],
      categoryId: categoryMap['Soups'],
      customisationOptions: [],
    },
    {
      name: 'Manchow Soup',
      description: 'A spicy Indo-Chinese soup loaded with vegetables and topped with crispy fried noodles.',
      price: 130,
      foodType: 'veg',
      spiceLevel: 3,
      ingredients: ['Mixed vegetables', 'Soy sauce', 'Corn flour', 'Garlic', 'Ginger', 'Vinegar', 'Fried noodles'],
      allergens: ['Gluten', 'Soy'],
      preparationTime: 12,
      image: crop(images.noodles, 'w=800&h=600&fit=crop&q=80'),
      tags: ['soup', 'indo-chinese', 'spicy', 'vegetarian'],
      categoryId: categoryMap['Soups'],
      customisationOptions: [],
    },
    {
      name: 'Mulligatawny',
      description: 'Aromatic South Indian rasam-inspired soup with lentils, tamarind, and traditional spices.',
      price: 120,
      foodType: 'vegan',
      spiceLevel: 2,
      ingredients: ['Lentils', 'Tamarind', 'Turmeric', 'Cumin', 'Mustard seeds', 'Curry leaves', 'Garlic'],
      allergens: [],
      preparationTime: 14,
      image: crop(images.indianFood, 'w=800&h=600&fit=crop&q=85'),
      tags: ['soup', 'south indian', 'lentil', 'vegan'],
      categoryId: categoryMap['Soups'],
      customisationOptions: [],
    },

    // Biryani
    {
      name: 'Chicken Biryani',
      description: 'Fragrant basmati rice layered with tender marinated chicken, saffron, and whole spices, slow-cooked in a sealed pot.',
      price: 320,
      foodType: 'non-veg',
      spiceLevel: 3,
      ingredients: ['Basmati rice', 'Chicken', 'Yogurt', 'Saffron', 'Fried onions', 'Mint', 'Coriander', 'Whole spices'],
      allergens: ['Dairy'],
      preparationTime: 30,
      image: crop(images.chickenBiryani),
      tags: ['biryani', 'chicken', 'rice', 'signature'],
      categoryId: categoryMap['Biryani'],
      customisationOptions: [
        { name: 'Portion', options: ['Regular', 'Large'], price: 120 },
        { name: 'Spice Level', options: ['Mild', 'Medium', 'Hot'], price: 0 },
      ],
    },
    {
      name: 'Mutton Biryani',
      description: 'Succulent bone-in mutton pieces cooked with aromatic rice, saffron, and a blend of Hyderabadi spices.',
      price: 400,
      foodType: 'non-veg',
      spiceLevel: 4,
      ingredients: ['Basmati rice', 'Mutton', 'Yogurt', 'Saffron', 'Fried onions', 'Mint', 'Rose water', 'Whole spices'],
      allergens: ['Dairy'],
      preparationTime: 40,
      image: crop(images.biryani),
      tags: ['biryani', 'mutton', 'rice', 'hyderabadi'],
      categoryId: categoryMap['Biryani'],
      customisationOptions: [
        { name: 'Portion', options: ['Regular', 'Large'], price: 150 },
        { name: 'Spice Level', options: ['Mild', 'Medium', 'Hot'], price: 0 },
      ],
    },
    {
      name: 'Veg Biryani',
      description: 'Fragrant rice layered with mixed vegetables, paneer, and aromatic biryani spices.',
      price: 240,
      foodType: 'veg',
      spiceLevel: 2,
      ingredients: ['Basmati rice', 'Mixed vegetables', 'Paneer', 'Yogurt', 'Saffron', 'Fried onions', 'Mint', 'Whole spices'],
      allergens: ['Dairy'],
      preparationTime: 25,
      image: crop(images.biryani, 'w=800&h=600&fit=crop&q=80'),
      tags: ['biryani', 'vegetarian', 'rice'],
      categoryId: categoryMap['Biryani'],
      customisationOptions: [
        { name: 'Portion', options: ['Regular', 'Large'], price: 100 },
      ],
    },
    {
      name: 'Paneer Biryani',
      description: 'Aromatic basmati rice cooked with soft paneer cubes, herbs, and whole garam masala spices.',
      price: 280,
      foodType: 'veg',
      spiceLevel: 2,
      ingredients: ['Basmati rice', 'Paneer', 'Yogurt', 'Saffron', 'Fried onions', 'Mint', 'Coriander', 'Whole spices'],
      allergens: ['Dairy'],
      preparationTime: 25,
      image: crop(images.paneer, 'w=800&h=600&fit=crop&q=85'),
      tags: ['biryani', 'paneer', 'rice', 'vegetarian'],
      categoryId: categoryMap['Biryani'],
      customisationOptions: [
        { name: 'Portion', options: ['Regular', 'Large'], price: 100 },
      ],
    },

    // Rice
    {
      name: 'Jeera Rice',
      description: 'Fluffy basmati rice tempered with cumin seeds and a touch of ghee.',
      price: 160,
      foodType: 'veg',
      spiceLevel: 0,
      ingredients: ['Basmati rice', 'Cumin seeds', 'Ghee', 'Bay leaf', 'Salt'],
      allergens: ['Dairy'],
      preparationTime: 15,
      image: crop(images.biryani, 'w=800&h=600&fit=crop&q=70'),
      tags: ['rice', 'cumin', 'simple', 'side'],
      categoryId: categoryMap['Rice'],
      customisationOptions: [],
    },
    {
      name: 'Fried Rice',
      description: 'Wok-tossed rice with mixed vegetables, soy sauce, and a hint of garlic and sesame.',
      price: 180,
      foodType: 'veg',
      spiceLevel: 1,
      ingredients: ['Rice', 'Mixed vegetables', 'Soy sauce', 'Garlic', 'Sesame oil', 'Spring onion'],
      allergens: ['Soy', 'Gluten'],
      preparationTime: 12,
      image: crop(images.noodles, 'w=800&h=600&fit=crop&q=75'),
      tags: ['rice', 'indo-chinese', 'vegetarian'],
      categoryId: categoryMap['Rice'],
      customisationOptions: [
        { name: 'Add Protein', options: ['None', 'Egg', 'Chicken', 'Paneer'], price: 60 },
      ],
    },
    {
      name: 'Curd Rice',
      description: 'Cooling tempered curd rice with mustard seeds, curry leaves, and green chilies.',
      price: 140,
      foodType: 'veg',
      spiceLevel: 1,
      ingredients: ['Rice', 'Yogurt', 'Mustard seeds', 'Curry leaves', 'Green chili', 'Ginger', 'Pomegranate'],
      allergens: ['Dairy'],
      preparationTime: 8,
      image: crop(images.indianFood, 'w=800&h=600&fit=crop&q=70'),
      tags: ['rice', 'south indian', 'cooling', 'comfort'],
      categoryId: categoryMap['Rice'],
      customisationOptions: [],
    },

    // Indian Breads
    {
      name: 'Butter Naan',
      description: 'Soft leavened bread from the tandoor, generously brushed with melted butter.',
      price: 80,
      foodType: 'veg',
      spiceLevel: 0,
      ingredients: ['Flour', 'Yogurt', 'Yeast', 'Butter', 'Salt', 'Sugar'],
      allergens: ['Gluten', 'Dairy'],
      preparationTime: 10,
      image: crop(images.naan),
      tags: ['bread', 'tandoor', 'butter', 'classic'],
      categoryId: categoryMap['Indian Breads'],
      customisationOptions: [
        { name: 'Type', options: ['Plain', 'Garlic', 'Cheese'], price: 30 },
      ],
    },
    {
      name: 'Garlic Roti',
      description: 'Whole wheat flatbread infused with garlic and fresh coriander, cooked on a tawa.',
      price: 60,
      foodType: 'veg',
      spiceLevel: 1,
      ingredients: ['Whole wheat flour', 'Garlic', 'Coriander', 'Ghee', 'Salt'],
      allergens: ['Gluten'],
      preparationTime: 8,
      image: crop(images.naan, 'w=800&h=600&fit=crop&q=80'),
      tags: ['bread', 'garlic', 'healthy', 'wheat'],
      categoryId: categoryMap['Indian Breads'],
      customisationOptions: [],
    },
    {
      name: 'Parotta',
      description: 'Flaky, layered South Indian flatbread made from refined flour, pan-fried until golden.',
      price: 70,
      foodType: 'veg',
      spiceLevel: 0,
      ingredients: ['Refined flour', 'Egg', 'Oil', 'Salt', 'Sugar'],
      allergens: ['Gluten', 'Eggs'],
      preparationTime: 12,
      image: crop(images.naan, 'w=800&h=600&fit=crop&q=85'),
      tags: ['bread', 'south indian', 'flaky', 'layered'],
      categoryId: categoryMap['Indian Breads'],
      customisationOptions: [],
    },

    // Gravies
    {
      name: 'Butter Chicken',
      description: 'Tender tandoori chicken pieces simmered in a rich, creamy tomato-butter gravy.',
      price: 340,
      foodType: 'non-veg',
      spiceLevel: 2,
      ingredients: ['Chicken', 'Tomato', 'Butter', 'Cream', 'Kasuri methi', 'Garam masala', 'Ginger', 'Garlic'],
      allergens: ['Dairy'],
      preparationTime: 20,
      image: crop(images.butterChicken),
      tags: ['curry', 'chicken', 'creamy', 'signature', 'mild'],
      categoryId: categoryMap['Gravies'],
      customisationOptions: [
        { name: 'Spice Level', options: ['Mild', 'Medium', 'Hot'], price: 0 },
      ],
    },
    {
      name: 'Paneer Butter Masala',
      description: 'Soft paneer cubes in a luscious tomato-cashew gravy with aromatic spices and butter.',
      price: 280,
      foodType: 'veg',
      spiceLevel: 2,
      ingredients: ['Paneer', 'Tomato', 'Cashew', 'Butter', 'Cream', 'Kasuri methi', 'Garam masala'],
      allergens: ['Dairy', 'Nuts'],
      preparationTime: 18,
      image: crop(images.paneer, 'w=800&h=600&fit=crop&q=80'),
      tags: ['curry', 'paneer', 'creamy', 'popular'],
      categoryId: categoryMap['Gravies'],
      customisationOptions: [
        { name: 'Spice Level', options: ['Mild', 'Medium', 'Hot'], price: 0 },
      ],
    },
    {
      name: 'Chicken Curry',
      description: 'Classic homestyle chicken curry slow-cooked with onions, tomatoes, and Indian spices.',
      price: 280,
      foodType: 'non-veg',
      spiceLevel: 3,
      ingredients: ['Chicken', 'Onion', 'Tomato', 'Ginger', 'Garlic', 'Turmeric', 'Coriander', 'Garam masala'],
      allergens: [],
      preparationTime: 25,
      image: crop(images.curry),
      tags: ['curry', 'chicken', 'homestyle', 'classic'],
      categoryId: categoryMap['Gravies'],
      customisationOptions: [
        { name: 'Spice Level', options: ['Mild', 'Medium', 'Hot'], price: 0 },
      ],
    },
    {
      name: 'Dal Makhani',
      description: 'Black lentils and kidney beans slow-simmered overnight with butter, cream, and spices.',
      price: 220,
      foodType: 'veg',
      spiceLevel: 1,
      ingredients: ['Black lentils', 'Kidney beans', 'Butter', 'Cream', 'Tomato', 'Ginger', 'Garlic', 'Garam masala'],
      allergens: ['Dairy'],
      preparationTime: 15,
      image: crop(images.curry, 'w=800&h=600&fit=crop&q=80'),
      tags: ['curry', 'lentil', 'creamy', 'comfort'],
      categoryId: categoryMap['Gravies'],
      customisationOptions: [],
    },
    {
      name: 'Egg Curry',
      description: 'Hard-boiled eggs in a tangy onion-tomato gravy tempered with mustard seeds and curry leaves.',
      price: 200,
      foodType: 'non-veg',
      spiceLevel: 2,
      ingredients: ['Eggs', 'Onion', 'Tomato', 'Mustard seeds', 'Curry leaves', 'Turmeric', 'Chili powder'],
      allergens: ['Eggs'],
      preparationTime: 15,
      image: crop(images.indianFood, 'w=800&h=600&fit=crop&q=85'),
      tags: ['curry', 'egg', 'south indian', 'homestyle'],
      categoryId: categoryMap['Gravies'],
      customisationOptions: [],
    },

    // Chinese
    {
      name: 'Chilli Chicken',
      description: 'Crispy fried chicken pieces tossed with bell peppers, onions, and a spicy chili-garlic sauce.',
      price: 280,
      foodType: 'non-veg',
      spiceLevel: 4,
      ingredients: ['Chicken', 'Bell pepper', 'Onion', 'Soy sauce', 'Chili sauce', 'Garlic', 'Ginger', 'Vinegar'],
      allergens: ['Gluten', 'Soy'],
      preparationTime: 15,
      image: crop(images.curry, 'w=800&h=600&fit=crop&q=75'),
      tags: ['indo-chinese', 'chicken', 'spicy', 'popular'],
      categoryId: categoryMap['Chinese'],
      customisationOptions: [
        { name: 'Style', options: ['Dry', 'Gravy'], price: 0 },
      ],
    },
    {
      name: 'Hakka Noodles',
      description: 'Stir-fried egg noodles with vegetables and soy-garlic sauce, a Indo-Chinese classic.',
      price: 200,
      foodType: 'non-veg',
      spiceLevel: 2,
      ingredients: ['Noodles', 'Egg', 'Mixed vegetables', 'Soy sauce', 'Garlic', 'Sesame oil', 'Spring onion'],
      allergens: ['Gluten', 'Soy', 'Eggs'],
      preparationTime: 12,
      image: crop(images.noodles, 'w=800&h=600&fit=crop&q=85'),
      tags: ['indo-chinese', 'noodles', 'egg', 'classic'],
      categoryId: categoryMap['Chinese'],
      customisationOptions: [
        { name: 'Add Protein', options: ['None', 'Chicken', 'Paneer'], price: 60 },
      ],
    },
    {
      name: 'Schezwan Fried Rice',
      description: 'Spicy fried rice tossed with schezwan sauce, mixed vegetables, and garlic.',
      price: 200,
      foodType: 'veg',
      spiceLevel: 4,
      ingredients: ['Rice', 'Mixed vegetables', 'Schezwan sauce', 'Garlic', 'Soy sauce', 'Sesame oil'],
      allergens: ['Soy', 'Gluten'],
      preparationTime: 12,
      image: crop(images.noodles, 'w=800&h=600&fit=crop&q=80'),
      tags: ['indo-chinese', 'rice', 'spicy', 'vegetarian'],
      categoryId: categoryMap['Chinese'],
      customisationOptions: [
        { name: 'Add Protein', options: ['None', 'Egg', 'Chicken', 'Paneer'], price: 60 },
      ],
    },

    // Desserts
    {
      name: 'Gulab Jamun',
      description: 'Soft milk-solid dumplings deep-fried and soaked in warm cardamom-scented sugar syrup.',
      price: 120,
      foodType: 'veg',
      spiceLevel: 0,
      ingredients: ['Milk powder', 'Flour', 'Sugar', 'Cardamom', 'Rose water', 'Ghee'],
      allergens: ['Dairy', 'Gluten'],
      preparationTime: 5,
      image: crop(images.dessert),
      tags: ['dessert', 'sweet', 'classic', 'warm'],
      categoryId: categoryMap['Desserts'],
      customisationOptions: [
        { name: 'Portion', options: ['2 Pieces', '4 Pieces'], price: 60 },
      ],
    },
    {
      name: 'Kulfi',
      description: 'Traditional Indian ice cream slow-cooked with milk, saffron, pistachios, and cardamom.',
      price: 140,
      foodType: 'veg',
      spiceLevel: 0,
      ingredients: ['Milk', 'Sugar', 'Saffron', 'Pistachios', 'Cardamom'],
      allergens: ['Dairy', 'Nuts'],
      preparationTime: 3,
      image: crop(images.dessert, 'w=800&h=600&fit=crop&q=80'),
      tags: ['dessert', 'frozen', 'traditional', 'cold'],
      categoryId: categoryMap['Desserts'],
      customisationOptions: [
        { name: 'Flavour', options: ['Classic', 'Pistachio', 'Mango'], price: 0 },
      ],
    },

    // Beverages
    {
      name: 'Fresh Lime Juice',
      description: 'Refreshing lime juice squeezed fresh with a touch of salt, sugar, and mint.',
      price: 80,
      foodType: 'vegan',
      spiceLevel: 0,
      ingredients: ['Lime', 'Sugar', 'Salt', 'Mint', 'Water'],
      allergens: [],
      preparationTime: 5,
      image: crop(images.limeJuice),
      tags: ['beverage', 'refreshing', 'lime', 'cold'],
      categoryId: categoryMap['Beverages'],
      customisationOptions: [
        { name: 'Style', options: ['Sweet', 'Salty', 'Sweet & Salty'], price: 0 },
      ],
    },

    // Combos
    {
      name: 'Family Feast Combo',
      description: 'Feeds 4 people — Chicken Biryani (L), Butter Chicken, Paneer Butter Masala, Naan (4), Gulab Jamun (4), and Fresh Lime Juice (4).',
      price: 1200,
      foodType: 'non-veg',
      spiceLevel: 2,
      ingredients: ['Chicken Biryani', 'Butter Chicken', 'Paneer Butter Masala', 'Butter Naan', 'Gulab Jamun', 'Fresh Lime Juice'],
      allergens: ['Dairy', 'Gluten'],
      preparationTime: 35,
      image: crop(images.biryani, 'w=800&h=600&fit=crop&q=90'),
      tags: ['combo', 'family', 'value', 'popular'],
      categoryId: categoryMap['Combos'],
      customisationOptions: [
        { name: 'Spice Level', options: ['Mild', 'Medium', 'Hot'], price: 0 },
      ],
    },
  ];
}

async function seed() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(config.mongodb.uri);
    console.log('Connected.\n');

    console.log('Clearing existing data...');
    await Promise.all([
      Category.deleteMany({}),
      MenuItem.deleteMany({}),
      AdminUser.deleteMany({}),
      RestaurantConfig.deleteMany({}),
    ]);
    console.log('Cleared.\n');

    console.log('Creating categories...');
    const createdCategories = await Category.insertMany(categoriesData);
    const categoryMap = {};
    createdCategories.forEach((cat) => {
      categoryMap[cat.name] = cat._id;
    });
    console.log(`Created ${createdCategories.length} categories.`);

    console.log('Creating menu items...');
    const menuItems = buildMenuItems(categoryMap);
    const createdItems = await MenuItem.insertMany(menuItems);
    console.log(`Created ${createdItems.length} menu items.`);

    console.log('Creating admin user...');
    const passwordHash = await bcrypt.hash('admin123', 12);
    await AdminUser.create({
      name: 'Super Admin',
      email: 'admin@spicygarden.com',
      passwordHash,
      role: 'SUPER_ADMIN',
      isActive: true,
    });
    console.log('Created admin user (admin@spicygarden.com / admin123).');

    console.log('Creating restaurant config...');
    await RestaurantConfig.create({
      restaurantName: 'Spicy Garden',
      address: '123 MG Road, Bengaluru, Karnataka 560001',
      phone: '+91-80-25551234',
      email: 'info@spicygarden.com',
      taxPercentage: 5,
      defaultPreparationTime: 15,
      kitchenQueueBuffer: 5,
      openingHours: {
        monday: { open: '11:00', close: '23:00' },
        tuesday: { open: '11:00', close: '23:00' },
        wednesday: { open: '11:00', close: '23:00' },
        thursday: { open: '11:00', close: '23:00' },
        friday: { open: '11:00', close: '23:30' },
        saturday: { open: '11:00', close: '23:30' },
        sunday: { open: '11:00', close: '23:00' },
      },
      receiptSettings: { print: true, email: false, qr: false },
      paymentSettings: { cashAtCounter: true },
    });
    console.log('Created restaurant config.');

    console.log('\nSeed complete!');
    console.log('Admin login: admin@spicygarden.com / admin123');
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
}

seed();
