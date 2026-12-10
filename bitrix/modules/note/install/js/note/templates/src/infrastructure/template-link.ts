import { Dom, Loc } from 'main.core';
import { notify, notifyError } from 'note.ui.notify';

// The window opens only in the combat circuit, so the address is of its router base.
export function templateLink(templateId: number): string
{
	return `${window.location.origin}/note/document/${Number(templateId)}/`;
}

async function writeText(text: string): Promise<boolean>
{
	try
	{
		if (navigator.clipboard?.writeText)
		{
			await navigator.clipboard.writeText(text);

			return true;
		}
	}
	catch
	{
		// The clipboard of the browser refused: the old way below may still work.
	}

	const textarea = document.createElement('textarea');
	textarea.value = text;
	textarea.setAttribute('readonly', '');
	Dom.style(textarea, { position: 'absolute', left: '-9999px' });
	document.body.append(textarea);
	textarea.select();
	try
	{
		return document.execCommand('copy');
	}
	catch
	{
		return false;
	}
	finally
	{
		textarea.remove();
	}
}

/**
 * The link opens the template: in its editor for the owner and the administrator, read-only for the
 * others (AC-027). True once the text is in the clipboard.
 */
export async function copyTemplateLink(templateId: number): Promise<boolean>
{
	const copied = await writeText(templateLink(templateId));
	if (copied)
	{
		notify({ content: Loc.getMessage('NOTE_TEMPLATES_LINK_COPIED') ?? '', position: 'top-right' });
	}
	else
	{
		notifyError({ content: Loc.getMessage('NOTE_TEMPLATES_REQUEST_ERROR') ?? '', position: 'top-right' });
	}

	return copied;
}
