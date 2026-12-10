import Type from '../type';

/**
 * The server prints the phrases of a page or a fragment as an inert
 * `<script type="extension/messages">{"CODE": "text", ...}</script>` block instead of an inline
 * `BX.message({...})` call. This module is the one place that knows the format.
 */
export const MESSAGES_BLOCK_TYPE = 'extension/messages';

/**
 * Reads the body of one block into a code-to-phrase map, `null` when the body is not a JSON object.
 * The values are kept as written, numbers included, the way `BX.message({...})` kept them.
 *
 * `null` rather than an empty map lets a reader tell a block whose text the parser is still appending
 * from an empty one: a proper prefix of a JSON object is never a JSON object itself.
 */
export function parseMessagesBlock(body: string): Record<string, unknown> | null
{
	let messages: unknown = null;
	try
	{
		messages = JSON.parse(body);
	}
	catch
	{
		return null;
	}

	return Type.isPlainObject(messages) ? messages : null;
}

/**
 * Sets the phrases of a fragment through the active `BX.message`, as the inline call did: after a minimal->full
 * upgrade the phrases land in the storage the page reads now, not in the one of the bundle that parsed them.
 */
export function applyMessages(messages: Readonly<Record<string, unknown>>): void
{
	const bx = (window as any).BX;
	if (Object.keys(messages).length > 0 && Type.isFunction(bx?.message))
	{
		bx.message(messages);
	}
}
