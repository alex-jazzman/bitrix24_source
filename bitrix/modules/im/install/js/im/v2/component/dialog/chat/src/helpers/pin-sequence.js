import type { ImModelMessage } from 'im.v2.model';

export type PinEntry = {
	messageId: number,
	isPersonal: boolean,
};

function toEntry(message: ImModelMessage, isPersonal: boolean): PinEntry
{
	return { messageId: message.id, isPersonal };
}

/**
 * @description
 * Merges the two blocks into the sequence the header steps through. Both come in the order of the
 * server (messageId DESC), so this is a stable merge and never a sort. On an equal messageId the
 * common entry goes first.
 */
export function mergeByMessageIdDesc(commonPins: ImModelMessage[], personalPins: ImModelMessage[]): PinEntry[]
{
	const sequence = [];
	let commonIndex = 0;
	let personalIndex = 0;

	while (commonIndex < commonPins.length && personalIndex < personalPins.length)
	{
		if (personalPins[personalIndex].id > commonPins[commonIndex].id)
		{
			sequence.push(toEntry(personalPins[personalIndex], true));
			personalIndex++;
		}
		else
		{
			sequence.push(toEntry(commonPins[commonIndex], false));
			commonIndex++;
		}
	}

	while (commonIndex < commonPins.length)
	{
		sequence.push(toEntry(commonPins[commonIndex], false));
		commonIndex++;
	}

	while (personalIndex < personalPins.length)
	{
		sequence.push(toEntry(personalPins[personalIndex], true));
		personalIndex++;
	}

	return sequence;
}
