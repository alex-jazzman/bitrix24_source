import { Dom } from 'main.core';
import { NodeFormatter, type NodeFormatterOptions, type ConvertCallbackOptions } from 'ui.bbcode.formatter';
import { type BBCodeNode } from 'ui.bbcode.model';
import { type Smiley, SmileyManager, SmileyParser } from 'ui.smiley';
import { findParent } from '../../helpers/find-parent';

export class TextNodeFormatter extends NodeFormatter
{
	#smileyParser: SmileyParser = null;

	constructor(options: NodeFormatterOptions = {})
	{
		super({
			name: '#text',
			convert({ node }: ConvertCallbackOptions): Text {
				const text = node.toString({ encode: false });
				// code, inline or not, shows its text as it is
				if (findParent(node, (parent: BBCodeNode) => ['code', 'icode'].includes(parent.getName())))
				{
					return document.createTextNode(text);
				}

				const splits: Array<{ start: number, end: number }> = this.#smileyParser.parse(text);
				if (splits.length === 0)
				{
					return document.createTextNode(text);
				}

				// console.log('splits', splits);

				const fragment = document.createDocumentFragment();
				let currentIndex = 0;
				for (const split of splits)
				{
					if (currentIndex < split.start)
					{
						const chunk = document.createTextNode(text.slice(currentIndex, split.start));
						Dom.append(chunk, fragment);
					}

					const typing = text.slice(split.start, split.end);
					const smiley = SmileyManager.get(typing);
					if (smiley === null)
					{
						Dom.append(document.createTextNode(typing), fragment);
					}
					else
					{
						Dom.append(this.createImg(smiley), fragment);
					}

					currentIndex = split.end;
				}

				if (currentIndex < text.length)
				{
					const tail = document.createTextNode(text.slice(currentIndex));
					Dom.append(tail, fragment);
				}

				return fragment;
			},
			...options,
		});

		this.#smileyParser = new SmileyParser(SmileyManager.getAll());
	}

	createImg(smiley: Smiley): HTMLImageElement
	{
		const img: HTMLImageElement = document.createElement('img');
		img.src = encodeURI(smiley.getImage());
		img.className = 'ui-typography-smiley';
		img.alt = smiley.getTyping();
		if (smiley.getWidth() > 0 && smiley.getHeight() > 0)
		{
			Dom.style(img, {
				width: `${smiley.getWidth()}px`,
				height: `${smiley.getHeight()}px`,
			});
		}

		return img;
	}
}
