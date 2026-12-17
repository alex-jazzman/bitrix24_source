import { Switcher, type SwitcherOptions } from 'ui.switcher';
import { Dom, Tag, Type } from 'main.core';
import 'ui.info-helper';
import { EventEmitter } from 'main.core.events';
import { BaseField, type BaseFieldParams } from './base-field';

export type CheckerParams = BaseFieldParams & {
	title?: string;
	hintOn?: string;
	hintOff?: string;
	hideSeparator?: boolean;
	alignCenter?: boolean;
	noMarginBottom?: boolean;
	checked?: boolean;
	attributeName?: SwitcherOptions['attributeName'];
	handlers?: SwitcherOptions['handlers'];
	colors?: SwitcherOptions['color'];
	size?: SwitcherOptions['size'];
};

export class Checker extends BaseField
{
	switcher: Switcher;
	hintOn: string | undefined;
	hintOff: string | undefined;
	defaultValue: boolean | undefined;
	hideSeparator: boolean | undefined;
	alignCenter: boolean | undefined;
	noMarginBottom: boolean | undefined;
	size: SwitcherOptions['size'];
	#renderMore: HTMLElement | null = null;
	#moreElement: string = '';

	constructor(params: CheckerParams)
	{
		super({ ...params, label: params.title });
		this.hintOn = params.hintOn;
		this.hintOff = params.hintOff;
		this.hideSeparator = params.hideSeparator;
		this.alignCenter = params.alignCenter;
		this.noMarginBottom = params.noMarginBottom;
		this.size = params.size;
		this.defaultValue = params.checked;

		this.switcher = new Switcher({
			inputName: this.getName(),
			checked: params.checked,
			id: this.getId(),
			attributeName: params.attributeName,
			handlers: params.handlers,
			color: params.colors,
			size: params.size,
			disabled: !this.isEnable(),
		});
		if (this.isFieldDisabled())
		{
			this.switcher.disable(true);
		}
		EventEmitter.subscribe(this.switcher, 'toggled', () => {
			if (!this.isEnable())
			{
				this.switcher.check(this.defaultValue!, false);
				if (!Type.isNil(this.getHelpMessage()))
				{
					this.getHelpMessage()!.show();
				}

				return;
			}
			this.switcher.inputNode!.form!.dispatchEvent(new Event('change'));
			this.changeHint(this.isChecked());
			this.emit('change', this.isChecked());
		});
	}

	setHideSeparator(isHide: boolean): void
	{
		this.hideSeparator = isHide;
	}

	getValue(): string
	{
		return this.switcher.inputNode!.value;
	}

	getInputNode(): HTMLElement
	{
		return this.switcher.node;
	}

	prefixId(): string
	{
		return 'checker_';
	}

	isChecked(): boolean
	{
		return this.switcher.isChecked();
	}

	renderMore(): HTMLElement | null
	{
		if (this.#renderMore)
		{
			return this.#renderMore;
		}

		const helpdeskCode = this.getHelpdeskCode();
		this.#renderMore = Type.isNil(helpdeskCode) ? null : this.renderMoreElement(helpdeskCode);

		return this.#renderMore;
	}

	#getMore(): string
	{
		if (!this.#moreElement)
		{
			const helpdeskCode = this.getHelpdeskCode();
			this.#moreElement = Type.isNil(helpdeskCode) ? '' : this.getMoreElement(helpdeskCode);
		}

		return this.#moreElement;
	}

	renderContentField(): HTMLElement
	{
		const lockElement = this.isEnable() ? null : this.renderLockElement();

		return Tag.render`
			<div
				id="${this.getId()}"
				class="
					ui-section__field-switcher
					${this.hideSeparator ? '--hide-separator' : ''}
					${this.alignCenter ? '--align-center --gray-title' : ''}
					${this.noMarginBottom ? '--no-margin-bottom' : ''}
					${this.size ? `--${this.size}` : ''}
				"
			>
				<div class="ui-section__field">
					<div class="ui-section__switcher">
						${this.getInputNode()}
					</div>
					<div class="ui-section__field-inner">
						<div class="ui-section__title">
							${this.getLabel()} ${this.getBadge()?.render()} ${lockElement}
						</div>
						${this.#renderHint(this.isChecked())}
					</div>
				</div>
				${this.renderErrors()}
			</div>
		`;
	}

	getHint(isChecked: boolean): string
	{
		if (!Type.isStringFilled(this.hintOff))
		{
			return Type.isStringFilled(this.hintOn) ? this.hintOn : '';
		}
		const result = isChecked ? this.hintOn : this.hintOff;

		return Type.isStringFilled(result) ? result : '';
	}

	changeHint(isChecked: boolean)
	{
		const hintElement = this.field.querySelector('.ui-section__hint') as HTMLElement | null;
		Dom.replace(hintElement, this.#renderHint(isChecked));
	}

	#renderHint(isChecked: boolean): HTMLElement
	{
		let result = '';
		const moreText = this.#getMore();
		const hintText = this.getHint(isChecked);

		if (hintText.includes('#MORE_DETAILS#'))
		{
			result = hintText.replace('#MORE_DETAILS#', moreText);
		}
		else
		{
			result = `${hintText} ${moreText}`;
		}

		return Tag.render`
			<div class="ui-section__hint">
				${result}
			</div>
		`;
	}
}
