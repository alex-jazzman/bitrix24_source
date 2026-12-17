import { addCustomEvent, Dom, Event, Loc, Tag } from 'main.core';
import { FocusTrap } from 'ui.a11y';
import { type EditorData, type EditorState } from '../../model/editor/editor';

type Callbacks = {
	onClose: () => void,
	onGenerate: () => void,
	onSave: () => void,
	onChange: (code: string, value: string) => void,
};

export class MetricEditorPopup
{
	#dialog: InstanceType<typeof BX.CDialog>;
	#focusTrap: FocusTrap;
	#content: HTMLElement;
	#save: InstanceType<typeof BX.CWindowButton>;
	#generate: InstanceType<typeof BX.CWindowButton>;
	#form: HTMLFormElement | null = null;
	#data: EditorData | null = null;
	#inputs = new Map<string, HTMLInputElement>();
	#error: HTMLElement;
	#callbacks: Callbacks;
	#destroyed = false;
	#closing = false;
	#closeNotified = false;

	constructor(callbacks: Callbacks)
	{
		this.#callbacks = callbacks;
		this.#content = Tag.render`<div></div>`;
		this.#error = Tag.render`<div class="adm-info-message" role="alert"></div>`;
		this.#save = new BX.CWindowButton({
			title: Loc.getMessage('INTRANET_AS_ADMIN_EDITOR_SAVE'),
			id: 'intranet-annual-summary-editor-save',
			className: 'adm-btn-save',
			action: () => {
				if (this.#form?.reportValidity())
				{
					callbacks.onSave();
				}
			},
		});
		this.#dialog = new BX.CDialog({
			title: Loc.getMessage('INTRANET_AS_ADMIN_EDITOR_LOADING') ?? '',
			content: this.#content,
			width: 700,
			height: 500,
			draggable: true,
			resizable: false,
			buttons: [this.#save, BX.CDialog.btnClose],
		});
		this.#generate = new BX.CWindowButton({
			title: Loc.getMessage('INTRANET_AS_ADMIN_EDITOR_GENERATE'),
			id: 'intranet-annual-summary-editor-generate',
			action: callbacks.onGenerate,
		});
		this.#generate.Button(this.#dialog);
		const container = this.#dialog.Get();
		const title = this.#dialog.PARTS.TITLE_CONTAINER;
		title.id = 'intranet-annual-summary-editor-title';
		Dom.attr(container, { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': title.id });
		this.#focusTrap = new FocusTrap(container, {
			initialFocus: () => this.#dialog.btnClose.btn,
			restoreFocus: true,
		});
		addCustomEvent(this.#dialog, 'onWindowClose', (_dialog: InstanceType<typeof BX.CDialog>, destroyed: boolean) => {
			this.#destroyed = destroyed === true;
			if (!this.#closeNotified)
			{
				this.#closeNotified = true;
				this.#closing = true;
				try
				{
					callbacks.onClose();
				}
				finally
				{
					this.#closing = false;
				}
			}
		});
		addCustomEvent(this.#dialog, 'onWindowUnRegister', () => {
			this.#focusTrap.deactivate();
			if (this.#destroyed)
			{
				this.#focusTrap.destroy();
			}
		});
	}

	isDestroyed(): boolean
	{
		return this.#destroyed;
	}

	render(state: EditorState): void
	{
		if (state.status === 'closed')
		{
			this.#close();

			return;
		}

		Dom.attr(this.#content, 'aria-busy', state.status === 'loading' || state.status === 'saving');
		this.#save.btn.disabled = !state.data || state.status === 'saving';
		if (state.data)
		{
			this.#renderData(state.data, state);
		}
		else
		{
			Dom.clean(this.#content);
			this.#form = null;
			this.#data = null;
			this.#inputs.clear();
			const message = Loc.getMessage(`INTRANET_AS_ADMIN_EDITOR_${state.error ? 'LOAD_FAILED' : 'LOADING'}`) ?? '';
			this.#dialog.SetTitle(message);
			if (state.error)
			{
				Dom.append(this.#error, this.#content);
			}
			else
			{
				this.#content.textContent = message;
			}
		}
		Dom.style(this.#error, 'display', state.error ? '' : 'none');
		this.#error.textContent = state.error
			? Loc.getMessage(`INTRANET_AS_ADMIN_EDITOR_${state.error.toUpperCase()}_FAILED`) ?? ''
			: ''
		;

		if (!this.#dialog.visible())
		{
			this.#closeNotified = false;
			this.#dialog.Show();
			this.#focusTrap.activate();
		}
	}

	#close(): void
	{
		if (!this.#closing && this.#dialog.visible())
		{
			this.#dialog.Close();
		}
	}

	#renderData(data: EditorData, state: EditorState): void
	{
		this.#dialog.SetTitle(Loc.getMessage('INTRANET_AS_ADMIN_EDITOR_TITLE', {
			'#USER_NAME#': data.user.name,
			'#USER_ID#': String(data.user.id),
		}) ?? '');
		this.#generate.btn.disabled = state.status === 'saving';
		if (this.#data !== data)
		{
			Dom.clean(this.#content);
			Dom.append(this.#error, this.#content);
			Dom.append(this.#generate.btn, this.#content);
			this.#renderForm(data, state);
			this.#data = data;
		}

		for (const [code, input] of this.#inputs)
		{
			if (input.value !== state.values[code])
			{
				input.value = state.values[code];
			}
			input.disabled = state.status === 'saving';
		}
	}

	#renderForm(data: EditorData, state: EditorState): void
	{
		const form = Tag.render`<form></form>` as HTMLFormElement;
		this.#inputs.clear();
		const body = Tag.render`<tbody></tbody>`;
		const table = Tag.render`<table class="adm-detail-content-table edit-table">${body}</table>`;
		data.fields.forEach((field, index) => {
			const input = Tag.render`<input type="number" step="1" inputmode="numeric">` as HTMLInputElement;
			input.id = `intranet-annual-summary-editor-field-${index}`;
			input.name = field.code;
			input.min = String(field.min);
			input.max = String(field.max);
			input.value = state.values[field.code];
			input.disabled = state.status === 'saving';
			this.#inputs.set(field.code, input);
			const label = Tag.render`<label></label>` as HTMLLabelElement;
			label.htmlFor = input.id;
			label.textContent = field.label;
			Event.bind(input, 'input', () => this.#callbacks.onChange(field.code, input.value));
			Dom.append(Tag.render`
				<tr>
					<td class="adm-detail-content-cell-l">${label}</td>
					<td class="adm-detail-content-cell-r">${input}</td>
				</tr>
			`, body);
		});
		Event.bind(form, 'submit', (event: SubmitEvent) => {
			event.preventDefault();
			if (form.reportValidity())
			{
				this.#callbacks.onSave();
			}
		});
		Dom.append(table, form);
		Dom.append(form, this.#content);
		this.#form = form;
	}
}
