export const createMessageCursor = () => ({ initialized: false, after: 0 });

export function mergeChatMessages(previous, incoming) {
  const rows = new Map(previous.map(message => [message.id, message]));
  for (const message of incoming || []) rows.set(message.id, message);
  const next = [...rows.values()].sort((a, b) => a.seq - b.seq);
  return JSON.stringify(next) === JSON.stringify(previous) ? previous : next;
}

export function mergeFetchedMessages(previous, response, initial) {
  // A latest-page reload replaces the cached window. Keeping an older disjoint
  // window would make before=oldest skip the gap between those two windows.
  const retained = initial
    ? previous.filter(message => message.seq > (response.latestSeq || 0))
    : previous;
  return mergeChatMessages(retained, response.messages);
}

export function readableSequence(cursor, requested) {
  return cursor.initialized ? Math.min(Number(requested) || 0, cursor.after) : 0;
}

export async function pollMessagePages({ cursor, request, onPage, isActive = () => true }) {
  let drain;
  do {
    const initial = !cursor.initialized;
    const previous = cursor.after;
    const response = await request(initial ? {} : { after: previous });
    if (!isActive()) return;
    // Only a fetched page advances the cursor. A POST response can jump over
    // messages from the peer that have not yet been fetched by this device.
    cursor.after = Math.max(previous, ...(response.messages || []).map(message => Number(message.seq) || 0));
    cursor.initialized = true;
    onPage(response, { initial, throughSeq: cursor.after });
    // hasMore on the initial latest page means older history, not newer data.
    // On an after page, immediately drain the next page before normal polling.
    drain = !initial && !!response.hasMore && cursor.after > previous;
  } while (drain && isActive());
}
