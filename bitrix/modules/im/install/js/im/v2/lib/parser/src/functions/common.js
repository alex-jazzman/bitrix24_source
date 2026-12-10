import { NestedTagHandler } from '../utils/nested-tag-handler.js';

export const ParserCommon = {

	decodeNewLine(text): string
	{
		text = text.replace(/\n/gi, '<br />');
		text = text.replace(/\[BR]/gi, '<br />');

		return text;
	},

	purifyNewLine(text, replaceSymbol = ' '): string
	{
		if (replaceSymbol !== "\n")
		{
			text = text.replace(/\n/gi, replaceSymbol);
		}
		text = text.replace(/\[BR]/gi, replaceSymbol);

		return text;
	},

	purifyBreakLine(text, replaceLetter = ' '): string
	{
		text = text.replace(/<br><br \/>/gi, '<br />');
		text = text.replace(/<br \/><br>/gi, '<br />');
		text = text.replace(/\[BR]/gi, '<br />');
		text = text.replace(/<br \/>/gi, replaceLetter);

		// text = text.replace(/<\/?[^>]+>/gi, '');

		return text;
	},

	decodeTabulation(text: string): string
	{
		const decodeOutsideCode = (part: string): string => {
			return part.replaceAll('    ', '\t').replaceAll('\t', '&nbsp;&nbsp;&nbsp;&nbsp;');
		};
		let result = '';
		let offset = 0;

		for (const { start, end } of NestedTagHandler.getCodeRanges(text))
		{
			result += decodeOutsideCode(text.slice(offset, start));
			result += text.slice(start, end).replaceAll('\t', '    ');
			offset = end;
		}

		return result + decodeOutsideCode(text.slice(offset));
	},

	purifyTabulation(text): string
	{
		text = text.replace(/&nbsp;&nbsp;&nbsp;&nbsp;/gi, " ");

		return text;
	},

	purifyNbsp(text): string
	{
		text = text.replace(/&nbsp;/gi, " ");

		return text;
	},

	removeDuplicateTags(text): string
	{
		if (text.substr(-6) === '<br />')
		{
			text = text.substr(0, text.length - 6);
		}

		text = text.replace(/<br><br \/>/gi, '<br />');
		text = text.replace(/<br \/><br>/gi, '<br />');

		return text;
	},
}

