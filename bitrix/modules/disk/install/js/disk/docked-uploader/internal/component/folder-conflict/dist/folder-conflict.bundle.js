/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, ui_buttons, ui_system_dialog, ui_system_typography, disk_dockedUploader_internal_const_conflictPolicy, disk_dockedUploader_internal_lib_zIndex, disk_airMessageBox) {
	'use strict';

	const CARD_WIDTH = 460;
	const CARD_FIT_WIDTH = `min(${CARD_WIDTH}px, calc(100vw - var(--ui-space-inset-md, 16px) * 2))`;
	const DESCRIPTION_SIZE = 'sm';
	const FOLDER_PLACEHOLDER = '#FOLDER#';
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
		return main_core.Tag.render`<span class="disk-docked-uploader-folder-conflict__name" title="${main_core.Text.encode(name)}">«<span class="disk-docked-uploader-folder-conflict__name-head">${main_core.Text.encode(head)}</span><span class="disk-docked-uploader-folder-conflict__name-tail">${main_core.Text.encode(tail)}</span>»</span>`;
	}
	function renderDescription(folderNames) {
		const description = ui_system_typography.Text.render('', {
			tag: 'div',
			size: DESCRIPTION_SIZE,
			className: ['disk-docked-uploader-folder-conflict', '--secondary']
		});
		main_core.Dom.attr(description, 'data-testid', 'disk-docked-uploader-folder-conflict-desc');
		if (folderNames.length !== 1) {
			description.append(main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_FOLDER_CONFLICT_TEXT_MANY') ?? '');
			return description;
		}
		const [lead, tail = ''] = (main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_FOLDER_CONFLICT_TEXT') ?? '').split(FOLDER_PLACEHOLDER);
		const name = renderName(folderNames[0]);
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
			main_core.Dom.attr(closeButton, 'data-testid', 'disk-docked-uploader-folder-conflict-close-btn');
			if (closeLabel !== '') {
				main_core.Dom.attr(closeButton, 'aria-label', closeLabel);
			}
		}
	}
	function showFolderConflictDialog(folderNames) {
		let close = () => {};
		const choice = new Promise(resolve => {
			let settled = false;
			let dialog = null;
			const settle = value => {
				if (!settled) {
					settled = true;
					resolve(value);
				}
			};
			const choose = policy => {
				settle(policy);
				dialog?.hide();
			};
			const replaceButton = makeButton({
				text: main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_FOLDER_CONFLICT_REPLACE') ?? '',
				style: ui_buttons.AirButtonStyle.FILLED,
				dataset: {
					testid: 'disk-docked-uploader-folder-conflict-replace-btn'
				},
				onclick: () => choose(disk_dockedUploader_internal_const_conflictPolicy.ConflictPolicy.ReplaceAll)
			});
			const skipButton = makeButton({
				text: main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_FOLDER_CONFLICT_SKIP') ?? '',
				style: ui_buttons.AirButtonStyle.OUTLINE,
				dataset: {
					testid: 'disk-docked-uploader-folder-conflict-skip-btn'
				},
				onclick: () => choose(disk_dockedUploader_internal_const_conflictPolicy.ConflictPolicy.Skip)
			});
			const content = renderDescription(folderNames);
			const title = main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_FOLDER_CONFLICT_TITLE') ?? '';
			dialog = new ui_system_dialog.Dialog({
				title,
				content,
				hasOverlay: true,
				width: CARD_WIDTH,
				leftButtons: [replaceButton, skipButton],
				events: {
					onShow: () => {
						disk_dockedUploader_internal_lib_zIndex.raiseAboveWidget(content);
						decorateDialog(content, title);
					},
					onAfterShow: () => {
						skipButton.getContainer().focus();
					},
					onHide: () => settle(null),
					onAfterHide: () => {}
				}
			});
			close = () => dialog?.hide();
			dialog.show();
		});
		return {
			choice,
			close
		};
	}

	exports.showFolderConflictDialog = showFolderConflictDialog;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX, BX.UI, BX.UI.System, BX.UI.System.Typography, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.AirMessageBox);
//# sourceMappingURL=folder-conflict.bundle.js.map
