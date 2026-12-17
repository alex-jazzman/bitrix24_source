import { Type } from 'main.core';
import { type HtmlFormatter } from 'ui.bbcode.formatter.html-formatter';

type CodeFormatter = {
	setHighlightFilter?: (filter: ((content: string) => boolean) | null) => void;
};

/**
 * Lets this formatter instance highlight code up to maxLength characters in all: highlighting writes
 * an element per token, and a document may hold far more code than a message. A block past the budget
 * is written as text. Returns reset(), which gives the next render the whole budget again.
 */
export function limitHighlighting(formatter: HtmlFormatter, maxLength: number): () => void
{
	let highlighted = 0;
	const codeFormatter = formatter.getNodeFormatters().get('code') as CodeFormatter | undefined;
	// An unexpected html-formatter without the filter highlights every block, Markdown still renders.
	if (Type.isFunction(codeFormatter?.setHighlightFilter))
	{
		codeFormatter.setHighlightFilter((content: string): boolean => {
			if (highlighted + content.length > maxLength)
			{
				return false;
			}

			highlighted += content.length;

			return true;
		});
	}

	return (): void => {
		highlighted = 0;
	};
}
