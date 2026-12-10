import { tableCellNames } from '../../const/tag';
import { type DocumentNode } from '../../model/document/document';
import { plainText } from '../serialize/inline';

export function tableCellContent(cell: DocumentNode): DocumentNode
{
	return cell.children.length === 1 && cell.children[0].name === 'p' ? cell.children[0] : cell;
}

export function isTableRepresentable(table: DocumentNode): boolean
{
	const columns = table.children[0]?.children.length ?? 0;
	if (columns === 0)
	{
		return false;
	}

	for (let rowIndex = 0; rowIndex < table.children.length; rowIndex++)
	{
		const row = table.children[rowIndex];
		if (row.name !== 'tr' || row.children.length !== columns)
		{
			return false;
		}

		for (const cell of row.children)
		{
			if (cell.name !== (rowIndex === 0 ? table.children[0].children[0].name : 'td')
				|| (cell.name !== 'th' && cell.name !== 'td')
				|| cell.attributes.some(([key]) => key === 'rowspan' || key === 'colspan'))
			{
				return false;
			}
			const pending = [...tableCellContent(cell).children];
			while (pending.length > 0)
			{
				const node = pending.pop()!;
				if (!tableCellNames.has(node.name) || /[\n\r]/.test(node.text) || /[\n\r]/.test(node.value))
				{
					return false;
				}

				for (const child of node.children)
				{
					pending.push(child);
				}
			}
		}
	}

	return true;
}

/**
 * Whether a cell holds inline code no pipe table can keep as code: a cell ends at a pipe that is not escaped,
 * the escape works inside a code span as well, and the paste reads "\\" before a pipe as an escaped backslash
 * that ends the cell. Such code goes as text into a pipe table, but a table of HTML keeps it as code.
 */
export function holdsCodeWithEscapedPipe(table: DocumentNode): boolean
{
	return table.children.some((row) => row.children.some((cell) => cellHoldsCodeWithEscapedPipe(cell)));
}

function cellHoldsCodeWithEscapedPipe(cell: DocumentNode): boolean
{
	const pending = [...tableCellContent(cell).children].reverse();
	let endsWithBackslash = false;
	while (pending.length > 0)
	{
		const node = pending.pop()!;
		if (node.name === 'icode')
		{
			const text: string = (endsWithBackslash ? '\\' : '') + plainText(node);
			if (text.includes('\\|'))
			{
				return true;
			}

			endsWithBackslash = text.endsWith('\\');
			continue;
		}

		if (node.children.length === 0 && plainText(node) !== '')
		{
			endsWithBackslash = false;
		}

		// Formatting wrappers may disappear, leaving their code spans touching.
		for (let index = node.children.length - 1; index >= 0; index--)
		{
			pending.push(node.children[index]);
		}
	}

	return false;
}
