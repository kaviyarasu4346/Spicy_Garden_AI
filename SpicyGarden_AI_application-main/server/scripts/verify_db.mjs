import mongoose from 'mongoose';
import '../src/config/env.js';
import MenuItem from '../src/models/MenuItem.js';
import Category from '../src/models/Category.js';

const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/spicy_garden';
await mongoose.connect(uri);
console.log('Connected to MongoDB');

const schema = MenuItem.schema;
const spicePath = schema.path('spiceLevel');
console.log('spiceLevel instance:', spicePath.instance);
console.log('spiceLevel validators:', spicePath.validators.map(v => ({ type: v.type, min: v.min, max: v.max })));

const total = await MenuItem.countDocuments({ isActive: true });
console.log('Total active items:', total);

const spiceDist = await MenuItem.aggregate([
  { $match: { isActive: true } },
  { $group: { _id: '$spiceLevel', count: { $sum: 1 } } },
  { $sort: { _id: 1 } }
]);
console.log('Spice level distribution:', JSON.stringify(spiceDist));

const sampleItems = await MenuItem.find({ isActive: true })
  .select('name spiceLevel foodType price discountPrice diabetesSuitability allergens ingredients description')
  .limit(15).lean();
console.log('\nSample items:');
sampleItems.forEach(i => console.log(`  ${i.name} | spice=${i.spiceLevel} | ${i.foodType} | ₹${i.discountPrice || i.price} | diabetes=${i.diabetesSuitability} | allergens=${JSON.stringify(i.allergens)}`));

const diabetesItems = await MenuItem.find({ isActive: true, diabetesSuitability: 'yes' })
  .select('name diabetesSuitability nutritionVerified spiceLevel price').lean();
console.log('\nDiabetes-suitable items:', diabetesItems.length);
diabetesItems.forEach(i => console.log(`  ${i.name} | spice=${i.spiceLevel} | ₹${i.discountPrice || i.price} | nutritionVerified=${i.nutritionVerified}`));

const cats = await Category.find({}).lean();
console.log('\nCategories:', cats.map(c => c.name).join(', '));

// Check what items have "medium" in name/description for verifying medium spice level
const mediumMentions = await MenuItem.find({
  isActive: true,
  $or: [
    { name: { $regex: /medium/i } },
    { description: { $regex: /medium/i } }
  ]
}).select('name spiceLevel description').lean();
console.log('\nItems with "medium" in name/desc:', mediumMentions.length);
mediumMentions.forEach(i => console.log(`  ${i.name} | spice=${i.spiceLevel} | ${(i.description || '').substring(0, 80)}`));

// Check items with discountPrice
const discountItems = await MenuItem.find({
  isActive: true,
  discountPrice: { $gt: 0, $lt: '$price' }
}).select('name price discountPrice').lean();
console.log('\nItems with valid discountPrice:', discountItems.length);
discountItems.forEach(i => console.log(`  ${i.name} | ₹${i.price} → ₹${i.discountPrice}`));

await mongoose.disconnect();
