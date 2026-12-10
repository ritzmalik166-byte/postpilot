/**
 * AI tools that can use a connector link (any MCP client over Streamable HTTP).
 * The slug is stored on the link and picks the logo in the app; keep it in step with AI_TOOLS in frontend/components/brand.js.
 */
export const AI_CLIENTS = {
  chatgpt: 'ChatGPT', claude: 'Claude', lovable: 'Lovable', cursor: 'Cursor', gemini: 'Gemini', perplexity: 'Perplexity',
  copilot: 'GitHub Copilot', windsurf: 'Windsurf', mistral: 'Mistral', n8n: 'n8n', zapier: 'Zapier', make: 'Make', replit: 'Replit',
  manus: 'Manus', freepik: 'Freepik', kling: 'Kling', other: 'AI tool',
};

// Matched against what the tool says about itself: MCP clientInfo.name, then the User-Agent header.
const PATTERNS = [
  ['chatgpt', /openai|chatgpt/i],
  ['claude', /claude|anthropic/i],
  ['lovable', /lovable/i],
  ['cursor', /cursor/i],
  ['gemini', /gemini|google-genai/i],
  ['perplexity', /perplexity/i],
  ['copilot', /copilot|visual studio code|vscode/i],
  ['windsurf', /windsurf|codeium/i],
  ['mistral', /mistral|le ?chat/i],
  ['n8n', /n8n/i],
  ['zapier', /zapier/i],
  ['make', /\bmake\.com\b|integromat/i],
  ['replit', /replit/i],
  ['manus', /manus/i],
  ['freepik', /freepik/i],
  ['kling', /kling/i],
];

/** The tool slug for a connecting client, or null when it is not one we know. */
export function detectClient(clientName, userAgent) {
  for (const value of [clientName, userAgent]) {
    if (!value) continue;
    const hit = PATTERNS.find(([, re]) => re.test(value));
    if (hit) return hit[0];
  }
  return null;
}

/** Display name for a link: the known tool, else what the tool called itself, else "AI tool". */
export function clientLabel(key) {
  if (key.client && key.client !== 'other') return AI_CLIENTS[key.client] || key.client_name || AI_CLIENTS.other;
  return key.client_name || AI_CLIENTS.other;
}
