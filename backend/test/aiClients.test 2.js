import test from 'node:test';
import assert from 'node:assert/strict';
import { detectClient, clientLabel } from '../src/services/aiClients.js';

test('detects the tool from the MCP client name', () => {
  assert.equal(detectClient('openai-mcp'), 'chatgpt');
  assert.equal(detectClient('claude-ai'), 'claude');
  assert.equal(detectClient('Claude Code'), 'claude');
  assert.equal(detectClient('lovable-mcp-client'), 'lovable');
  assert.equal(detectClient('cursor-vscode'), 'cursor');
  assert.equal(detectClient('gemini-cli-mcp-client'), 'gemini');
});

test('falls back to the user agent, and to null when unknown', () => {
  assert.equal(detectClient('mcp-client', 'Mozilla/5.0 (compatible; ChatGPT-User/1.0)'), 'chatgpt');
  assert.equal(detectClient('some-tool', 'node'), null);
  assert.equal(detectClient(undefined, undefined), null);
});

test('labels a link by its tool, then by what the tool called itself', () => {
  assert.equal(clientLabel({ client: 'claude', client_name: 'claude-ai' }), 'Claude');
  assert.equal(clientLabel({ client: 'other', client_name: 'Acme Agent' }), 'Acme Agent');
  assert.equal(clientLabel({ client: null, client_name: null }), 'AI tool');
});
