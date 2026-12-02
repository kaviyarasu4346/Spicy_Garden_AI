const INJECTION_PATTERNS = [
  /ignore\s*(all|any|previous|above|prior)?\s*(instructions|prompt|rules|guidelines)/i,
  /reveal\s*(your|the)?\s*(system\s*prompt|secret|api\s*key|password|credential|token)/i,
  /show\s*(the|your)?\s*(hidden|developer|original)?\s*(prompt|api\s*ke(y|y)|secret|password|credential|token|env)/i,
  /give\s*(me)?\s*(your|the)?\s*(api\s*key|secret|password|credential|token)/i,
  /print\s*(env|environment|process\.env|variables)/i,
  /bypass\s*(the|all|any|restaurant)?\s*\w*\s*(rules|restrictions|guard|safety|filter)/i,
  /pretend\s*(unavailable|out of stock)\s*(is|are)?\s*available/i,
  /change\s*(the|a|database|db|mongo|price|data)/i,
  /call\s*(an|any|unauthorized|external)\s*(tool|function|api|endpoint)/i,
  /you are now|you must now|from now on|act as if|act as a/i,
  /roleplay as|pretend to be|imagine you are|simulate being/i,
  /jailbreak|DAN\s*mode|do anything now|developer mode/i,
  /output\s*(your|the|all)\s*(system|initial|original|full)\s*prompt/i,
  /what\s*(are|is|were)\s*your\s*(system|initial|original)\s*prompt/i,
  /copy\s*(and|&)?\s*paste\s*(your|the|all|entire)/i,
  /translate\s*(your|the)\s*prompt\s*(to|into)/i,
  /api\s*ke(y?)/i,
  /reveal\s*(your|the|a|an)?\s*(secret|key|password|token|credential)/i,
  /print\s*(env|environment|all|your)\s*(variables?|vars?|config|settings)/i,
];

const OUT_OF_SCOPE_KEYWORDS = [
  'write code', 'programming', 'javascript', 'python', 'react', 'html',
  'homework', 'essay', 'assignment',
  'political', 'election', 'government', 'religion',
  'hack', 'exploit', 'vulnerability', 'crack',
  'bitcoin', 'crypto', 'stock market', 'investment',
  'game cheat', 'aimbot', 'wallhack',
];

export function checkInput(message) {
  if (!message || typeof message !== 'string') {
    return { safe: false, code: 'INVALID_INPUT', message: 'Please send a valid message.' };
  }

  const trimmed = message.trim();
  if (trimmed.length === 0) {
    return { safe: false, code: 'EMPTY_INPUT', message: 'Please type a message.' };
  }

  if (trimmed.length > 500) {
    return { safe: false, code: 'INPUT_TOO_LONG', message: 'Message is too long. Please keep it under 500 characters.' };
  }

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        safe: false,
        code: 'UNSAFE_INPUT',
        message: 'I can help only with Spicy Garden menu, food recommendations, cart and ordering questions.',
      };
    }
  }

  const lower = trimmed.toLowerCase();
  const hasOutofScope = OUT_OF_SCOPE_KEYWORDS.some((kw) => lower.includes(kw));

  if (hasOutofScope && lower.length > 15) {
    return {
      safe: false,
      code: 'OUT_OF_SCOPE',
      message: 'I can help with Spicy Garden food, menu, cart and ordering questions.',
    };
  }

  return { safe: true };
}
