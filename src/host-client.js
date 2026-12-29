// Harness 0.4 keeps a live ChatNodeStore and publishes a new values array
// when its rows change. Cache by that array, never by the long-lived store.
const chatReplies = new WeakMap();
const EMPTY_HOST_MESSAGES = Object.freeze([]);
const hostMessageCapability = { supported: true };
function selectHostMessageSnapshot(snapshot) {
  if (snapshot == null) return EMPTY_HOST_MESSAGES;
  const nodes = snapshot.legacy?.nodes ?? snapshot.nodes;
  hostMessageCapability.supported = Array.isArray(nodes) || typeof nodes?.values === 'function';
  if (!hostMessageCapability.supported) return EMPTY_HOST_MESSAGES;
  if (Array.isArray(nodes)) return nodes;
  const rows = nodes.values();
  const cached = chatReplies.get(rows);
  if (cached) return cached;
  const replies = [];
  for (const row of rows) {
    if (row.kind !== 'assistant-step' || row.visibility === 'hidden') continue;
    const message = row.data.finalNode;
    if (typeof message?.messageId === 'string') replies.push(message);
  }
  chatReplies.set(rows, replies);
  return replies;
}
function useHostMessages(props) {
  if (typeof props.useChat === 'function') return props.useChat(selectHostMessageSnapshot) || EMPTY_HOST_MESSAGES;
  if (typeof props.useSession === 'function') return props.useSession(selectHostMessageSnapshot) || EMPTY_HOST_MESSAGES;
  return selectHostMessageSnapshot(props.session);
}
