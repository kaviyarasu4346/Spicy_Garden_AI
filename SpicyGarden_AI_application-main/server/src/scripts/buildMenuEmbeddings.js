import 'dotenv/config';
import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { generateEmbeddingsForAll } from '../services/embedding.js';

async function run() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(config.mongodb.uri);
    console.log('Connected.\n');

    console.log('Generating TF-IDF embeddings for all active menu items...');
    const result = await generateEmbeddingsForAll();

    console.log(`Processed ${result.count} items.`);
    console.log(`Vocabulary size: ${result.vocabulary.length} terms.`);

    console.log('\nEmbedding generation complete!');
    process.exit(0);
  } catch (err) {
    console.error('Embedding generation failed:', err);
    process.exit(1);
  }
}

run();
