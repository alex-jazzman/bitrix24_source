import { Dom, Tag } from 'main.core';

const TAGS_FIELD_NAME = 'TAG_NAMES[]';
const EMPTY_TAGS_MARKER_ROLE = 'tasks-task2activity-empty-tags-marker';

export function ensureTagsFieldSubmitted(
	form: HTMLFormElement,
	options?: { submitEmpty: boolean },
): void
{
	const valueInputs = [...form.querySelectorAll(`input[name="${TAGS_FIELD_NAME}"]`)]
		.filter((input: HTMLInputElement) => input.dataset.role !== EMPTY_TAGS_MARKER_ROLE)
	;
	const marker = form.querySelector(`[data-role="${EMPTY_TAGS_MARKER_ROLE}"]`);

	if (valueInputs.length > 0)
	{
		if (marker)
		{
			Dom.remove(marker);
		}

		return;
	}

	if (options?.submitEmpty === false)
	{
		if (marker)
		{
			Dom.remove(marker);
		}

		return;
	}

	if (!marker)
	{
		Dom.append(Tag.render`
			<input
				type="hidden"
				name="${TAGS_FIELD_NAME}"
				value=""
				data-role="${EMPTY_TAGS_MARKER_ROLE}"
			>
		`, form);
	}
}
