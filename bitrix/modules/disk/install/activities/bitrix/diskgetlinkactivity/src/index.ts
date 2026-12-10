import { Dom, Event, Type, ajax } from 'main.core';

type AfterFormRenderContext = {
	isFieldsFramework: true,
	isActive(): boolean,
	writeFieldValue(fieldName: string, value: string | string[]): boolean,
	applyFieldProperty(fieldName: string, patch: Object): boolean,
};

const TYPE_FIELD = 'type';
const PUBLIC_TYPE = 'public';
const PUBLIC_ROW_SELECTOR = [
	'#row_public_link_expire_date',
	'#row_public_link_password',
	'#row_public_link_access_right',
	'#row_shorten_public_link',
].join(', ');
const HINTED_FIELDS = ['public_link_expire_date', 'public_link_password'];

export class DiskGetLinkActivityRenderer
{
	#unbind: () => void = () => {};

	afterFormRender(
		form: HTMLFormElement,
		activityFields: Record<string, any> = {},
		context?: AfterFormRenderContext,
	): void
	{
		if (Type.isObject(context) && context.isFieldsFramework === true)
		{
			this.#renderFramework(form, activityFields, context);

			return;
		}

		const typeSelect = form.querySelector<HTMLSelectElement>('select[name="type"]');
		if (!typeSelect)
		{
			return;
		}

		const publicRows = form.querySelectorAll<HTMLElement>(PUBLIC_ROW_SELECTOR);
		const updateVisibility = (): void => {
			publicRows.forEach((row: HTMLElement) => {
				Dom.style(row, 'display', typeSelect.value === PUBLIC_TYPE ? '' : 'none');
			});
		};
		HINTED_FIELDS.forEach((fieldName: string) => {
			const placeholder = this.#getPlaceholder(activityFields, fieldName);
			const input = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name^="${fieldName}"]`);
			if (Type.isString(placeholder) && input)
			{
				input.placeholder = placeholder;
			}
		});

		Event.bind(typeSelect, 'change', updateVisibility);
		updateVisibility();
	}

	destroy(): void
	{
		this.#unbind();
	}

	#renderFramework(
		form: HTMLFormElement,
		activityFields: Record<string, any>,
		context: AfterFormRenderContext,
	): void
	{
		HINTED_FIELDS.forEach((fieldName: string) => {
			const placeholder = this.#getPlaceholder(activityFields, fieldName);
			if (!Type.isString(placeholder))
			{
				return;
			}

			const isApplied = context.applyFieldProperty(fieldName, { Placeholder: placeholder });
			if (!isApplied && context.isActive())
			{
				// A field the framework does not hold (rendered by the server) keeps the legacy DOM path.
				const input = form.querySelector<HTMLInputElement | HTMLTextAreaElement>(
					`#row_${fieldName} input[name="${fieldName}"], #row_${fieldName} textarea[name="${fieldName}"]`,
				);
				if (input)
				{
					input.placeholder = placeholder;
				}
			}
		});

		// The fields of bizproc.fields sound their change from their root and without a name.
		const updateVisibility = (): void => {
			if (!context.isActive())
			{
				return;
			}

			const isPublic = this.#readFrameworkType(form) === PUBLIC_TYPE;
			form.querySelectorAll<HTMLElement>(PUBLIC_ROW_SELECTOR).forEach((row: HTMLElement) => {
				if (isPublic)
				{
					Dom.show(row);
				}
				else
				{
					Dom.hide(row);
				}
			});
		};

		Event.bind(form, 'change', updateVisibility);
		Event.bind(form, 'input', updateVisibility);
		this.#unbind = (): void => {
			Event.unbind(form, 'change', updateVisibility);
			Event.unbind(form, 'input', updateVisibility);
		};

		updateVisibility();
	}

	/**
	 * The link type in the framework markup: the checked option of the list, the hidden input of a dropdown
	 * or a native select.
	 * An expression in the type stands for no option, as «[не задано]» of the legacy form does.
	 */
	#readFrameworkType(form: HTMLFormElement): string
	{
		const expression = ajax.prepareForm(form).data?.[`${TYPE_FIELD}_text`];
		if (Type.isString(expression) && expression.trim() !== '')
		{
			return '';
		}

		const control = form.querySelector<HTMLSelectElement | HTMLInputElement>(
			[
				`select[name="${TYPE_FIELD}"]`,
				`input[type="radio"][name="${TYPE_FIELD}"]:checked`,
				`input[type="hidden"][name="${TYPE_FIELD}"]`,
			].join(', '),
		);

		return control ? control.value : '';
	}

	#getPlaceholder(activityFields: Record<string, any>, fieldName: string): string | null
	{
		const placeholder = activityFields?.[fieldName]?.property?.Options?.placeholder;

		return Type.isString(placeholder) ? placeholder : null;
	}
}
