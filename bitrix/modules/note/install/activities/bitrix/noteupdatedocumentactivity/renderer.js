/* eslint-disable */
(function (exports, main_core, ui_iconSet_api_core, main_popup) {
	'use strict';

	function showFieldMenu(bindElement, fields, onPick) {
		const id = `note_update_document_fields_${main_core.Text.getRandom(9)}`;
		const menu = main_popup.MenuManager.create({
			id,
			bindElement,
			autoHide: true,
			items: fields.map(({
				code,
				field
			}) => ({
				// MenuItem encodes the text of an item itself, so the name goes in raw.
				text: field.Name,
				dataset: {
					testid: `note-update-document-field-menu-item-${code}`
				},
				onclick: (event, item) => {
					item.getMenuWindow().close();
					onPick(code);
				}
			})),
			// The menu is built out of the fields left to add, so a new one is made per open and this one is
			// thrown away rather than kept and refreshed.
			events: {
				onPopupClose: () => main_popup.MenuManager.destroy(id)
			}
		});
		menu.show();
	}

	// The name the value is submitted under: the panel reads the whole `FieldValue` map back on save, so a
	// field belongs to the set the step writes exactly while this input is in the form.
	const controlName = code => `FieldValue[${code}]`;
	function renderFieldRow(documentType, code, field, value, onRemove) {
		const {
			root,
			control,
			removeButton
		} = main_core.Tag.render`
		<div
			class="note-update-document-fields__row"
			data-id="${main_core.Text.encode(code)}"
			data-testid="note-update-document-field-row-${main_core.Text.encode(code)}"
		>
			<div class="note-update-document-fields__label">${main_core.Text.encode(field.Name)}</div>
			<div class="note-update-document-fields__value">
				<div ref="control" class="note-update-document-fields__control"></div>
				<div
					ref="removeButton"
					class="note-update-document-fields__remove"
					data-testid="note-update-document-field-remove-${main_core.Text.encode(code)}"
				></div>
			</div>
		</div>
	`;

		// A stub is what comes back here: bizproc fills it from an ajax answer of its own.
		main_core.Dom.append(BX.Bizproc.FieldType.renderControl(documentType, field, controlName(code), value ?? '', 'designer'), control);
		new ui_iconSet_api_core.Icon({
			icon: ui_iconSet_api_core.Outline.CROSS_M,
			size: 20
		}).renderTo(removeButton);
		main_core.Event.bind(removeButton, 'click', event => {
			event.preventDefault();
			main_core.Dom.remove(root);
			onRemove();
		});
		return root;
	}

	// Everything below is a module-level function over its arguments, and nothing reaches for `this`. The
	// panel keeps the renderer in reactive data, so the object it calls the factory through is a Vue proxy —
	// and a private method (`this.#x`) refused a proxy receiver with "Receiver must be an instance of
	// class ...", which left the whole action form unrendered.

	// Direct children only: the control of a row is foreign markup and may carry a `data-id` of its own.
	const ROW_SELECTOR = ':scope > [data-id]';
	function fieldsLeftToAdd(fields, rows) {
		const added = new Set([...rows.querySelectorAll(ROW_SELECTOR)].map(row => row.dataset.id));
		return Object.keys(fields).filter(code => !added.has(code)).map(code => ({
			code,
			field: fields[code]
		}));
	}
	function renderFields(control) {
		const options = control.property.Options || {};
		const fields = options.fields ?? {};
		const values = main_core.Type.isPlainObject(control.value) ? control.value : {};
		const {
			root,
			rows,
			addButton
		} = main_core.Tag.render`
		<div class="note-update-document-fields" data-testid="note-update-document-fields">
			<div class="note-update-document-fields__title">${main_core.Text.encode(control.property.Name)}</div>
			<div ref="rows" class="note-update-document-fields__rows"></div>
			<div
				ref="addButton"
				class="note-update-document-fields__add"
				data-testid="note-update-document-fields-add"
			>
				<span>${main_core.Text.encode(options.addFieldCaption ?? '')}</span>
			</div>
		</div>
	`;

		// With every field already on the list there is nothing left to pick, so the button goes until a row
		// is taken off again.
		const toggleAddButton = () => {
			if (fieldsLeftToAdd(fields, rows).length > 0) {
				main_core.Dom.show(addButton);
			} else {
				main_core.Dom.hide(addButton);
			}
		};
		const addField = code => {
			main_core.Dom.append(renderFieldRow(options.documentType, code, fields[code], values[code], toggleAddButton), rows);
			toggleAddButton();
		};
		main_core.Dom.prepend(new ui_iconSet_api_core.Icon({
			icon: ui_iconSet_api_core.Outline.PLUS_L,
			size: 24
		}).render(), addButton);
		main_core.Event.bind(addButton, 'click', event => {
			event.preventDefault();
			showFieldMenu(addButton, fieldsLeftToAdd(fields, rows), addField);
		});

		// A field is on the list when the saved value carries it, and the rows follow the order the action
		// declares its fields in — so a reopened step reads the same way every time.
		Object.keys(fields).filter(code => Object.keys(values).includes(code)).forEach(addField);
		toggleAddButton();
		return root;
	}
	class NoteUpdateDocumentActivityRenderer {
		getControlRenderers() {
			// The node-action surface takes a factory that returns an element, not a component: it calls the
			// renderer only when `Type.isFunction` says so, and a component object is skipped without a word.
			return {
				noteDocumentFields: control => renderFields(control)
			};
		}
	}

	exports.NoteUpdateDocumentActivityRenderer = NoteUpdateDocumentActivityRenderer;

})(this.window = this.window || {}, BX, BX.UI.IconSet, BX.Main);
//# sourceMappingURL=renderer.js.map
