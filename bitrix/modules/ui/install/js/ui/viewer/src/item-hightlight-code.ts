import { Dom, Runtime, Type, Uri } from 'main.core';

import { type Controller } from './controller';
import { Item, type ItemOptions, type ViewerNode } from './item';

declare const hljs: { getLanguage(name: string): boolean, highlightBlock(node: HTMLElement): void };

/**
 * @extends {BX.UI.Viewer.Item}
 */
export class HightlightCode extends Item
{
	declare src: string | undefined;
	declare content: string | undefined;
	declare codeNode?: HTMLElement;

	constructor(rawOptions?: ItemOptions)
	{
		const options = rawOptions || {};

		super(rawOptions);

		this.content = options.content;
	}

	/**
	 * @param {HTMLElement} node
	 */
	setPropertiesByNode(node: ViewerNode): void
	{
		super.setPropertiesByNode(node);

		this.content = node.dataset.content;
	}

	getCopyableText(): string | null
	{
		return this.isLoaded && Type.isStringFilled(this.content) ? this.content : null;
	}

	listContainerModifiers(): string[]
	{
		return [
			'ui-viewer-document',
			'ui-viewer-document-hlcode',
		];
	}

	loadData(): Promise<Item>
	{
		return new Promise((resolve, reject) => {
			Runtime.loadExtension('ui.highlightjs').then(() => {
				if (this.content)
				{
					resolve(this);
				}
				else
				{
					const xhr = new XMLHttpRequest();
					xhr.onreadystatechange = function(this: HightlightCode) {
						if (xhr.readyState !== XMLHttpRequest.DONE)
						{
							return;
						}

						if ((xhr.status === 200 || xhr.status === 0) && xhr.response)
						{
							this.content = xhr.response;
							(this.controller as Controller).setCachedData(this.src, { content: this.content });

							resolve(this);
						}
						else
						{
							// eslint-disable-next-line prefer-promise-reject-errors -- the controller reads reason.item
							reject({
								item: this,
								type: 'error',
							});
						}
					}.bind(this);
					xhr.open('GET', Uri.addParam(String(this.src), { ts: 'bxviewerText' }), true);
					xhr.responseType = 'text';
					xhr.send();
				}
			}).catch(() => {
				// eslint-disable-next-line prefer-promise-reject-errors -- the controller reads reason.item
				reject({
					item: this,
					type: 'error',
				});
			});
		});
	}

	render(): HTMLElement | null | void
	{
		// A node without a title gives no extension, its code is shown as plain text
		const title = this.getTitle() ?? '';
		const ext = title.slice(Math.max(0, title.lastIndexOf('.') + 1));

		const rendered = Dom.create('div', {
			props: {
				tabIndex: 2208,
			},
			attrs: {
				className: 'ui-viewer-item-document-content',
			},
			style: {
				width: '100%',
				height: '100%',
				paddingTop: '85px',
				background: 'rgba(0, 0, 0, 0.1)',
				overflow: 'auto',
			},
			children: [
				Dom.create('pre', {
					children: [
						this.codeNode = Dom.create('code', {
							props: {
								className: hljs.getLanguage(ext) ? ext : 'plaintext',
							},
							style: {
								fontSize: '14px',
								textAlign: 'left',
							},
							text: this.content,
						}),
					],
				}),
			],
		});

		return rendered;
	}

	getContentWidth(): Promise<number>
	{
		return Promise.resolve((this.codeNode as HTMLElement).offsetWidth);
	}

	afterRender(): void
	{
		hljs.highlightBlock(this.codeNode as HTMLElement);
	}
}
