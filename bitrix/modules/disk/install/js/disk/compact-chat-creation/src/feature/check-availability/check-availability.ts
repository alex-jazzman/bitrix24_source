import {
	CompactChatCreationAvailability,
	type CompactChatCreationAvailabilityValue,
} from '../../const/compact-chat-creation';
import { fetchCreateChatPermission, loadV2Enabled } from '../../infrastructure/service/messenger/messenger';

/**
 * Whether the current user may create a group chat, asked anew on every call: nothing is remembered
 * between calls. A hint for the interface only - `im.v2.Chat.add` checks the right itself.
 * Never rejects: whatever could not be confirmed is `unknown`.
 */
export async function checkCompactChatCreationAvailability(): Promise<CompactChatCreationAvailabilityValue>
{
	const v2Enabled = await loadV2Enabled();
	if (v2Enabled !== true)
	{
		return v2Enabled === false
			? CompactChatCreationAvailability.unavailable
			: CompactChatCreationAvailability.unknown
		;
	}

	const canCreate = await fetchCreateChatPermission();
	if (canCreate === null)
	{
		return CompactChatCreationAvailability.unknown;
	}

	return canCreate ? CompactChatCreationAvailability.available : CompactChatCreationAvailability.unavailable;
}
