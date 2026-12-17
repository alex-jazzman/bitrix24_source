import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { HelpMessage } from 'ui.section';
import { Badge } from './component/badge';

export type HelpMessageProvider = (id: string, inputNode: HTMLElement | null) => HelpMessage | null;

export type BaseFieldParams = {
	label?: string;
	id?: string;
	inputName?: string;
	isEnable?: boolean;
	bannerCode?: string;
	helpDesk?: string;
	helpMessageProvider?: HelpMessageProvider;
	isFieldDisabled?: boolean;
	badge?: string;
};

export class BaseField extends EventEmitter
{
	#id: string = '';
	#inputName: string = '';
	field!: HTMLElement;
	#isEnable: boolean = true;
	#bannerCode: string | null = null;
	#helpDeskCode: string | null = null;
	#label: string = '';
	#helpMessageProvider: HelpMessageProvider | null = null;
	#helpMessage: HelpMessage | null = null;
	#errorContainer: HTMLElement | null = null;
	#isFieldDisabled: boolean = false;
	#badge: Badge | null = null;

	constructor(params: BaseFieldParams)
	{
		super();
		this.setEventNamespace('UI.Section');

		this.#label = Type.isStringFilled(params.label) ? params.label : '';
		if (Type.isStringFilled(params.id))
		{
			this.#id = params.id;
		}
		else
		{
			this.#id = this.prefixId() + Text.getRandom(8);
		}

		if (Type.isStringFilled(params.inputName))
		{
			this.#inputName = params.inputName;
		}
		else
		{
			this.#inputName = Text.getRandom(8);
		}
		this.#isEnable = params.isEnable !== false;
		this.#bannerCode = Type.isStringFilled(params.bannerCode) ? params.bannerCode : null;
		this.#helpDeskCode = Type.isStringFilled(params.helpDesk) ? params.helpDesk : null;
		this.#helpMessageProvider = Type.isFunction(params.helpMessageProvider) ? params.helpMessageProvider : null;
		this.#isFieldDisabled = Type.isBoolean(params.isFieldDisabled) ? params.isFieldDisabled : false;

		this.#badge = Type.isStringFilled(params.badge) ? new Badge({ text: params.badge }) : null;

		BaseField.#subscribeOnBeforeSave(this);
	}

	// The global emitter outlives fields, so the handler must not keep a strong reference to the field.
	static #subscribeOnBeforeSave(field: BaseField): void
	{
		const fieldRef = new WeakRef(field);
		const handler = () => {
			const target = fieldRef.deref();
			if (target)
			{
				target.cleanError();
			}
			else
			{
				EventEmitter.unsubscribe(EventEmitter.GLOBAL_TARGET, 'BX.Intranet.Settings:onBeforeSave', handler);
			}
		};

		EventEmitter.subscribe(EventEmitter.GLOBAL_TARGET, 'BX.Intranet.Settings:onBeforeSave', handler);
	}

	getHelpMessage(): HelpMessage | null
	{
		if (this.#helpMessage instanceof HelpMessage)
		{
			return this.#helpMessage;
		}
		this.#helpMessage = Type.isFunction(this.#helpMessageProvider)
			? this.#helpMessageProvider(this.getId(), this.getInputNode())
			: null;

		return this.#helpMessage;
	}

	cleanError()
	{
		Dom.clean(this.#errorContainer);
		Dom.removeClass(this.getErrorBox(), '--error');
	}

	setErrors(errorMessages: string[]): void
	{
		this.cleanError();
		if (Type.isArray(errorMessages) && errorMessages.length > 0)
		{
			Dom.addClass(this.getErrorBox(), '--error');
			for (const message of errorMessages)
			{
				const error = Tag.render`
					<div class="ui-section__error-message">
						<span class="ui-icon-set --warning"></span>
						<span>${message}</span>
					</div>
				`;
				Dom.append(error, this.renderErrors());
			}
		}
	}

	getErrorBox(): HTMLElement | null
	{
		return this.getInputNode();
	}

	renderErrors(): HTMLElement
	{
		if (this.#errorContainer)
		{
			return this.#errorContainer;
		}

		const container = Tag.render`<div class="ui-section__error-container"></div>`;
		this.#errorContainer = container;

		return container;
	}

	getId(): string
	{
		return this.#id;
	}

	getLabel(): string
	{
		return this.#label;
	}

	prefixId(): string
	{
		return '';
	}

	getValue(): string
	{
		return '';
	}

	getName(): string
	{
		return this.#inputName;
	}

	getInputNode(): HTMLElement | null
	{
		return null;
	}

	setName(name: string): void
	{
		this.#inputName = name;
	}

	cancel(): void
	{}

	render(): HTMLElement
	{
		if (this.field)
		{
			return this.field;
		}
		this.field = this.renderContentField();

		return this.field;
	}

	renderContentField(): HTMLElement
	{
		return Tag.render``;
	}

	isEnable(): boolean
	{
		return this.#isEnable;
	}

	getBannerCode(): string | null
	{
		return this.#bannerCode;
	}

	showBanner(): void
	{
		if (this.getBannerCode())
		{
			BX.UI.InfoHelper.show(this.getBannerCode());
		}
	}

	getHelpdeskCode(): string | null
	{
		return this.#helpDeskCode;
	}

	showHelpdesk(): void
	{
		const helpdeskCode = this.getHelpdeskCode();
		if (helpdeskCode)
		{
			(top as Window & { BX: typeof BX }).BX.Helper.show(helpdeskCode);
		}
	}

	renderLockElement(): HTMLElement | string
	{
		if (!this.getBannerCode())
		{
			return '';
		}

		const lockElement = Tag.render`<span class="ui-icon-set --lock field-has-lock"></span>`;

		Event.bind(lockElement, 'click', () => {
			this.showBanner();
		});

		return lockElement;
	}

	renderMoreElement(helpdeskCode: string): HTMLElement
	{
		return Tag.render`
			${this.getMoreElement(helpdeskCode)}
		`;
	}

	getMoreElement(helpdeskCode: string): string
	{
		return `
			<a class="more" href="javascript:top.BX.Helper.show('${helpdeskCode}');">
				${Loc.getMessage('INTRANET_SETTINGS_CANCEL_MORE')}
			</a>
		`;
	}

	isFieldDisabled(): boolean
	{
		return this.#isFieldDisabled;
	}

	getBadge(): Badge | null
	{
		return this.#badge;
	}
}
