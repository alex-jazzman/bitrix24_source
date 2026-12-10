import { Type } from 'main.core';
import { type DocumentNode } from '../../model/document/document';
import { FormatState } from '../format/state';
import { Writer } from '../serialize/writer';
import { normalizeLines } from '../../lib/escape/escape';

export function fallback(root: DocumentNode, state: FormatState): string
{
	const writer = new Writer(state);
	const pending: (DocumentNode | string)[] = [root];
	while (pending.length > 0)
	{
		const node = pending.pop()!;
		if (Type.isString(node))
		{
			writer.append(node);
			continue;
		}

		if (node.name === '#text')
		{
			writer.append(normalizeLines(node.text));
			continue;
		}

		if (node.name === '#linebreak' || node.name === '#tab')
		{
			writer.append(node.name === '#tab' ? '\t' : '\n');
			continue;
		}

		if (node.name !== '#root' && node.name !== '#fragment')
		{
			writer.append('[');
			writer.append(node.name);
			if (node.value !== '')
			{
				writer.append('=');
				writer.append(normalizeLines(node.value));
			}

			for (const [key, value] of node.attributes)
			{
				writer.append(' ');
				writer.append(key);
				if (value !== '')
				{
					writer.append('=');
					writer.append(normalizeLines(value));
				}
			}
			writer.append(']');
			if (!node.void)
			{
				pending.push(']', node.name, '[/');
			}
		}

		for (let index = node.children.length - 1; index >= 0; index--)
		{
			pending.push(node.children[index]);
		}
	}

	return writer.toString();
}
