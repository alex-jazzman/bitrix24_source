import { Type } from 'main.core';
import { type HtmlFormatter } from 'ui.bbcode.formatter.html-formatter';

type TextNode = {
	toString(options: { encode: boolean }): string;
};

type TextFormatter = {
	setConvert(convert: (options: { node: TextNode }) => Text): void;
};

/**
 * Makes this formatter instance write a text node as its text alone. html-formatter draws the smiley typings
 * of the portal, ":)" among them, as images; other formatters keep doing so.
 */
export function leaveSmileysAsText(formatter: HtmlFormatter): void
{
	const textFormatter = formatter.getNodeFormatters().get('#text');
	// An unexpected html-formatter without the text formatter keeps its smileys, Markdown still renders.
	if (Type.isFunction(textFormatter?.setConvert))
	{
		// What html-formatter itself writes for a text it finds no typing in.
		(textFormatter as TextFormatter).setConvert(
			({ node }) => document.createTextNode(node.toString({ encode: false })),
		);
	}
}
