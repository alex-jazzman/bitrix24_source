import { ajax, Type } from 'main.core';
import { DateTimeFormat, Timezone } from 'main.date';

/**
 * What a host shows of the connection of the external agent next to its action, read without the popup of
 * biconnector.ai-agent-connection: the page shows the status at once and loads the popup at the press alone.
 */
export type ConnectionStatus = {
	connected: boolean,
	expiresAt: string | null,
};

const GET_STATE_ACTION = 'biconnector.mcpconnection.getState';

// The same wait as the popup gives the action: less would turn a live but slow external circuit into a false
// «not connected».
const REQUEST_TIMEOUT_SECONDS = 30;

const MILLISECONDS_PER_SECOND = 1000;

const notConnected = (): ConnectionStatus => ({ connected: false, expiresAt: null });

/**
 * The status in a response of biconnector.mcpconnection.getState. A refusal, an error or a response of another
 * shape says nothing certain of a connection, so it reads as «not connected».
 */
export const toConnectionStatus = (response: unknown): ConnectionStatus => {
	const data = Type.isPlainObject(response) && response.status === 'success' ? response.data : null;
	if (!Type.isPlainObject(data) || data.hasConnection !== true)
	{
		return notConnected();
	}

	return {
		connected: true,
		expiresAt: Type.isStringFilled(data.expiresAt) ? data.expiresAt : null,
	};
};

/**
 * Reads the status of the connection of the current user. Any failure of the request reads as «not connected»
 * and leaves nothing in the console: the core rejects a refusal with the response itself.
 */
export const readConnectionStatus = async (): Promise<ConnectionStatus> => {
	try
	{
		return toConnectionStatus(await ajax.runAction(GET_STATE_ACTION, {
			data: {},
			timeout: REQUEST_TIMEOUT_SECONDS,
		}));
	}
	catch (rejection)
	{
		return toConnectionStatus(rejection);
	}
};

/**
 * A date of the contract as a person reads it. The string arrives in the ATOM format with the offset of the
 * server, and the platform formatter parses no such string, so the parsing is the standard means of the
 * language. The moment it gives is then shifted into the timezone of the portal user - the one every other
 * date of the product is read in, and not the one of the browser - and printed by the platform format of
 * the culture, with no template of ours. An empty or unparsable value gives nothing to show.
 */
export const formatValidity = (value: string | null): string | null => {
	if (!Type.isStringFilled(value))
	{
		return null;
	}

	const milliseconds = Date.parse(value);
	if (Number.isNaN(milliseconds))
	{
		return null;
	}

	const userDate = Timezone.UserTime.getDate(Math.floor(milliseconds / MILLISECONDS_PER_SECOND));

	return DateTimeFormat.format(DateTimeFormat.getFormat('FORMAT_DATETIME'), userDate);
};
