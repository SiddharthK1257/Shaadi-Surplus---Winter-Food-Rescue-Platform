const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { region } = require('../config/aws');

let bedrockClient;

// Event type mapping for AI extraction
const EVENT_TYPE_KEYWORDS = {
  wedding: ['wedding', 'shaadi', 'marriage', 'bridal', 'reception', 'anniversary', 'nikah', 'mehndi', 'sangeet'],
  christmas: ['christmas', 'christmas party', 'christmas day', 'santa', 'santa claus', 'holiday', 'festive', 'gift exchange'],
  newYear: ['new year', 'new year eve', 'nye', 'countdown', 'new years eve', '2026', '2025', '2027'],
  lohri: ['lohri', 'lohri celebration', 'punjabi', 'winter harvest', 'bonfire', 'pind', 'village'],
  'makar sankranti': ['makar sankranti', 'pongal', 'ugadi', 'harvest festival', 'maghi', 'saur ui', 'winter solstice'],
  'community feast': ['community feast', 'community dinner', 'mass feeding', 'public event', 'langar', 'langar sarkar', 'charity dinner', 'community gathering'],
};

function detectEventType(rawInput) {
  if (!rawInput) return 'Other';
  const text = rawInput.trim().toLowerCase();

  // Check for each event type keyword
  for (const [eventType, keywords] of Object.entries(EVENT_TYPE_KEYWORDS)) {
    if (keywords.some((k) => text.includes(k))) {
      return eventType.charAt(0).toUpperCase() + eventType.slice(1);
    }
  }

  return 'Other';
}

function hasAwsCredentials() {
  return Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);
}

function getBedrockClient() {
  if (!bedrockClient) {
    bedrockClient = new BedrockRuntimeClient({ region });
  }
  return bedrockClient;
}

/**
 * Extract food details from natural language using Bedrock AI when configured,
 * falling back cleanly to deterministic demo extraction when offline/unconfigured.
 */
async function extractFoodDetails(rawInput, options = {}) {
  if (!hasAwsCredentials()) {
    const demo = extractFoodDetailsDemo(rawInput);
    return {
      ...demo,
      usedBedrock: false,
      fallback: true,
      message: 'Using smart local extraction (AWS Bedrock credentials not configured)'
    };
  }

  const client = getBedrockClient();
  const prompt = `Extract the following food donation details from this natural language description. Return ONLY a valid JSON object with these exact fields: foodName (string), category (string), foodType ("VEG", "NON_VEG", or "MIXED"), estimatedServings (number), pickupLocation (string or null), availabilityDeadline (string or null, ISO 8601 format), storageInformation (string or null), missingFields (array of strings).

  CRITICAL RULES:
  1. Never invent a location or expiry deadline - if not present, use null
  2. If information is missing, add it to the missingFields array
  3. Never mark food as safe for distribution based on AI output alone
  4. Return ONLY the JSON object, no conversational text, no explanations

  Input: "${rawInput}"`;

  const modelId = options.modelId || process.env.BEDROCK_MODEL_ID || 'anthropic.claude-3-5-sonnet-20240620-v1:0';
  const payload = {
    anthropic_version: 'bedrock-2023-05-31',
    max_tokens: 1000,
    temperature: 0,
    messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
  };

  try {
    const command = new InvokeModelCommand({
      modelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(payload),
    });
    const response = await client.send(command);
    const responseBody = JSON.parse(Buffer.from(response.body).toString('utf8'));
    const textContent = responseBody.content?.[0]?.text || '';
    const parsed = JSON.parse(textContent);

    const estimatedServings =
      typeof parsed.estimatedServings === 'number' && parsed.estimatedServings > 0
        ? parsed.estimatedServings
        : 0;
    const pickupLocation =
      typeof parsed.pickupLocation === 'string' && parsed.pickupLocation.trim().length > 0
        ? parsed.pickupLocation.trim()
        : null;
    const availabilityDeadline =
      typeof parsed.availabilityDeadline === 'string' &&
      /^\d{4}-\d{2}-\d{2}T/.test(parsed.availabilityDeadline.trim())
        ? parsed.availabilityDeadline.trim()
        : null;
    const storageInformation =
      typeof parsed.storageInformation === 'string' ? parsed.storageInformation.trim() : '';

    const detectedEventType = detectEventType(rawInput);

    const validated = {
      foodName: typeof parsed.foodName === 'string' ? parsed.foodName.trim() : null,
      category: typeof parsed.category === 'string' ? parsed.category.trim() : 'Uncategorized',
      foodType:
        typeof parsed.foodType === 'string' && ['VEG', 'NON_VEG', 'MIXED'].includes(parsed.foodType)
          ? parsed.foodType.trim()
          : 'VEG',
      estimatedServings,
      totalServings: estimatedServings,
      pickupLocation,
      availabilityDeadline,
      safePickupDeadline: availabilityDeadline,
      storageInformation,
      storageConditions: storageInformation,
      missingFields: Array.isArray(parsed.missingFields) ? parsed.missingFields : [],
      // Winter campaign event type detection
      eventType: detectedEventType,
    };

    return {
      success: true,
      ...validated,
      usedBedrock: true,
      aiValidated: true,
      message: 'AI extraction completed with validation',
    };
  } catch (error) {
    console.error('Bedrock AI extraction error:', error.message);
    return {
      ...extractFoodDetailsDemo(rawInput),
      usedBedrock: false,
      fallback: true,
      error: error.message,
      message: 'AI service unavailable, using local extraction',
    };
  }
}

/**
 * Deterministic fallback extraction for natural language food descriptions
 */
function extractFoodDetailsDemo(rawInput) {
  const text = rawInput.trim();
  const lower = text.toLowerCase();

  const itemRegex =
    /(\d+)\s*(?:plates?|portions?|servings?|boxes?|bowls?|kg)?\s*(?:of\s+)?([a-zA-Z][a-zA-Z\s]{1,35}?)(?=(?:,|\band\b|\bnear\b|\bat\b|\bfrom\b|\bbefore\b|\bby\b|\.|$))/gi;
  const foodItems = [];
  let match;
  while ((match = itemRegex.exec(text)) !== null) {
    const count = parseInt(match[1], 10);
    const name = match[2].trim().replace(/\s+/g, ' ');
    if (count > 0 && name.length >= 2) {
      foodItems.push({
        name: name.replace(/\b\w/g, (c) => c.toUpperCase()),
        servings: count,
      });
    }
  }

  let totalServings = foodItems.reduce((sum, item) => sum + item.servings, 0);
  if (totalServings === 0) {
    const numMatch = text.match(/(\d+)\s*(?:plates?|portions?|servings?|people|guests)/i);
    if (numMatch) {
      totalServings = parseInt(numMatch[1], 10);
    }
  }

  const nonVegKeywords = ['chicken', 'mutton', 'fish', 'egg', 'prawn', 'meat', 'keema', 'non-veg', 'non veg'];
  const vegKeywords = ['veg', 'vegetable', 'paneer', 'dal', 'roti', 'naan', 'chana', 'aloo', 'gobi', 'rice', 'biryani', 'pulao', 'sabzi'];
  const hasNonVeg = nonVegKeywords.some((k) => lower.includes(k));
  const hasVeg = vegKeywords.some((k) => lower.includes(k));
  let foodType = '';
  if (hasNonVeg && hasVeg) {
    foodType = 'MIXED';
  } else if (hasNonVeg) {
    foodType = 'NON_VEG';
  } else if (hasVeg) {
    foodType = 'VEG';
  }

  const locationMatch = text.match(/(?:near|at|from)\s+([A-Za-z0-9 ,'-]{3,60}?)(?=(?:\.|$|\bbefore\b|\bby\b))/i);
  const pickupLocation = locationMatch ? locationMatch[1].trim() : null;

  const foodName =
    foodItems.length > 0
      ? foodItems.map((i) => i.name).slice(0, 2).join(' & ')
      : lower.includes('wedding')
        ? 'Wedding Surplus Food'
        : 'Surplus Food Listing';

  // Detect event type from natural language
  const detectedEventType = detectEventType(rawInput);

  const missingFields = [];
  if (!foodType) missingFields.push('foodType');
  if (!totalServings) missingFields.push('estimatedServings');
  if (!pickupLocation) missingFields.push('pickupLocation');
  missingFields.push('availabilityDeadline');

  return {
    success: true,
    foodName,
    foodItems,
    category: foodTypeToCategory(foodType),
    foodType,
    estimatedServings: totalServings || 0,
    totalServings: totalServings || 0,
    pickupLocation,
    availabilityDeadline: null,
    safePickupDeadline: null,
    storageInformation: '',
    storageConditions: '',
    missingFields,
    eventType: detectedEventType,
  };
}

function categoryToString(foodType) {
  const map = { VEG: 'Vegetarian', NON_VEG: 'Non-Vegetarian', MIXED: 'Mixed' };
  return map[foodType] || 'Uncategorized';
}

function stringToCategory(foodType) {
  const map = { VEG: 'Rice', NON_VEG: 'Chicken', MIXED: 'Mixed' };
  return map[foodType] || 'Uncategorized';
}

function validateExtraction(extracted) {
  const errors = [];
  const warnings = [];

  if (!extracted.foodName || extracted.foodName.trim().length < 2) {
    errors.push('foodName is required and must be at least 2 characters');
  }

  if (
    extracted.estimatedServings === null ||
    extracted.estimatedServings === undefined ||
    extracted.estimatedServings <= 0
  ) {
    errors.push('estimatedServings must be a positive number');
  } else if (extracted.estimatedServings > 10000) {
    warnings.push('estimatedServings seems unusually high');
  }

  if (extracted.pickupLocation && extracted.pickupLocation.trim().length < 3) {
    errors.push('pickupLocation seems invalid');
  }

  if (extracted.availabilityDeadline) {
    const isoPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
    if (!isoPattern.test(extracted.availabilityDeadline)) {
      warnings.push('availabilityDeadline format may not be ISO 8601');
    }
  }

  if (extracted.foodType && !['VEG', 'NON_VEG', 'MIXED'].includes(extracted.foodType)) {
    errors.push('Invalid foodType - must be VEG, NON_VEG, or MIXED');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    hasCriticalErrors: errors.length > 0,
  };
}

function foodTypeToCategory(foodType) {
  const map = { VEG: 'Rice', NON_VEG: 'Chicken', MIXED: 'Mixed' };
  return map[foodType] || 'Uncategorized';
}

module.exports = {
  extractFoodDetails,
  extractFoodDetailsDemo,
  validateExtraction,
  categoryToString,
  stringToCategory,
};
