import { Text, Type } from 'main.core';

// Session storage key of the tab identity. sessionStorage is scoped to ONE tab and survives
// a reload of it, which is exactly the lifetime this id must have.
const STORAGE_KEY = 'disk-docked-uploader-tab-id';

let generatedId: string | null = null;

// Storage access itself throws where site data is blocked, so every touch is guarded and a
// tab that cannot store anything simply falls back to the in-memory id.
function readStoredId(): string | null
{
	try
	{
		const stored = sessionStorage.getItem(STORAGE_KEY);

		return Type.isStringFilled(stored) ? stored : null;
	}
	catch
	{
		return null;
	}
}

function storeId(tabId: string): void
{
	try
	{
		sessionStorage.setItem(STORAGE_KEY, tabId);
	}
	catch
	{
		// A tab with no storage keeps its id for this page life alone.
	}
}

/**
 * Stable per-tab identifier. It is the transport ownerClientId (ALG-F2): it names the browser
 * tab that holds an item's transfer. Not to be confused with the per-item clientId of enqueue
 * (P2.T3) - that one links parentClientId and echoes back itemId; this one arbitrates ownership.
 *
 * The id is kept in sessionStorage, so a RELOADED tab carries the same one: the rows the dying
 * page life left owned are then recognised as this tab's own (commit-restored-temp, reselect)
 * instead of reading as a foreign owner the server may still believe alive.
 *
 * sessionStorage belongs to the tab rather than to the origin, so an independently opened
 * neighbour never sees this id and the arbitration between tabs (A8) is unchanged. A tab
 * SPAWNED from this one - duplicated, opened by window.open or target="_blank", restored after
 * a close - is handed a copy of the store, and the two then share an id. Neither holds the
 * other's File, so neither transfers or beats for its rows: the most that costs is one
 * re-commit from temp, which the server makes idempotent by INTENT_TOKEN.
 *
 * The shared id is paid for on the broadcast channel: both twins drop the other's messages as
 * their own (the self-filter is the tabId - ownership, bizproc-params), so a release wave and
 * the adoption of BizProc sets never cross between them. That degrades rather than breaks - a
 * row the twin let go is still released by the server on its 120 s heartbeat, and the keepalive
 * that keeps it alive until then is a CAS guarded per row by OWNER_CLIENT_ID.
 *
 * A store that lost the key - cleared by the page, unavailable - is written again from the id
 * this page life already handed out, so the identity of a live tab never changes underneath it.
 */
export function getTabId(): string
{
	const storedId = readStoredId();
	if (storedId !== null)
	{
		// Adopted into memory as well: should the key go afterwards, this tab hands the same
		// id out instead of minting a new one for rows the server holds under the old one.
		generatedId = storedId;

		return storedId;
	}

	generatedId ??= `tab-${Text.getRandom(24)}`;
	storeId(generatedId);

	return generatedId;
}
