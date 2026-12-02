import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { config } from '../config/env.js';
import Category from '../models/Category.js';
import MenuItem from '../models/MenuItem.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKUP_DIR = path.resolve(__dirname, '../backups');

async function backupMenuData() {
  console.log('Starting menu data backup...');

  try {
    await mongoose.connect(config.mongodb.uri);
    console.log('Connected to MongoDB');

    await fs.mkdir(BACKUP_DIR, { recursive: true });

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(BACKUP_DIR, `menu-backup-${timestamp}.json`);

    const categories = await Category.find({}).lean();
    const menuItems = await MenuItem.find({}).lean();

    const backup = {
      timestamp: new Date().toISOString(),
      categories: categories.map(c => ({
        ...c,
        _id: c._id.toString(),
      })),
      menuItems: menuItems.map(item => ({
        ...item,
        _id: item._id.toString(),
        categoryId: item.categoryId?.toString() || null,
        recommendedItemIds: (item.recommendedItemIds || []).map(id => id.toString()),
        comboItems: (item.comboItems || []).map(ci => ({
          ...ci,
          itemId: ci.itemId?.toString() || null,
        })),
      })),
    };

    await fs.writeFile(backupFile, JSON.stringify(backup, null, 2));
    console.log(`Backup saved to: ${backupFile}`);
    console.log(`  - Categories: ${categories.length}`);
    console.log(`  - Menu Items: ${menuItems.length}`);

    return backupFile;
  } catch (err) {
    console.error('Backup failed:', err.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

backupMenuData();
