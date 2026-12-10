import {
	FooterElementBehavior,
	RestMethod,
	type AnyFooterElement,
	type LinkFooterElement,
} from 'im.v2.const';
import { runAction, type RunActionError } from 'im.v2.lib.rest';

import { openUrl } from '../../blocks/button/helpers/handle-click';

type BlockActionValues = { [fieldId: string]: string | Array<string> };

type BlockActionParams = {
	// The id as the message model holds it: a saved message has a numeric one, and only a saved
	// message can carry a block. The server takes it as an integer either way.
	messageId: number | string;
	blockId: string;
	buttonId: string;
	values?: BlockActionValues;
};

type FooterClickParams = {
	element: AnyFooterElement;
	messageId: number;
	blockId: string;
};

// API-01: the single entry point for a click on a button of any block, footer elements and the
// submit of a Form block alike. The ids come from the saved block, never generated on the client.
export const runBlockAction = async (params: BlockActionParams): Promise<void> => {
	const { messageId, blockId, buttonId, values = {} } = params;

	await runAction(RestMethod.imV2ChatMessageBlockActionRun, {
		data: { messageId, blockId, buttonId, values },
	});
};

export const handleFooterElementClick = async (params: FooterClickParams): Promise<void> => {
	const { element, messageId, blockId } = params;

	if (element.type === FooterElementBehavior.linkButton)
	{
		openUrl((element as LinkFooterElement).url);

		return;
	}

	try
	{
		// Event and Stop buttons carry no fields of their own (DTO-01), so the values go out empty.
		await runBlockAction({ messageId, blockId, buttonId: element.id });
	}
	catch (errors)
	{
		// The user is never notified: stopping an already finished process is not an error for them
		// (AC-027), and any other failure must leave the block and the message where they are (AC-026).
		logBlockActionErrors('BlockFooter: click error', errors as RunActionError[]);
	}
};

/**
 * Technical details of a refused block action go to the console and nowhere else. A rejection that
 * is not a list is written all the same: the catch handler must not crash on it.
 */
export const logBlockActionErrors = (prefix: string, errors: RunActionError[]): void => {
	const list = Array.isArray(errors) ? errors : [errors];
	list.forEach((error) => {
		console.error(`${prefix}: code: ${error?.code} message: ${error?.message}`);
	});
};
