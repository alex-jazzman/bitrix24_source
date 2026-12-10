import { Type } from 'main.core';

import { MessageComponent } from 'im.v2.const';
import { SmileManager } from 'im.v2.lib.smile-manager';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelMessage } from 'im.v2.model';

const builtinSmileTypings = [
	':-)', ':)', ':-(', ':(',
	';-)', ';)', ';-(', ';(',
	':-D', ':D', ':-P', ':P',
	':-O', ':O', ':-o', ':o',
];

const removeSourceFormatting = (text: string): string => {
	return text
		.replaceAll(
			/-{54}(?:\r?\n[^\n]*?\[[^\n]*?](?: #(?:chat\d+|\d+:\d+)\/\d+)?)?\r?\n([\S\s]*?)-{54}(?:\r?\n)?/g,
			'$1',
		)
		.replaceAll(/^(?:>>)+/gm, '')
		.replaceAll(/\[\/?(?:b|i|u|s|code|icode)]/gi, '')
		.replaceAll(/\[(?:color|size|font)=[^\]]+]|\[\/(?:color|size|font)]/gi, '')
	;
};

const isKnownTextSource = (message: ImModelMessage): boolean => {
	return Type.isPlainObject(message)
		&& Type.isString(message.text)
		&& Type.isInteger(message.replyId)
		&& message.replyId >= 0
		&& Type.isArray(message.files)
		&& message.files.length === 0
		&& Type.isArray(message.attach)
		&& message.attach.length === 0
		&& message.componentId === MessageComponent.default
	;
};

export const isEmojiOrSmileOnlyAiTaskSource = (
	message: ImModelMessage,
	quoteData: ?ImModelMessage[] = [],
): boolean => {
	if (!Type.isArray(quoteData))
	{
		return false;
	}

	const sources = [message, ...quoteData];
	if (!sources.every((source) => isKnownTextSource(source)))
	{
		return false;
	}

	const text = sources.map((source) => removeSourceFormatting(source.text)).join('\n');
	if (text.trim().length === 0)
	{
		return false;
	}

	const smiles = SmileManager.getInstance().smileList?.smiles ?? [];
	const typings = [...builtinSmileTypings, ...smiles
		.map((smile) => smile.typing)
		.filter((typing) => Type.isStringFilled(typing))
	].sort((first, second) => second.length - first.length)
		.map((typing) => Utils.text.escapeRegex(typing))
	;
	const withoutSmiles = typings.length > 0 ? text.replaceAll(new RegExp(typings.join('|'), 'g'), '') : text;

	return Utils.text.isEmojiOnly(withoutSmiles);
};
