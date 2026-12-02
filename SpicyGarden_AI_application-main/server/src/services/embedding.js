import MenuItem from '../models/MenuItem.js';
import { buildRagText } from './menuRagDocument.js';
import { isRetrievalEligible } from './retrievalFilters.js';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'is', 'it', 'as', 'be', 'was', 'are',
  'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will',
  'would', 'could', 'should', 'may', 'might', 'shall', 'can', 'this',
  'that', 'these', 'those', 'i', 'you', 'he', 'she', 'we', 'they',
  'me', 'him', 'her', 'us', 'them', 'my', 'your', 'his', 'its',
  'our', 'their', 'what', 'which', 'who', 'whom', 'when', 'where',
  'why', 'how', 'all', 'each', 'every', 'both', 'few', 'more', 'most',
  'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same',
  'so', 'than', 'too', 'very', 'just', 'about', 'above', 'after',
  'again', 'also', 'any', 'because', 'before', 'between', 'come',
  'during', 'into', 'through', 'until', 'while', 'out', 'up', 'down',
  'off', 'over', 'under', 'further', 'then', 'once', 'here', 'there',
]);

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

export function buildVocabulary(corpus) {
  const docFreq = new Map();
  const termSet = new Set();

  for (const doc of corpus) {
    const terms = new Set(tokenize(doc));
    for (const term of terms) {
      termSet.add(term);
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
    }
  }

  const vocabulary = [...termSet].sort();
  const vocabIndex = new Map();
  vocabulary.forEach((term, i) => vocabIndex.set(term, i));

  const N = corpus.length;
  const idf = new Array(vocabulary.length);
  for (let i = 0; i < vocabulary.length; i++) {
    const term = vocabulary[i];
    const df = docFreq.get(term) || 0;
    idf[i] = Math.log((N + 1) / (df + 1)) + 1;
  }

  return { vocabulary, vocabIndex, idf };
}

export function computeEmbedding(text, vocabIndex, idf) {
  const tokens = tokenize(text);
  const tf = new Map();

  for (const token of tokens) {
    tf.set(token, (tf.get(token) || 0) + 1);
  }

  const dim = idf.length;
  const vector = new Array(dim).fill(0);

  let normSq = 0;
  for (const [term, count] of tf) {
    const idx = vocabIndex.get(term);
    if (idx !== undefined) {
      const tfVal = 1 + Math.log(count);
      const val = tfVal * idf[idx];
      vector[idx] = val;
      normSq += val * val;
    }
  }

  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < dim; i++) {
      vector[i] /= norm;
    }
  }

  return vector;
}

export function cosineSimilarity(a, b) {
  if (!a || !b || a.length === 0 || b.length === 0) return 0;

  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

async function persistEmbeddingsForAll() {
  const items = await MenuItem.find({ isActive: true }).lean();

  if (items.length === 0) {
    return { count: 0, vocabulary: [], idf: [], vocabIndex: new Map() };
  }

  const corpus = items.map((item) => {
    return buildRagText(item);
  });

  const { vocabulary, vocabIndex, idf } = buildVocabulary(corpus);

  for (let i = 0; i < items.length; i++) {
    try {
      const embedding = computeEmbedding(corpus[i], vocabIndex, idf);
      await MenuItem.findByIdAndUpdate(items[i]._id, {
        embedding,
        ragText: corpus[i],
        embeddingModel: 'tfidf-v1',
        embeddingStatus: 'completed',
        embeddingError: '',
        embeddingUpdatedAt: new Date(),
      });
    } catch (err) {
      await MenuItem.findByIdAndUpdate(items[i]._id, {
        embeddingStatus: 'failed',
        embeddingError: err.message,
        embeddingUpdatedAt: new Date(),
      });
    }
  }

  return { count: items.length, vocabulary, idf, vocabIndex };
}

let _cachedIndex = null;
let _initializationPromise = null;
let _rebuildPromise = null;
let _requestedGeneration = 0;
let _publishedGeneration = 0;

function buildIndexSnapshot(items) {
  const corpus = items.map((item) => item.ragText || buildRagText(item));
  const { vocabulary, vocabIndex, idf } = buildVocabulary(corpus);
  const indexedItems = items.map((item, index) => ({
    ...item,
    ragText: corpus[index],
    embedding: computeEmbedding(corpus[index], vocabIndex, idf),
  }));

  return {
    items: indexedItems,
    corpus,
    vocabulary,
    vocabIndex,
    idf,
    updatedAt: Date.now(),
  };
}

async function loadIndexSnapshot() {
  const items = await MenuItem.find({ isActive: true }).lean();
  return buildIndexSnapshot(items);
}

export async function getCachedIndex() {
  if (_cachedIndex) return _cachedIndex;
  if (_rebuildPromise) return _rebuildPromise.then(() => _cachedIndex);
  if (!_initializationPromise) {
    _initializationPromise = loadIndexSnapshot()
      .then((snapshot) => {
        _cachedIndex = snapshot;
        return snapshot;
      })
      .finally(() => {
        _initializationPromise = null;
      });
  }
  return _initializationPromise;
}

export function invalidateCache() {
  _cachedIndex = null;
}

export function requestIndexRebuild() {
  _requestedGeneration += 1;
  if (_rebuildPromise) return _rebuildPromise;

  _rebuildPromise = (async () => {
    let summary = null;
    while (_publishedGeneration < _requestedGeneration) {
      const targetGeneration = _requestedGeneration;
      summary = await persistEmbeddingsForAll();
      const snapshot = await loadIndexSnapshot();
      _cachedIndex = snapshot;
      _publishedGeneration = targetGeneration;
    }
    return summary;
  })().finally(() => {
    _rebuildPromise = null;
  });

  return _rebuildPromise;
}

export function generateEmbeddingsForAll() {
  return requestIndexRebuild();
}

export function getIndexStateForTests() {
  return {
    index: _cachedIndex,
    initializing: Boolean(_initializationPromise),
    rebuilding: Boolean(_rebuildPromise),
    requestedGeneration: _requestedGeneration,
    publishedGeneration: _publishedGeneration,
  };
}

export function resetIndexStateForTests() {
  _cachedIndex = null;
  _initializationPromise = null;
  _rebuildPromise = null;
  _requestedGeneration = 0;
  _publishedGeneration = 0;
}

export function searchEmbeddings(query, topK = 5, filters = {}) {
  const index = _cachedIndex;
  if (!index || index.items.length === 0) return [];

  const queryEmbedding = computeEmbedding(query, index.vocabIndex, index.idf);

  let candidates = index.items.map((item, i) => ({
    ...item,
    score: cosineSimilarity(queryEmbedding, index.items[i].embedding || []),
    _idx: i,
  }));

  candidates = candidates.filter((candidate) => isRetrievalEligible(candidate, filters));

  candidates.sort((a, b) => b.score - a.score);

  return candidates.slice(0, topK);
}
