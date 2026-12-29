// Run against a complete, independently installed official DSH package.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, realpathSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// pnpm exposes the host through a symlink; dependencies belong to its real path.
const anchor = realpathSync(path.resolve(process.argv[2]));
const hostRequire = createRequire(anchor);
const host = JSON.parse(readFileSync(anchor, 'utf8'));
const plugin = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const bootManifest = hostRequire.resolve('@deepseek-ai/dsh-app-boot/package.json');
const bootRequire = createRequire(bootManifest);
const boot = await import(pathToFileURL(bootRequire.resolve('@deepseek-ai/dsh-app-boot')));
if (typeof boot.evaluatePluginCompatibility === 'function')
  assert.equal(boot.evaluatePluginCompatibility(plugin, {}, host.version), undefined, `Host ${host.version} rejects the plugin`);
else assert.ok(host.version.startsWith('0.1.'), 'A future host removed the public compatibility evaluator');
// Starting in 0.4 the Web app owns the UI and Web server dependencies.
const modernChat = !/^0\.[123]\./.test(host.version);
const webRequire = modernChat ? createRequire(hostRequire.resolve('@deepseek-ai/dsh-web-app/package.json')) : hostRequire;
function checkTypes(manifest, fields) {
  const root = path.join(path.dirname(manifest), 'lib/types');
  const types = readdirSync(root, { recursive: true }).filter(file => file.endsWith('.d.ts'))
    .map(file => readFileSync(path.join(root, file), 'utf8')).join('\n');
  for (const field of fields) assert.ok(types.includes(field), `${manifest}: missing ${field}`);
}
const slots = {
  '@deepseek-ai/dsh-client-ui-conversation': ['conversation.input.left'],
  '@deepseek-ai/dsh-client-ui-settings-general': ['settings.general.item'],
  '@deepseek-ai/dsh-client-ui-chat': ['conversation.chat.assistant-actions', 'useChat:', 'nodes: ChatNodeStore',
    'values(): readonly ChatConversationViewNode[]', 'assistant-step', 'finalNode?', 'AssistantMessageNode'],
};
const clients = [...plugin.dsh.client.inject];
if (modernChat) clients.push('@deepseek-ai/dsh-client-ui-chat');
for (const name of ['@deepseek-ai/dsh-host-webserver', ...clients]) {
  const file = webRequire.resolve(`${name}/package.json`);
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(manifest.version, host.version, `${name}: mixed host package generation`);
  if (name !== '@deepseek-ai/dsh-host-webserver') {
    assert.equal(manifest.dsh.client.platform, 'web');
    assert.ok(existsSync(webRequire.resolve(`${name}/client`)), `${name}: client entry is missing`);
    if (modernChat) checkTypes(file, slots[name]);
  }
}
if (!host.version.startsWith('0.1.')) {
  checkTypes(hostRequire.resolve('@deepseek-ai/dsh-agent/package.json'),
    ['agent/assistant-stream', 'attemptId', 'revision', 'outcome']);
}
console.log(`Official Harness ${host.version}: compatibility gate, web service and client entries passed`
  + (modernChat ? ' including ChatNodeStore and UI slots.' : '.'));
