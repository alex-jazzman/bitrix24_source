/* eslint-disable */
(function (exports, main_core) {
	'use strict';

	const INPUT_NAME = 'attachment[]';
	const DIALOG_NAME = 'CrmSendEmailActivityDisk';
	const DIALOG_EXTENSION = 'file_dialog';
	const CHOOSE_BUTTON_CLASS = 'ui-btn --air ui-btn-xs ui-btn-no-caps --style-plain-accent';
	function renderDiskControl(field) {
		const settings = field.property.Settings ?? {};
		const removeLabel = settings.removeLabel ?? '';
		const list = main_core.Tag.render`<div></div>`;
		const chooseButton = main_core.Tag.render`
		<button type="button" class="${CHOOSE_BUTTON_CLASS}">${main_core.Text.encode(settings.chooseLabel ?? '')}</button>
	`;
		const control = main_core.Tag.render`<div>${list}${chooseButton}</div>`;
		const addFiles = files => {
			const savedIds = new Set([...list.querySelectorAll('input')].map(input => input.value));
			files.forEach(file => {
				const id = String(file.id);
				if (!savedIds.has(id)) {
					savedIds.add(id);
					main_core.Dom.append(renderFile({
						id,
						name: file.name
					}, removeLabel), list);
				}
			});
		};
		addFiles(main_core.Type.isArray(field.value) ? field.value : []);
		main_core.Event.bind(chooseButton, 'click', () => {
			void openDiskFileDialog(files => {
				addFiles(files);
				notifyChange(list);
			});
		});
		return control;
	}
	function renderFile(file, removeLabel) {
		const removeButton = main_core.Tag.render`
		<button type="button" class="ui-link" aria-label="${removeLabel}">&times;</button>
	`;
		const item = main_core.Tag.render`
		<div>
			<input type="hidden" name="${INPUT_NAME}" value="${file.id}">
			<span>${main_core.Text.encode(file.name)}</span>
			${removeButton}
		</div>
	`;
		main_core.Event.bind(removeButton, 'click', () => {
			const list = item.parentElement;
			main_core.Dom.remove(item);
			notifyChange(list);
		});
		return item;
	}
	function notifyChange(node) {
		node?.dispatchEvent(new window.Event('change', {
			bubbles: true
		}));
	}
	async function openDiskFileDialog(onSelect) {
		await main_core.Runtime.loadExtension(DIALOG_EXTENSION);
		const url = `/bitrix/tools/disk/uf.php?action=selectFile&dialog2=Y&SITE_ID=${main_core.Loc.getMessage('SITE_ID')}`;
		main_core.ajax.get(url, `multiselect=Y&dialogName=${DIALOG_NAME}`, () => {
			setTimeout(() => {
				const dialog = main_core.Reflection.getClass('BX.DiskFileDialog');
				if (!dialog) {
					return;
				}
				dialog.obCallback[DIALOG_NAME] = {
					saveButton: (tab, path, selected) => {
						onSelect(Object.values(selected).filter(file => file.type === 'file').map(file => ({
							id: String(file.id).slice(1),
							name: file.name
						})));
					}
				};
				dialog.openDialog(DIALOG_NAME);
			}, 10);
		});
	}

	const DISK_TYPE = 'disk';
	class CrmSendEmailActivityRenderer {
		#unbind = () => {};
		getControlRenderers() {
			return {
				crmSendEmailDisk: renderDiskControl
			};
		}
		afterFormRender(form) {
			const fileRow = form.querySelector('#row_attachment');
			const diskRow = form.querySelector('#row_attachment_disk');
			const diskExpressionRow = form.querySelector('#row_attachment_disk_expression');
			if (!fileRow || !diskRow || !form.querySelector('[name="attachment_type"]')) {
				return;
			}
			const applyType = () => {
				const typeControl = form.querySelector('select[name="attachment_type"], input[name="attachment_type"]:checked');
				const isDisk = typeControl?.value === DISK_TYPE;
				toggleRow(diskRow, isDisk);
				if (diskExpressionRow) {
					toggleRow(diskExpressionRow, isDisk);
				}
				toggleRow(fileRow, !isDisk);
			};
			main_core.Event.bind(form, 'change', applyType);
			main_core.Event.bind(form, 'input', applyType);
			this.#unbind = () => {
				main_core.Event.unbind(form, 'change', applyType);
				main_core.Event.unbind(form, 'input', applyType);
			};
			applyType();
		}
		destroy() {
			this.#unbind();
		}
	}
	function toggleRow(row, isActive) {
		main_core.Dom.style(row, 'display', isActive ? null : 'none');
		row.querySelectorAll('input, select, textarea, button').forEach(control => {
			main_core.Dom.attr(control, 'disabled', isActive ? null : true);
		});
	}

	exports.CrmSendEmailActivityRenderer = CrmSendEmailActivityRenderer;

})(this.window = this.window || {}, BX);
//# sourceMappingURL=renderer.js.map
