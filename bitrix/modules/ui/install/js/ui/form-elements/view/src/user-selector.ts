import { Dom, Tag, Type, Text } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import {
	TagSelector,
	type Dialog,
	type DialogOptions,
	type EntityOptions,
	type ItemId,
} from 'ui.entity-selector';
import { BaseField, type BaseFieldParams } from './base-field';

export type UserSelectorEncodedValue = {
	id: string | number;
	type: string;
};

export type UserSelectorDecodedValue = {
	type: string | null;
	id: string | null;
};

export type UserSelectorEncodeHandler = (value: UserSelectorEncodedValue) => string | null;
export type UserSelectorDecodeHandler = (value: string) => UserSelectorDecodedValue | null;

export type UserSelectorDialogEvents = {
	[eventName: string]: (event: BaseEvent) => void;
};

// Encoded strings ('U1', 'DR5', 'UA') or ready entity-selector ids (['meta-user', 'all-users'])
export type UserSelectorValue = string | ItemId;

export type UserSelectorParams = BaseFieldParams & {
	className?: string;
	enableUsers?: boolean;
	enableAll?: boolean;
	enableDepartments?: boolean;
	allowFlatDepartments?: boolean;
	// FieldFactory.createUserSelector also accepts an object map and converts it to an array
	values?: Array<UserSelectorValue> | Record<string, UserSelectorValue>;
	entities?: EntityOptions[];
	multiple?: boolean;
	encodeValue?: UserSelectorEncodeHandler;
	decodeValue?: UserSelectorDecodeHandler;
	dialogEvents?: UserSelectorDialogEvents;
};

export class UserSelector extends BaseField
{
	#entitySelector: TagSelector;
	#defaultValues: ItemId[] = [];
	#inputContainer: HTMLElement;
	#encode: UserSelectorEncodeHandler | null = null;
	#decode: UserSelectorDecodeHandler | null = null;
	#className: string | undefined;
	#enableUsers: boolean;
	#enableAll: boolean;
	#enableDepartments: boolean;
	#dialogEvents: UserSelectorDialogEvents | null = null;

	constructor(params: UserSelectorParams)
	{
		super(params);
		this.#encode = Type.isFunction(params.encodeValue) ? params.encodeValue : null;
		this.#decode = Type.isFunction(params.decodeValue) ? params.decodeValue : null;
		this.#inputContainer = Tag.render`<div class="ui-section__input-container"></div>`;
		this.#className = params.className;
		this.#enableUsers = params.enableUsers !== false;
		this.#enableAll = this.#enableUsers && params.enableAll !== false;
		this.#enableDepartments = params.enableDepartments === true;
		this.#dialogEvents = Type.isObject(params.dialogEvents) ? params.dialogEvents : null;

		this.#initInput(params.values);

		const entities = [];

		if (this.#enableUsers)
		{
			entities.push({
				id: 'user',
				options: {
					intranetUsersOnly: true,
				},
			});
		}

		if (this.#enableUsers || this.#enableDepartments)
		{
			entities.push({
				id: 'department',
				options: {
					selectMode: this.#getDepartamentsSelectMode(),
					allowFlatDepartments: Type.isNil(params.allowFlatDepartments)
						? this.#enableDepartments
						: params.allowFlatDepartments,
					allowSelectRootDepartment: this.#enableDepartments,
				},
			});
		}

		if (this.#enableAll)
		{
			entities.push({
				id: 'meta-user',
				options: {
					'all-users': this.#enableAll, // All users
				},
			});
		}

		if (params.entities)
		{
			entities.push(...params.entities);
		}

		const multiple = params.multiple !== false;

		const onChangeSelector = this.onChangeSelector.bind(this);

		const baseEvents: UserSelectorDialogEvents = {
			'Item:onSelect': onChangeSelector,
			'Item:onDeselect': onChangeSelector,
		};

		const events: UserSelectorDialogEvents = { ...baseEvents, ...this.#dialogEvents };

		// targetNode is required in DialogOptions but the tag selector binds it itself
		const dialogOptions: Omit<DialogOptions, 'targetNode'> = {
			id: this.getId(),
			preselectedItems: this.#defaultValues,
			multiple,
			hideOnDeselect: !multiple,
			events,
			entities,
		};

		this.#entitySelector = new TagSelector({
			id: this.getId(),
			textBoxAutoHide: false,
			textBoxWidth: 350,
			maxHeight: 99,
			dialogOptions: dialogOptions as DialogOptions,
			multiple,
		});

		if (!this.isEnable())
		{
			this.#entitySelector.hideAddButton();
			this.#entitySelector.getTextBox().readOnly = true;
			Dom.adjust(this.#entitySelector.getContainer(), {
				events: {
					click: (event) => {
						event.preventDefault();
						if (!Type.isNil(this.getHelpMessage()))
						{
							this.getHelpMessage()!.show();
						}
					},
				},
			});
		}
	}

	#getDepartamentsSelectMode(): string
	{
		if (this.#enableUsers && this.#enableDepartments)
		{
			return 'usersAndDepartments';
		}

		if (this.#enableUsers && !this.#enableDepartments)
		{
			return 'usersOnly';
		}

		return 'departmentsOnly';
	}

	getSelector(): TagSelector
	{
		return this.#entitySelector;
	}

	getInputNode(): HTMLElement
	{
		return this.#entitySelector.getContainer();
	}

	getErrorBox(): HTMLElement
	{
		return this.#entitySelector.getOuterContainer();
	}

	prefixId(): string
	{
		return 'user_selector_';
	}

	renderContentField(): HTMLElement
	{
		const helpdeskCode = this.getHelpdeskCode();
		const moreElement = helpdeskCode ? this.renderMoreElement(helpdeskCode) : '';

		const content = Tag.render`
			<div id="${this.getId()}" class="ui-section__field-user_selector ${this.#className}">
				<div class="ui-section__field">
					<div class="ui-section__field-label">
						${this.getLabel()} ${moreElement}
					</div>
				</div>
				${this.renderErrors()}
				<div class="ui-section__input-box">
					${this.#inputContainer}
				</div>
			</div>
		`;
		this.#entitySelector.renderTo(content.querySelector('.ui-section__field') as HTMLElement);

		return content;
	}

	onChangeSelector(event: BaseEvent): void
	{
		const selectedItems = (event.target as Dialog).getSelectedItems();
		Dom.clean(this.#inputContainer);
		if (Type.isArray(selectedItems))
		{
			selectedItems.forEach((item) => {
				let type = '';
				switch (item.entityId)
				{
					case 'meta-user':
						type = 'AU';
						break;

					case 'department':
						if (item.id.toString().split(':')[1] === 'F')
						{
							type = 'D';
						}
						else
						{
							type = 'DR';
						}
						break;

					case 'user':
						type = 'U';
						break;

					default:
						break;
				}

				if (type)
				{
					const value = Type.isFunction(this.#encode) ? this.#encode({ id: item.id, type }) : item.id;
					if (value)
					{
						Dom.append(this.#createInputElement(value.toString()), this.#inputContainer);
					}
				}
			});
		}
		this.#triggerEventChange();
	}

	#createInputElement(value: unknown): HTMLInputElement
	{
		return Dom.create('input', {
			attrs: {
				name: this.getName(),
				value: Type.isNil(value) ? '' : Text.encode(String(value)),
				type: 'text',
			},
			style: {
				display: 'none',
			},
		}) as HTMLInputElement;
	}

	setValues(values: unknown): void
	{
		if (!Type.isArray(values))
		{
			this.#defaultValues = [];

			return;
		}

		for (const userId of values)
		{
			const value: unknown = Type.isFunction(this.#decode) ? this.#decode(userId as string) : userId;
			const item = this.#resolvePresetValue(value);
			if (item)
			{
				this.#defaultValues.push(item as ItemId);
			}
			else if (Type.isArrayFilled(value))
			{
				this.#defaultValues.push(value as unknown as ItemId);
			}
		}
	}

	#resolvePresetValue(value: unknown): Array<string | number> | null
	{
		if (!Type.isObject(value))
		{
			return null;
		}

		const decoded = value as Partial<UserSelectorDecodedValue>;
		if (!Type.isString(decoded.type) || !Type.isString(decoded.id))
		{
			return null;
		}

		switch (decoded.type)
		{
			case 'AU':
				return ['meta-user', 'all-users'];

			case 'DR':
				return this.#enableDepartments ? ['department', decoded.id] : null;

			case 'D':
				return this.#enableDepartments ? ['department', `${decoded.id}:F`] : null;

			case 'U':
				return ['user', decoded.id];

			default:
				return null;
		}
	}

	#initInput(values: UserSelectorParams['values'])
	{
		if (Type.isArray(values))
		{
			for (const value of values)
			{
				const input = this.#createInputElement(value);
				Dom.append(input, this.#inputContainer);
			}
			this.setValues(values);
		}
	}

	#triggerEventChange()
	{
		const input = this.#inputContainer.firstChild;
		let form: HTMLFormElement | null = null;
		if (Type.isNil(input))
		{
			const placeholder = this.#createInputElement('');
			Dom.append(placeholder, this.#inputContainer);
			form = placeholder.form;
			Dom.remove(placeholder);
		}
		else
		{
			form = (input as HTMLInputElement).form;
		}
		form!.dispatchEvent(new Event('change'));
	}
}
