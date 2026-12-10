import { type MessageSearchItem } from 'im.v2.provider.service.message-search';

/**
 * Rows the incoming portion adds to the ones already shown. The set of seen identifiers is filled in
 * place, so the next portion of the same output is checked against every row taken before it -- the
 * server pages by offset, and a message that moved between pages would otherwise arrive twice.
 */
export const mergeMessageItems = (
	seenIds: Set<number>,
	incoming: MessageSearchItem[],
): MessageSearchItem[] => {
	return incoming.filter((item: MessageSearchItem) => {
		if (seenIds.has(item.messageId))
		{
			return false;
		}

		seenIds.add(item.messageId);

		return true;
	});
};
