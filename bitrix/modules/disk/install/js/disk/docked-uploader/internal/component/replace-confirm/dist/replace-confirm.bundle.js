/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, ui_buttons, ui_system_dialog, ui_system_typography, disk_dockedUploader_internal_lib_zIndex, disk_airMessageBox) {
	'use strict';

	const CARD_WIDTH = 440;
	const CARD_FIT_WIDTH = `min(${CARD_WIDTH}px, calc(100vw - var(--ui-space-inset-md, 16px) * 2))`;
	const DESCRIPTION_SIZE = 'sm';
	const FILE_PLACEHOLDER = '#FILE#';
	function makeButton(options) {
		return new ui_buttons.Button({
			...options,
			useAirDesign: true,
			size: ui_buttons.ButtonSize.LARGE
		});
	}
	function renderName(name) {
		const {
			head,
			tail
		} = disk_airMessageBox.splitFileName(name);
		return main_core.Tag.render`<span class="disk-docked-uploader-replace-confirm__name" title="${main_core.Text.encode(name)}">«<span class="disk-docked-uploader-replace-confirm__name-head">${main_core.Text.encode(head)}</span><span class="disk-docked-uploader-replace-confirm__name-tail">${main_core.Text.encode(tail)}</span>»</span>`;
	}
	function renderDescription(fileName) {
		const description = ui_system_typography.Text.render('', {
			tag: 'div',
			size: DESCRIPTION_SIZE,
			className: ['disk-docked-uploader-replace-confirm', '--secondary']
		});
		main_core.Dom.attr(description, 'data-testid', 'disk-docked-uploader-replace-confirm-desc');
		const [lead, tail = ''] = (main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_REPLACE_CONFIRM_TEXT') ?? '').split(FILE_PLACEHOLDER);
		const name = renderName(fileName);
		description.append(lead, name, tail);
		return description;
	}
	function decorateDialog(content, title) {
		const popup = content.closest('.popup-window');
		if (popup !== null) {
			main_core.Dom.style(popup, 'minWidth', CARD_FIT_WIDTH);
			main_core.Dom.style(popup, 'maxWidth', CARD_FIT_WIDTH);
			if (title !== '') {
				main_core.Dom.attr(popup, 'aria-label', title);
			}
		}
		const closeLabel = main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_DIALOG_CLOSE') ?? '';
		const closeButton = content.closest('.ui-system-dialog__content-wrapper')?.querySelector('.ui-system-dialog__header-close-btn');
		if (closeButton) {
			main_core.Dom.attr(closeButton, 'data-testid', 'disk-docked-uploader-replace-confirm-close-btn');
			if (closeLabel !== '') {
				main_core.Dom.attr(closeButton, 'aria-label', closeLabel);
			}
		}
	}
	function showReplaceConfirm(fileName) {
		return new Promise(resolve => {
			let settled = false;
			const settle = value => {
				if (!settled) {
					settled = true;
					resolve(value);
				}
			};
			const content = renderDescription(fileName);
			const title = main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_REPLACE_CONFIRM_TITLE') ?? '';
			const dialog = new ui_system_dialog.Dialog({
				title,
				content,
				hasOverlay: true,
				width: CARD_WIDTH,
				leftButtons: [makeButton({
					text: main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_REPLACE_CONFIRM_REPLACE') ?? '',
					style: ui_buttons.AirButtonStyle.FILLED,
					dataset: {
						testid: 'disk-docked-uploader-replace-confirm-replace-btn'
					},
					onclick: () => {
						settle(true);
						dialog.hide();
					}
				}), makeButton({
					text: main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_REPLACE_CONFIRM_CANCEL') ?? '',
					style: ui_buttons.AirButtonStyle.OUTLINE,
					dataset: {
						testid: 'disk-docked-uploader-replace-confirm-cancel-btn'
					},
					onclick: () => {
						settle(false);
						dialog.hide();
					}
				})],
				events: {
					onShow: () => {
						disk_dockedUploader_internal_lib_zIndex.raiseAboveWidget(content);
						decorateDialog(content, title);
					},
					onAfterShow: () => {},
					onHide: () => settle(false),
					onAfterHide: () => {}
				}
			});
			dialog.show();
		});
	}

	exports.showReplaceConfirm = showReplaceConfirm;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX, BX.UI, BX.UI.System, BX.UI.System.Typography, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.AirMessageBox);
//# sourceMappingURL=replace-confirm.bundle.js.map
