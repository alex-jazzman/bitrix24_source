import { Dom, Event, Type, ajax } from 'main.core';

type UsersProperty = {
	Name?: string,
	Settings?: { NameForBoss?: string },
};

type ActivityFields = {
	[fieldName: string]: { property: UsersProperty },
};

const BOSS_TYPE = 'boss';

export class GetUserActivityRenderer
{
	#unbind: () => void = () => {};

	afterFormRender(form: HTMLFormElement, activityFields: ActivityFields = {}): void
	{
		const usersProperty = activityFields.user_parameter?.property ?? {};
		const applyType = (): void => {
			this.#applyType(form, usersProperty);
		};

		Event.bind(form, 'change', applyType);
		Event.bind(form, 'input', applyType);
		this.#unbind = (): void => {
			Event.unbind(form, 'change', applyType);
			Event.unbind(form, 'input', applyType);
		};

		applyType();
	}

	destroy(): void
	{
		this.#unbind();
	}

	#applyType(form: HTMLFormElement, usersProperty: UsersProperty): void
	{
		// The type comes in one of three carriers: the select of the server markup, the hidden input of
		// the framework dropdown, or the checked radio of the framework list. The list keeps a disabled
		// radio checked while the type is an expression, the dropdown keeps its key in a disabled hidden
		// input then, which stands for no type of the user.
		const typeControl = form.querySelector<HTMLSelectElement | HTMLInputElement>([
			'select[name="user_type"]',
			'input[type="hidden"][name="user_type"]:not(:disabled)',
			'input[name="user_type"]:checked',
		].join(', '));
		const isBoss = typeControl?.value === BOSS_TYPE;
		const expression = ajax.prepareForm(form).data.user_type_text;
		const hasExpression = Type.isString(expression) && expression.trim() !== '';

		const levelRow = form.querySelector<HTMLElement>('#row_max_level');
		if (levelRow)
		{
			Dom.style(levelRow, 'display', isBoss || hasExpression ? null : 'none');
		}

		const caption = form.querySelector<HTMLElement>([
			'#row_user_parameter .node-settings-edit-caption > span',
			'#row_user_parameter [data-role="project-field-caption"] > span',
		].join(', '));
		const captionText = isBoss ? usersProperty.Settings?.NameForBoss : usersProperty.Name;
		if (caption && Type.isStringFilled(captionText))
		{
			caption.textContent = captionText;
		}
	}
}
