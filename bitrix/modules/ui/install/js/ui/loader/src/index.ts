import { Dom, Tag, Type } from 'main.core';
import './style.css';

export type LoaderSize = 'XS' | 'S' | 'M' | 'L' | 'XL';

export type LoaderOptions = {
	// Any value is accepted at runtime: a non-element target is ignored with a warning (Vue refs are typed unknown).
	target?: unknown;
	type?: string | null;
	// Any case is accepted at runtime; unknown values are ignored.
	size?: LoaderSize | Lowercase<LoaderSize> | (string & {}) | null;
	color?: string | null;
};

const SIZE_CLASSES: Record<string, string> = {
	XS: 'ui-loader__bullet--xs',
	S: 'ui-loader__bullet--sm',
	M: 'ui-loader__bullet--md',
	L: 'ui-loader__bullet--lg',
	XL: 'ui-loader__bullet--xl',
};

export type LoaderLayout = {
	container: HTMLElement | null;
	bulletContainer: HTMLElement | null;
};

export class Loader
{
	target: HTMLElement | null;
	type: string | null;
	size: string | null;
	color: string | null;
	layout: LoaderLayout;

	constructor(options: LoaderOptions = {})
	{
		const settings: LoaderOptions = Type.isObjectLike(options) ? options : {};

		this.target = Type.isElementNode(settings.target) ? settings.target : null;
		this.type = Type.isString(settings.type) ? settings.type : null;
		this.size = Type.isString(settings.size) ? settings.size : null;
		this.color = Type.isStringFilled(settings.color) ? settings.color : null;

		this.layout = {
			container: null,
			bulletContainer: null,
		};
	}

	private getContainer(): HTMLElement
	{
		if (!this.layout.container)
		{
			this.layout.container = Tag.render<HTMLElement>`
				<div class="ui-loader__container ui-loader__scope">
					${this.type === 'BULLET' ? this.bulletLoader() : ''}
				</div>
			`;
		}

		return this.layout.container;
	}

	bulletLoader(): HTMLElement
	{
		const color = this.color ? `background: ${this.color};` : '';

		if (!this.layout.bulletContainer)
		{
			this.layout.bulletContainer = Tag.render<HTMLElement>`
				<div class="ui-loader__bullet">
					<div style="${color}" class="ui-loader__bullet_item"></div>
					<div style="${color}" class="ui-loader__bullet_item"></div>
					<div style="${color}" class="ui-loader__bullet_item"></div>
					<div style="${color}" class="ui-loader__bullet_item"></div>
					<div style="${color}" class="ui-loader__bullet_item"></div>
				</div>
			`;
		}

		return this.layout.bulletContainer;
	}

	show(): void
	{
		Dom.style(this.getContainer(), 'display', 'block');
	}

	hide(): void
	{
		Dom.style(this.getContainer(), 'display', '');
	}

	render(): void
	{
		if (!Type.isElementNode(this.target))
		{
			// eslint-disable-next-line no-console
			console.warn('BX.UI.Loader: target is not a DOM element, the loader is not rendered');

			return;
		}

		Dom.append(this.getContainer(), this.target);
		this.applySize();
	}

	private applySize(): void
	{
		if (this.type !== 'BULLET')
		{
			return;
		}

		Dom.removeClass(this.layout.container, Object.values(SIZE_CLASSES));

		const className = this.size ? SIZE_CLASSES[this.size.toUpperCase()] : null;
		if (className)
		{
			Dom.addClass(this.layout.container, className);
		}
	}
}
