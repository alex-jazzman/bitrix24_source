import { Dom, Event, Tag, Text } from 'main.core';
import { Icon, Outline } from 'ui.icon-set.api.core';

import type { DocumentField } from './types';

// The name the value is submitted under: the panel reads the whole `FieldValue` map back on save, so a
// field belongs to the set the step writes exactly while this input is in the form.
const controlName = (code: string): string => `FieldValue[${code}]`;

export function renderFieldRow(
	documentType: Array<string>,
	code: string,
	field: DocumentField,
	value: mixed,
	onRemove: () => void,
): HTMLElement
{
	const { root, control, removeButton } = Tag.render`
		<div
			class="note-update-document-fields__row"
			data-id="${Text.encode(code)}"
			data-testid="note-update-document-field-row-${Text.encode(code)}"
		>
			<div class="note-update-document-fields__label">${Text.encode(field.Name)}</div>
			<div class="note-update-document-fields__value">
				<div ref="control" class="note-update-document-fields__control"></div>
				<div
					ref="removeButton"
					class="note-update-document-fields__remove"
					data-testid="note-update-document-field-remove-${Text.encode(code)}"
				></div>
			</div>
		</div>
	`;

	// A stub is what comes back here: bizproc fills it from an ajax answer of its own.
	Dom.append(
		BX.Bizproc.FieldType.renderControl(documentType, field, controlName(code), value ?? '', 'designer'),
		control,
	);
	new Icon({ icon: Outline.CROSS_M, size: 20 }).renderTo(removeButton);

	Event.bind(removeButton, 'click', (event: MouseEvent) => {
		event.preventDefault();
		Dom.remove(root);
		onRemove();
	});

	return root;
}
