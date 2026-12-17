import { Cache, Dom, Extension, Loc, Tag, Type, Validation } from 'main.core';
import { type MemoryCache } from 'main.core.cache';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { TagSelector } from 'ui.entity-selector';
import 'phone_number';
import './style.css';
import { type InvitationProvider } from './provider/invitation-provider';
import { InvitationToGroup } from './provider/invitation-to-group';
import { InvitationToPortal } from './provider/invitation-to-portal';
import { InvitationToDepartment } from './provider/invitation-to-department';
import { InvitationToDepartmentGroup } from './provider/invitation-to-department-group';

export const InvitationInputType: {
	PHONE: InvitationInputTypeValue,
	EMAIL: InvitationInputTypeValue,
	ALL: InvitationInputTypeValue,
} = {
	PHONE: 'phone',
	EMAIL: 'email',
	ALL: 'all',
};

export type InvitationInputTypeValue = 'phone' | 'email' | 'all';

type ServerErrorMessageFormatter = (message: string, code?: string | number) => string;

export type InvitationInputOptionType = {
	inputType?: InvitationInputTypeValue,
	placeholder?: ?string,
	minHeight?: ?number,
	showErrorBeforeSubmit?: ?boolean,
	showErrorAfterSubmit?: ?boolean,
	formatServerErrorMessage?: ServerErrorMessageFormatter,
	onReadySave?: () => void,
	onUnreadySave?: () => void,
	id?: ?string,
};

export class InvitationInput extends EventEmitter
{
	#cache: MemoryCache = new Cache.MemoryCache();
	#invalidPhoneNumbersTagIds: Array<string> = [];
	#isReadySendInvitation: boolean = false;
	#placeholder: string;
	#inputType: InvitationInputTypeValue;
	#isPhoneEnabled: boolean;
	#isEmailEnabled: boolean;
	#userLang: string = null;
	#minHeight: ?number = null;
	#showErrorBeforeSubmit: boolean;
	#showErrorAfterSubmit: boolean;
	#formatServerErrorMessage: ?ServerErrorMessageFormatter;
	#onReadySave: ?Function;
	#onUnreadySave: ?Function;
	#id: string;

	constructor(options: InvitationInputOptionType)
	{
		super();
		this.#inputType = options?.inputType ?? InvitationInputType.ALL;
		this.setEventNamespace('BX.Intranet.InvitationInput');

		this.#minHeight = options?.minHeight;
		this.#showErrorBeforeSubmit = Type.isBoolean(options?.showErrorBeforeSubmit)
			? options.showErrorBeforeSubmit
			: false;
		this.#showErrorAfterSubmit = Type.isBoolean(options?.showErrorAfterSubmit)
			? options.showErrorAfterSubmit
			: true;
		this.#formatServerErrorMessage = Type.isFunction(options?.formatServerErrorMessage)
			? options.formatServerErrorMessage
			: null;

		const settings = Extension.getSettings('intranet.invitation-input');
		if (this.#inputType === InvitationInputType.PHONE && !settings?.isInvitationByPhoneAvailable)
		{
			throw new Error('Incorrect component operation parameters.');
		}

		this.#isPhoneEnabled = [InvitationInputType.ALL, InvitationInputType.PHONE].includes(this.#inputType)
			&& Boolean(settings?.isInvitationByPhoneAvailable);
		this.#isEmailEnabled = [InvitationInputType.ALL, InvitationInputType.EMAIL].includes(this.#inputType);
		this.#placeholder = Type.isStringFilled(options?.placeholder) ? options.placeholder : this.#getDefaultPlaceholder();
		this.#onReadySave = Type.isFunction(options?.onReadySave) ? options.onReadySave : null;
		this.#onUnreadySave = Type.isFunction(options?.onUnreadySave) ? options.onUnreadySave : null;
		this.#id = Type.isStringFilled(options?.id) ? options.id : BX.Text.getRandom(5);
	}

	changeLanguage(lang: string): void
	{
		if (Type.isString(lang))
		{
			this.#userLang = lang;
		}
	}

	getTagSelector(): TagSelector
	{
		return this.#cache.remember('tagSelector', () => {
			return new TagSelector({
				id: `intranet-invitation-input-${Math.random(4)}`,
				showTextBox: true,
				showAddButton: false,
				placeholder: this.#placeholder,
				tagTextColor: '#1E8D36',
				tagBgColor: '#D4FDB0',
				tagMaxWidth: 200,
				events: {
					onAfterTagRemove: this.#onAfterTagRemove.bind(this),
					onBeforeTagAdd: this.#onBeforeTagAdd.bind(this),
					onEnter: this.#onEnter.bind(this),
					onBlur: this.#onBlur.bind(this),
					onInput: this.#onInput.bind(this),
					onContainerClick: this.#onContainerClick.bind(this),
				},
			});
		});
	}

	isReadySendInvitation(): boolean
	{
		return this.#isReadySendInvitation;
	}

	render(): HTMLElement
	{
		return this.#cache.remember('node', () => {
			this.getTagSelector().renderTo(this.getWrapper());
			this.getTagSelector().focusTextBox();

			if (Type.isNumber(this.#minHeight))
			{
				const itemsContainer = (this.getTagSelector().getItemsContainer());
				Dom.style(itemsContainer, 'min-height', `${this.#minHeight}px`);
			}

			return this.getWrapper();
		});
	}

	renderTo(node: HTMLElement): void
	{
		Dom.append(this.render(), node);
	}

	getWrapper(): HTMLDivElement
	{
		return this.#cache.remember('wrapper', () => {
			return Tag.render`
				<div data-test-id="${this.#id}" class="intranet-invitation-wrapper"></div>
			`;
		});
	}

	inviteToGroup(groupId: number): Promise
	{
		const invitationProvider = new InvitationToGroup(
			groupId,
			this.#getPreparedUserList(),
		);

		return this.#invite(invitationProvider);
	}

	inviteToPortal(): Promise
	{
		const invitationProvider = new InvitationToPortal(this.#getPreparedUserList());

		return this.#invite(invitationProvider);
	}

	inviteToPortalWithDeliveryResult(invitations: Array): Promise
	{
		const invitationProvider = new InvitationToPortal([]);

		return invitationProvider.inviteWithDeliveryResult(invitations);
	}

	showError(message: string): void
	{
		this.#removeErrorBlock();
		this.#addErrorBlockByMessage(message);
	}

	clearError(): void
	{
		this.#removeErrorBlock();
	}

	inviteToDepartment(departmentIds: Array<number>): Promise
	{
		const invitationProvider = new InvitationToDepartment(this.#getPreparedUserList(), departmentIds);

		return this.#invite(invitationProvider);
	}

	inviteToDepartmentGroup(departmentIds: Array<number>, groupIds: Array<number>, analyticsData: ?Object): Promise
	{
		const invitationProvider = new InvitationToDepartmentGroup({
			users: this.#getPreparedUserList(),
			analyticsData,
			departmentIds,
			groupIds,
		});

		return this.#invite(invitationProvider);
	}

	hasErrorTags(): boolean
	{
		return this.#getErrorTags().length > 0;
	}

	isEmptyTags(): boolean
	{
		return this.getTagSelector().getTags().length === 0;
	}

	addContact(value: string): void
	{
		this.getTagSelector().addTag({
			id: value,
			title: value,
			entityId: 'invitation-tag',
			entityType: this.#getEntityTypeByValue(value),
		});
	}

	#invite(invitationProvider: InvitationProvider): Promise
	{
		return new Promise((resolve, reject) => {
			this.#removeErrorBlock();

			if (this.#getErrorTags().length > 0)
			{
				this.#addErrorBlockByMessage(this.#getDefaultValidationMessage());
				reject(this.#getDefaultValidationMessage());
			}
			else if (this.getTagSelector().getTags().length === 0)
			{
				this.#addErrorBlockByMessage(this.#getEmptyValidationMessage());
				reject(this.#getEmptyValidationMessage());
			}
			else
			{
				invitationProvider.invite().then((response) => {
					this.getTagSelector().removeTags();
					this.#setUnreadySaveState();
					resolve(response);
				}).catch((response) => {
					const errors = Type.isArray(response?.errors) ? response.errors : [];
					const serverMessage = errors[0]?.message;
					const fallbackMessage = Loc.getMessage('INTRANET_CONTROLLER_INVITE_ERROR_INVALID_RESPONSE');
					const message = Type.isStringFilled(serverMessage) && serverMessage.trim().length > 0
						? serverMessage
						: fallbackMessage
					;

					if (this.#showErrorAfterSubmit)
					{
						const displayMessage = this.#formatServerErrorMessage
							? (this.#formatServerError(errors) ?? fallbackMessage)
							: message
						;
						this.#addErrorBlockByMessage(displayMessage);
					}
					else
					{
						this.getTagSelector().removeTags();
					}

					reject(message);
				});
			}
		});
	}

	#formatServerError(errors: Array): ?Text
	{
		for (const error of errors)
		{
			const message = this.#formatServerErrorMessage(
				Type.isString(error?.message) ? error.message : '',
				error?.code,
			);
			if (Type.isStringFilled(message))
			{
				return document.createTextNode(message);
			}
		}

		return null;
	}

	#getPreparedUserList(): Array
	{
		this.#removeErrorBlock();
		const selector = this.getTagSelector();
		const tags = selector.getTags();
		const users = [];

		tags.forEach((tag) => {
			if (this.#isEmailEnabled && tag.getEntityType() === 'email')
			{
				users.push({
					email: tag.getTitle(),
					languageId: this.#userLang,
				});
			}

			if (
				tag.getEntityType() === 'phone'
				&& this.#isPhoneEnabled
				&& !this.#invalidPhoneNumbersTagIds.includes(tag.getId())
			)
			{
				users.push({
					phone: tag.getTitle(),
				});
			}
		});

		return users;
	}

	#getErrorTags(): Array
	{
		const selector = this.getTagSelector();
		const tags = selector.getTags();
		const errorTags = [];

		tags.forEach((tag) => {
			if (tag.getEntityType() === 'error')
			{
				errorTags.push(tag);
			}

			if (
				tag.getEntityType() === 'phone'
				&& this.#isPhoneEnabled
				&& this.#invalidPhoneNumbersTagIds.includes(tag.getId())
			)
			{
				errorTags.push(tag);
			}
		});

		return errorTags;
	}

	#setReadySaveState(): void
	{
		this.emit('onReadySave');
		this.#isReadySendInvitation = true;
		this.#onReadySave?.();
	}

	#setUnreadySaveState(): void
	{
		this.emit('onUnreadySave');
		this.#isReadySendInvitation = false;
		this.#onUnreadySave?.();
	}

	#getPhoneParser(): BX.PhoneNumberParser
	{
		return BX.PhoneNumberParser.getInstance();
	}

	#getDefaultPlaceholder(): string
	{
		if (this.#isPhoneEnabled && !this.#isEmailEnabled)
		{
			return Loc.getMessage('INTRANET_INVITATION_INPUT_PLACEHOLDER_PHONE');
		}

		if (!this.#isPhoneEnabled && this.#isEmailEnabled)
		{
			return Loc.getMessage('INTRANET_INVITATION_INPUT_PLACEHOLDER');
		}

		return Loc.getMessage('INTRANET_INVITATION_INPUT_PLACEHOLDER_WITH_PHONE');
	}

	#getDefaultValidationMessage(): string
	{
		if (this.#isPhoneEnabled && !this.#isEmailEnabled)
		{
			return Loc.getMessage('INTRANET_INVITATION_INPUT_VALIDATION_MESSAGE_PHONE');
		}

		if (!this.#isPhoneEnabled && this.#isEmailEnabled)
		{
			return Loc.getMessage('INTRANET_INVITATION_INPUT_VALIDATION_MESSAGE');
		}

		return Loc.getMessage('INTRANET_INVITATION_INPUT_VALIDATION_MESSAGE_WITH_PHONE_MSGVER_1');
	}

	#getEmptyValidationMessage(): string
	{
		if (this.#isPhoneEnabled && !this.#isEmailEnabled)
		{
			return Loc.getMessage('INTRANET_INVITATION_INPUT_VALIDATION_MESSAGE_PHONE');
		}

		if (!this.#isPhoneEnabled && this.#isEmailEnabled)
		{
			return Loc.getMessage('INTRANET_INVITATION_INPUT_EMPTY_MESSAGE');
		}

		return Loc.getMessage('INTRANET_INVITATION_INPUT_EMPTY_MESSAGE_WITH_PHONE');
	}

	#onAfterTagRemove(event: BaseEvent): void
	{
		const selector = event.getTarget();

		const tags = selector.getTags();
		const errorTags = tags.filter((item) => item.getEntityType() === 'error');

		if (errorTags.length === 0)
		{
			this.#removeErrorBlock();
		}

		if (tags.length === 0)
		{
			this.#setUnreadySaveState();
		}
		else if (errorTags.length === 0)
		{
			this.#setReadySaveState();

			if (this.#showErrorBeforeSubmit)
			{
				this.#removeErrorBlock();
			}
		}
	}

	#onBeforeTagAdd(event: BaseEvent): void
	{
		const { tag } = event.getData();
		const textBox = event.target.getTextBox();
		textBox.placeholder = '';
		this.#setReadySaveState();

		if (tag.getEntityType() === 'error')
		{
			this.#setErrorStateForTag(tag);
			this.#setTextBoxInvalidState();

			if (this.#showErrorBeforeSubmit)
			{
				this.#addErrorBlockByMessage(this.#getDefaultValidationMessage());
			}
		}

		if (tag.getEntityType() === 'phone')
		{
			this.#getPhoneParser().parse(tag.getTitle()).then((result) => {
				if (!this.getTagSelector().getTags().includes(tag))
				{
					return;
				}

				if (result.valid)
				{
					tag.setTitle(result.rawNumber);
				}
				else
				{
					this.#setErrorStateForTag(tag);
					this.#invalidPhoneNumbersTagIds.push(tag.getId());
					this.#setTextBoxInvalidState();
					this.#addErrorBlockByMessage(this.#getDefaultValidationMessage());
				}
				tag.render();
			}).catch(() => {});
		}
	}

	#setErrorStateForTag(tag): void
	{
		tag.setTextColor('#E92F2A');
		tag.setBgColor('#FFDCDB');
	}

	#onEnter(event: BaseEvent): void
	{
		const selector = event.getTarget();
		const value = selector.getTextBoxValue();

		if (value && !/^\s*$/.test(value))
		{
			this.#addTagByValue(value);
		}
	}

	#onBlur(event: BaseEvent): void
	{
		this.#onEnter(event);
	}

	#onInput(event: BaseEvent): void
	{
		this.#setReadySaveState();
		const selector = event.target;
		const inputEvent = event.getData().event;
		const specialSymbols = [' ', ','];
		let value = selector.getTextBoxValue();

		const index = specialSymbols.indexOf(inputEvent.data);

		if (index === -1)
		{
			return;
		}

		const symbol = specialSymbols[index];

		if (value.endsWith(symbol))
		{
			value = value.slice(0, -1);
		}

		if (value)
		{
			this.#addTagByValue(value);
		}
	}

	#onContainerClick(): void
	{
		this.getTagSelector().getTextBox().focus();
	}

	#getEntityTypeByValue(value: string): string
	{
		const isPhone = this.#isPhoneEnabled ? this.#isPhone(value) : false;
		const isEmail = this.#isEmailEnabled ? (Validation.isEmail(value) && /^[^@]+@[^@]+\.[^@]+$/.test(value)) : false;

		if (isEmail)
		{
			return 'email';
		}

		if (isPhone)
		{
			return 'phone';
		}

		return 'error';
	}

	#addTagByValue(value: string): void
	{
		const parsedValues = this.#parseValue(value);

		parsedValues.forEach((part) => {
			this.addContact(part);
		});
		this.getTagSelector().clearTextBox();
	}

	#parseValue(value: string): Array<string>
	{
		const parts = value.split(/[\s,]+/);

		return parts.filter((part) => part.length > 0);
	}

	#isPhone(value: string): boolean
	{
		return BX.PhoneNumber.getValidNumberRegex().test(value);
	}

	#addErrorBlockByMessage(message: string | Text): void
	{
		if (this.getWrapper().querySelector('.intranet-invitation-input-error__wrapper'))
		{
			return;
		}

		const errorBlock = this.#createErrorBlockByMessage(message);
		this.getWrapper().append(errorBlock);
		this.#setTextBoxInvalidState(errorBlock.id);
		this.#setUnreadySaveState();

		if (!Dom.hasClass(this.getTagSelector().getOuterContainer(), '--error'))
		{
			Dom.addClass(this.getTagSelector().getOuterContainer(), '--error');
		}
	}

	#removeErrorBlock(): void
	{
		const errorBlock = this.getWrapper()
			.querySelector('.intranet-invitation-input-error__wrapper');

		if (errorBlock)
		{
			errorBlock.remove();
		}

		const textBox = this.getTagSelector().getTextBox();
		textBox.removeAttribute('aria-describedby');
		if (this.#getErrorTags().length === 0)
		{
			textBox.removeAttribute('aria-invalid');
		}

		if (Dom.hasClass(this.getTagSelector().getOuterContainer(), '--error'))
		{
			Dom.removeClass(this.getTagSelector().getOuterContainer(), '--error');
		}
	}

	#createErrorBlockByMessage(message: string | Text): HTMLElement
	{
		const text = Type.isString(message) ? document.createTextNode(message) : message;

		return Tag.render`
			<div
				id="${this.#id}-error"
				class="intranet-invitation-input-error__wrapper"
				role="alert"
				aria-atomic="true"
				data-testid="${this.#id}-error"
			>
				<span class="intranet-invitation-input-error__text">${text}</span>
			</div>
		`;
	}

	#setTextBoxInvalidState(errorId: ?string = null): void
	{
		const textBox = this.getTagSelector().getTextBox();
		textBox.setAttribute('aria-invalid', 'true');

		if (Type.isStringFilled(errorId))
		{
			textBox.setAttribute('aria-describedby', errorId);
		}
	}
}
