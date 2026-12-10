// A file that is not valid UTF-8 is taken for cp1251: the encoding Windows editors and Excel save Russian text in.
export function decodeText(buffer: ArrayBuffer): string
{
	let text = '';
	try
	{
		text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
	}
	catch
	{
		text = new TextDecoder('windows-1251').decode(buffer);
	}

	return text.replace(/^﻿/, '').replaceAll(/\r\n?/g, '\n');
}
