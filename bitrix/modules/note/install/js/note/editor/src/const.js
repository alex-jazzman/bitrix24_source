/**
 * Patch flush: sending local text changes to the server.
 *
 * FLUSH_DEBOUNCE_MS — delay after the last keystroke before sending.
 * FLUSH_MAX_INTERVAL_MS — max wait during continuous typing; forces send even if user keeps typing.
 * Patches travel: AJAX savePatch → server DB + P&P broadcast → other clients.
 */
export const FLUSH_DEBOUNCE_MS = 500; // 500 ms
export const FLUSH_MAX_INTERVAL_MS = 2000; // 2 s

/**
 * Compaction: merging accumulated patches into a single yjsState snapshot.
 *
 * Runs periodically while the document is open.
 * Reduces the number of rows in b_note_document_updates and keeps yjsState fresh.
 * Also updates the markdown (ProseMirror JSON) in b_note_document for search/preview.
 */
export const COMPACT_INTERVAL_MS = 3 * 60 * 1000; // 3 min

/**
 * Materialization: pushing the current markdown to the server on work boundaries.
 *
 * Cheap and non-destructive (no journal rewrite, no yjsState) — it only keeps CONTENT_UPDATED_AT
 * fresh so REST/search see the latest text soon after editing stops, without waiting for compaction.
 * MATERIALIZE_DEBOUNCE_MS — pause after the last keystroke before materializing.
 * MATERIALIZE_MAX_INTERVAL_MS — ceiling during continuous typing; forces a materialize anyway.
 */
export const MATERIALIZE_DEBOUNCE_MS = 30 * 1000; // 30 s
export const MATERIALIZE_MAX_INTERVAL_MS = 2 * 60 * 1000; // 2 min

/**
 * Journal backstop: debounce for the server-driven compaction hint (savePatch → compactSuggested).
 * A burst of flushes with the flag raised collapses into a single compaction run.
 */
export const COMPACT_SUGGEST_DEBOUNCE_MS = 5 * 1000; // 5 s

/**
 * Awareness: presence and cursor sharing between users.
 *
 * HEARTBEAT_INTERVAL_MS — how often to broadcast "I'm still here" to other clients.
 * STALE_CHECK_INTERVAL_MS — how often to check if remote users stopped sending heartbeats.
 * STALE_TIMEOUT_S — if no heartbeat received within this time, the user is considered gone.
 * CURSOR_THROTTLE_MS — throttle for sending cursor position on click (without typing).
 *   During typing, cursor is sent together with the patch (no separate request).
 *   This throttle only applies when user clicks/moves cursor without editing.
 * SYNTHETIC_CLIENT_ID_OFFSET — offset added to userId to create a fake Yjs clientID
 *   for remote users in the local Awareness state. Ensures no collision with real Yjs clientIDs.
 */
export const HEARTBEAT_INTERVAL_MS = 20000; // 20 s
export const STALE_CHECK_INTERVAL_MS = 5000; // 5 s
export const STALE_TIMEOUT_S = 30; // 30 s
export const CURSOR_THROTTLE_MS = 700; // 700 ms
export const SYNTHETIC_CLIENT_ID_OFFSET = 0x40000000;

/**
 * Idle detection: disconnect after prolonged inactivity.
 *
 * After this timeout with no pointer/keyboard/scroll activity,
 * the provider disconnects (stops P&P, awareness, flush).
 * On next user action — full reconnect with fresh data from the server.
 */
export const IDLE_TIMEOUT_MS = 10 * 60 * 1000; // 10 min

/**
 * Offline patch persistence: localStorage backup for unsent patches.
 *
 * When savePatch fails (network error) or page closes mid-edit,
 * pending patches are saved to localStorage.
 * On next connect — they are sent to the server and applied to Y.Doc.
 * This limit prevents localStorage overflow.
 */
export const PATCH_PERSISTENCE_MAX_SIZE = 5 * 1024 * 1024; // 5 MB

/**
 * File upload size limits.
 */
export const MAX_IMAGE_SIZE = 5 * 1024 * 1024 * 1024; // 5 GB
export const MAX_FILE_SIZE = 5 * 1024 * 1024 * 1024; // 5 GB

/**
 * Print: the longest wait for images, video frames and diagrams before the print dialog opens anyway.
 */
export const PRINT_PREPARE_TIMEOUT_MS = 30000; // 30 s

/**
 * Markdown import: the closed set of its failures. Do not extend without updating every switch/if that
 * maps codes to user-facing messages (document-page.js).
 *
 * The file-validation codes are copied by the document-io extension; so are ACCESS and NETWORK, which
 * its server conversion raises as well. READ_ONLY is raised by the editor alone.
 */
export const ImportMdErrorCode = Object.freeze({
	INVALID_EXTENSION: 'INVALID_EXTENSION',
	FILE_TOO_LARGE: 'FILE_TOO_LARGE',
	UNREADABLE: 'UNREADABLE',
	EMPTY: 'EMPTY',
	TOO_MANY_ROWS: 'TOO_MANY_ROWS',
	TOO_MANY_CELLS: 'TOO_MANY_CELLS',
	RESULT_TOO_LARGE: 'RESULT_TOO_LARGE',
	DAMAGED: 'DAMAGED',
	PASSWORD: 'PASSWORD',
	BUSY: 'BUSY',
	RATE_LIMIT: 'RATE_LIMIT',
	ACCESS: 'ACCESS',
	READ_ONLY: 'READ_ONLY',
	NETWORK: 'NETWORK',
	NO_TEXT: 'NO_TEXT',
	TOO_MANY_PAGES: 'TOO_MANY_PAGES',
	FORMAT_UNAVAILABLE: 'FORMAT_UNAVAILABLE',
	SERVER_ERROR: 'SERVER_ERROR',
	DISK_ACCESS: 'DISK_ACCESS',
});

/**
 * The gradient the mark of BitrixGPT is painted with, kept in one copy: the toolbar button and the
 * button next to a selection are the same product reached two ways, and a mark that differs between
 * them is two products.
 *
 * It has to reach the glyph inline, through the `color` prop of either icon API — styles/editor.css
 * paints every icon-set glyph of those buttons with currentColor, and a class of ours would lose to
 * that. Same value as the design system's own (ui/install/js/ui/system/menu/src/menu-item.css).
 */
export const BITRIX_GPT_GRADIENT = [
	'linear-gradient(264.09deg',
	'var(--ui-color-design-outline-bitrix-gpt-content-gradient-5) 1.67%',
	'var(--ui-color-design-outline-bitrix-gpt-content-gradient-4) 21.82%',
	'var(--ui-color-design-outline-bitrix-gpt-content-gradient-3) 52.44%',
	'var(--ui-color-design-outline-bitrix-gpt-content-gradient-2) 76.41%',
	'var(--ui-color-design-outline-bitrix-gpt-content-gradient-1) 97.21%)',
].join(', ');
