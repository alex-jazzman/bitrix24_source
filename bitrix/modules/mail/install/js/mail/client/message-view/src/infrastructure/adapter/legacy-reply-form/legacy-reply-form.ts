import { Type } from 'main.core';

export type LegacyReplyForm = {
	getNewMessageText?(): string,
	getNewMessageBody?(): ParentNode | null,
	hasAttachment?(): boolean,
	editor?: {
		GetContent?(): string,
	} | null,
};

const ReplyFormSelector = 'form[id^="mail_msg_reply_"][id$="_form"]';
const EmptyTextPattern = /^[\s\u200B]*$/;
const ImageTagPattern = /<img\b/i;

/**
 * Whether a reply form of the view (the quick reply of the letter or of an opened letter of the thread) holds
 * what the user put in: text, an attached file or an image in the body. The legacy form keeps neither a draft
 * nor a leave warning, so a reload would drop it.
 */
export function hasUnsavedLegacyReply(
	root: ParentNode,
	getForm: (formId: string) => LegacyReplyForm | null | undefined,
): boolean
{
	return [...root.querySelectorAll<HTMLFormElement>(ReplyFormSelector)].some((node) => {
		const form = getForm(node.id);

		return form ? hasUserInput(form) : false;
	});
}

function hasUserInput(form: LegacyReplyForm): boolean
{
	try
	{
		// A reply of a file or of a pasted image alone has no text, yet a reload drops it all the same.
		if (Type.isFunction(form.hasAttachment) && form.hasAttachment())
		{
			return true;
		}

		if (Type.isFunction(form.getNewMessageText))
		{
			return !EmptyTextPattern.test(String(form.getNewMessageText() ?? '')) || hasBodyImage(form);
		}

		// An older form tells no typed text from its signature, so any content of the editor counts.
		const html = String(form.editor?.GetContent?.() ?? '');
		if (ImageTagPattern.test(html))
		{
			return true;
		}

		const content = html
			.replaceAll(/<[^>]*>/g, ' ')
			.replaceAll(/&nbsp;/gi, ' ')
		;

		return !EmptyTextPattern.test(content);
	}
	catch
	{
		// What cannot be read is kept: losing a typed reply costs more than a stale part of the view.
		return true;
	}
}

/**
 * The form counts as an attachment only an image uploaded to the disk; one pasted by its address is in the body too.
 * The body of the new message leaves out the signature and the quote.
 */
function hasBodyImage(form: LegacyReplyForm): boolean
{
	const body = Type.isFunction(form.getNewMessageBody) ? form.getNewMessageBody() : null;

	return Boolean(body?.querySelector('img'));
}
