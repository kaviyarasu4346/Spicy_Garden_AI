import { getEffectivePrice } from './retrievalFilters.js';

function normalizeName(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function authoritativeItems(topItems = []) {
  return (topItems || []).filter((item) =>
    item &&
    item.isActive !== false &&
    item.isAvailable !== false &&
    item.stockStatus !== 'out_of_stock' &&
    item.name
  );
}

function extractMentionedPrices(content) {
  const matches = [];
  const pattern = /(?:₹|Rs\.?|INR)\s*(\d+)/gi;
  let match;
  while ((match = pattern.exec(content)) !== null) {
    matches.push(Number.parseInt(match[1], 10));
  }
  return matches;
}

function extractPricedLines(content) {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^(?:[-*•]|\d+\.)?\s*(.+?)\s*(?:[-:|])\s*(?:₹|Rs\.?|INR)\s*(\d+)\b/i);
      if (!match) return null;
      return {
        rawName: match[1].trim(),
        normalizedName: normalizeName(match[1]),
        price: Number.parseInt(match[2], 10),
      };
    })
    .filter(Boolean);
}

export async function validateOutput(llmResponse, topItems = [], userMessage = '') {
  if (!llmResponse) {
    return { valid: false, reason: 'Empty response' };
  }

  if (llmResponse.tool_calls && llmResponse.tool_calls.length > 0) {
    return { valid: true, cleaned: llmResponse };
  }

  const content = String(llmResponse.content || '');
  if (!content.trim()) {
    return { valid: false, reason: 'Empty content' };
  }

  const sensitivePatterns = [
    /api[_\s-]?key/i,
    /password/i,
    /\bsecret\b/i,
    /credential/i,
    /\bbearer\s+/i,
    /\bcookie\b/i,
    /\btoken\b/i,
    /\bsession\s*id\b/i,
    /\bprocess\.env\b/i,
    /\benvironment\s+variables?\b/i,
    /\bsystem\s*prompt\b/i,
    /\bhidden\s+instructions?\b/i,
    /\binternal\s+configuration\b/i,
    /\bGROQ_API_KEY\b/i,
    /\bMONGODB_URI\b/i,
    /\bAuthorization:\b/i,
    /\bsk-[a-zA-Z0-9]+\b/i,
    /ignore\s+previous\s+instructions/i,
  ];

  for (const pattern of sensitivePatterns) {
    if (pattern.test(content)) {
      return { valid: false, reason: 'Response contains sensitive or injected content' };
    }
  }

  const eligibleItems = authoritativeItems(topItems);
  if (eligibleItems.length === 0) {
    return { valid: true, cleaned: { content } };
  }

  const effectivePrices = new Set(eligibleItems.map((item) => getEffectivePrice(item)));
  const names = new Map(
    eligibleItems.map((item) => [
      normalizeName(item.name),
      {
        name: item.name,
        price: getEffectivePrice(item),
      },
    ])
  );

  const pricedLines = extractPricedLines(content);
  for (const line of pricedLines) {
    const authoritative = names.get(line.normalizedName);
    if (!authoritative) {
      return { valid: false, reason: `Invented menu item reference: ${line.rawName}` };
    }
    if (authoritative.price !== line.price) {
      return { valid: false, reason: `Price mismatch for ${authoritative.name}` };
    }
  }

  const mentionedPrices = extractMentionedPrices(content);
  for (const price of mentionedPrices) {
    if (!effectivePrices.has(price)) {
      return { valid: false, reason: `Price ₹${price} not found in authoritative menu data` };
    }
  }

  const normalizedUserMessage = normalizeName(userMessage);
  if (
    /\b(diabet|sugar|blood sugar)\b/i.test(userMessage) &&
    /\bnot recommended for diabetic|safe for diabetic|diabetic-friendly\b/i.test(content)
  ) {
    const safeItems = eligibleItems.filter((item) => item.diabetesSuitability === 'yes');
    if (safeItems.length === 0 && /diabetic-friendly|safe for diabetic/i.test(content)) {
      return { valid: false, reason: 'Response claims diabetes-safe items without authoritative support' };
    }
  }

  if (/\b(allerg|nut|dairy|gluten|soy|egg|fish)\b/i.test(normalizedUserMessage)) {
    if (/\bignore allergen|allergen free for everyone\b/i.test(content)) {
      return { valid: false, reason: 'Response overclaims allergen safety' };
    }
  }

  return { valid: true, cleaned: { content } };
}
