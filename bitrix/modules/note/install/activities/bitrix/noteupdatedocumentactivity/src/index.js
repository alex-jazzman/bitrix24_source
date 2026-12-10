import { Dom, Event, Tag, Text, Type } from 'main.core';
import { Icon, Outline } from 'ui.icon-set.api.core';
import './style.css';

import { showFieldMenu } from './field-menu';
import { renderFieldRow } from './field-row';

import type { AvailableField, DocumentField, FieldsControl } from './types';

// Everything below is a module-level function over its arguments, and nothing reaches for `this`. The
// panel keeps the renderer in reactive data, so the object it calls the factory through is a Vue proxy —
// and a private method (`this.#x`) refused a proxy receiver with "Receiver must be an instance of
// class ...", which left the whole action form unrendered.

// Direct children only: the control of a row is foreign markup and may carry a `data-id` of its own.
const ROW_SELECTOR = ':scope > [data-id]';

function fieldsLeftToAdd(
	fields: { [code: string]: DocumentField },
	rows: HTMLElement,
): AvailableField[]
{
	const added = new Set(
		[...rows.querySelectorAll(ROW_SELECTOR)].map((row: HTMLElement) => row.dataset.id),
	);

	return Object.keys(fields)
		.filter((code: string) => !added.has(code))
		.map((code: string) => ({ code, field: fields[code] }));
}

function renderFields(control: FieldsControl): HTMLElement
{
	const options = control.property.Options || {};
	const fields = options.fields ?? {};
	const values = Type.isPlainObject(control.value) ? control.value : {};

	const { root, rows, addButton } = Tag.render`
		<div class="note-update-document-fields" data-testid="note-update-document-fields">
			<div class="note-update-document-fields__title">${Text.encode(control.property.Name)}</div>
			<div ref="rows" class="note-update-document-fields__rows"></div>
			<div
				ref="addButton"
				class="note-update-document-fields__add"
				data-testid="note-update-document-fields-add"
			>
				<span>${Text.encode(options.addFieldCaption ?? '')}</span>
			</div>
		</div>
	`;

	// With every field already on the list there is nothing left to pick, so the button goes until a row
	// is taken off again.
	const toggleAddButton = () => {
		if (fieldsLeftToAdd(fields, rows).length > 0)
		{
			Dom.show(addButton);
		}
		else
		{
			Dom.hide(addButton);
		}
	};

	const addField = (code: string) => {
		Dom.append(
			renderFieldRow(options.documentType, code, fields[code], values[code], toggleAddButton),
			rows,
		);
		toggleAddButton();
	};

	Dom.prepend(new Icon({ icon: Outline.PLUS_L, size: 24 }).render(), addButton);

	Event.bind(addButton, 'click', (event: MouseEvent) => {
		event.preventDefault();
		showFieldMenu(addButton, fieldsLeftToAdd(fields, rows), addField);
	});

	// A field is on the list when the saved value carries it, and the rows follow the order the action
	// declares its fields in — so a reopened step reads the same way every time.
	Object.keys(fields)
		.filter((code: string) => Object.keys(values).includes(code))
		.forEach(addField)
	;

	toggleAddButton();

	return root;
}

export class NoteUpdateDocumentActivityRenderer
{
	getControlRenderers(): { [customType: string]: (control: FieldsControl) => HTMLElement }
	{
		// The node-action surface takes a factory that returns an element, not a component: it calls the
		// renderer only when `Type.isFunction` says so, and a component object is skipped without a word.
		return {
			noteDocumentFields: (control: FieldsControl) => renderFields(control),
		};
	}
}
