import { Dom, Event, Runtime, Tag, Text, Type } from 'main.core';
import { Button, ButtonColor, ButtonSize } from 'ui.buttons';

type Field = {
	value: mixed,
	property: {
		Settings: {
			messages: { [code: string]: string },
			appId: number,
		},
	},
};

export class VibecodeconnectorAppEventTriggerRenderer
{
	#messages: { [code: string]: string } = {};
	#appId: number = 0;
	#form: ?HTMLFormElement = null;
	#schemaInput: ?HTMLTextAreaElement = null;
	#statusNode: ?HTMLElement = null;

	getControlRenderers(): { [customType: string]: (field: Field) => HTMLElement }
	{
		return {
			JsonSchema: (field: Field) => this.#renderSchema(field),
		};
	}

	afterFormRender(form: HTMLFormElement): void
	{
		this.#form = form;
		Event.bind(form, 'change', this.#onFormChange);
		this.#syncSchemaRow();
	}

	destroy(): void
	{
		if (this.#form)
		{
			Event.unbind(this.#form, 'change', this.#onFormChange);
		}
		this.#form = null;
	}

	#onFormChange = (event: Event): void => {
		if (event.target.name === 'AppId')
		{
			this.#appId = Number(event.target.value) || 0;
			this.#syncSchemaRow();
		}
	};

	#renderSchema(field: Field): HTMLElement
	{
		const { messages, appId } = field.property.Settings;
		this.#messages = messages;
		this.#appId = appId;

		this.#schemaInput = Tag.render`
			<textarea
				name="JsonSchema"
				rows="8"
				class="bizproc-type-control bizproc-type-control-text"
				data-test-id="vibecode-app-event-trigger-schema-input"
				oninput="${() => this.#showStatus()}"
			></textarea>
		`;
		this.#schemaInput.value = Type.isString(field.value) ? field.value : '';
		this.#statusNode = Tag.render`
			<div class="vibecode-app-event-trigger__status" data-test-id="vibecode-app-event-trigger-schema-status"></div>
		`;
		const templateButton = new Button({
			text: messages.TEMPLATE_BUTTON,
			size: ButtonSize.EXTRA_SMALL,
			color: ButtonColor.LIGHT_BORDER,
			className: 'vibecode-app-event-trigger__template',
			props: { type: 'button', 'data-test-id': 'vibecode-app-event-trigger-schema-template' },
			onclick: () => this.#insertTemplate(),
		}).render();

		this.#showStatus();
		this.#syncSchemaRow();

		return Tag.render`
			<div class="vibecode-app-event-trigger__field" data-test-id="vibecode-app-event-trigger-schema">
				${this.#schemaInput}
				${this.#statusNode}
				${templateButton}
				<div
					class="vibecode-app-event-trigger__description"
					data-test-id="vibecode-app-event-trigger-schema-description"
				>${Text.encode(messages.SCHEMA_DESCRIPTION)}</div>
			</div>
		`;
	}

	#showStatus(): void
	{
		const text = this.#schemaInput.value.trim();
		const isValid = this.#isJsonObject(text);

		this.#statusNode.textContent = text === '' ? '' : this.#messages[isValid ? 'SCHEMA_VALID' : 'SCHEMA_INVALID'];
		Dom.toggleClass(this.#statusNode, '--valid', isValid);
	}

	#isJsonObject(text: string): boolean
	{
		try
		{
			return Type.isPlainObject(JSON.parse(text));
		}
		catch
		{
			return false;
		}
	}

	#insertTemplate(): Promise<void>
	{
		const insert = () => {
			this.#schemaInput.value = this.#buildTemplate();
			this.#showStatus();
		};

		if (this.#schemaInput.value.trim() === '')
		{
			insert();

			return Promise.resolve();
		}

		return Runtime.loadExtension('ui.dialogs.messagebox').then(({ MessageBox }) => {
			MessageBox.confirm(this.#messages.TEMPLATE_CONFIRM, (messageBox) => {
				insert();
				messageBox.close();
			});
		});
	}

	#buildTemplate(): string
	{
		const template = {
			title: this.#messages.TEMPLATE_TITLE,
			description: this.#messages.TEMPLATE_DESCRIPTION,
			type: 'object',
			properties: {
				status: { type: 'string', enum: ['new', 'done'] },
				amount: { type: 'number' },
				tags: { type: 'array', items: { type: 'string' } },
			},
			required: ['status'],
		};

		return JSON.stringify(template, null, 2);
	}

	#syncSchemaRow(): void
	{
		const row = this.#form?.querySelector('#row_JsonSchema');
		if (this.#appId > 0)
		{
			Dom.show(row);
		}
		else
		{
			Dom.hide(row);
		}
	}
}
