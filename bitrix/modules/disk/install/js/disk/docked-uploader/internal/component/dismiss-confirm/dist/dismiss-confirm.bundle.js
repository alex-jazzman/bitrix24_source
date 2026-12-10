/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, ui_buttons, ui_system_dialog, ui_system_typography, disk_dockedUploader_internal_lib_zIndex) {
	'use strict';

	const CARD_WIDTH = 440;
	const CARD_FIT_WIDTH = `min(${CARD_WIDTH}px, calc(100vw - var(--ui-space-inset-md, 16px) * 2))`;
	const DESCRIPTION_SIZE = 'sm';
	function makeButton(options) {
		return new ui_buttons.Button({
			...options,
			useAirDesign: true,
			size: ui_buttons.ButtonSize.LARGE
		});
	}
	function renderContent(pendingCount) {
		const content = main_core.Tag.render`
		<div class="disk-docked-uploader-dismiss-confirm" data-testid="disk-docked-uploader-dismiss-confirm"></div>
	`;
		const description = ui_system_typography.Text.render(main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_DISMISS_TEXT_ALL') ?? '', {
			tag: 'div',
			size: DESCRIPTION_SIZE,
			className: ['disk-docked-uploader-dismiss-confirm__text', '--secondary']
		});
		main_core.Dom.attr(description, 'data-testid', 'disk-docked-uploader-dismiss-text');
		const pending = main_core.Tag.render`<div class="disk-docked-uploader-dismiss-confirm__pending"></div>`;
		main_core.Dom.append(ui_system_typography.Text.render(main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_DISMISS_PENDING', {
			'#COUNT#': String(pendingCount)
		}) ?? '', {
			tag: 'span',
			size: DESCRIPTION_SIZE,
			accent: true
		}), pending);
		main_core.Dom.attr(pending, 'data-testid', 'disk-docked-uploader-dismiss-pending');
		content.append(pending, description);
		return content;
	}
	function decorateDialog(content, title) {
		const popup = content.closest('.popup-window');
		if (popup === null) {
			return;
		}
		main_core.Dom.style(popup, 'minWidth', CARD_FIT_WIDTH);
		main_core.Dom.style(popup, 'maxWidth', CARD_FIT_WIDTH);
		if (title !== '') {
			main_core.Dom.attr(popup, 'aria-label', title);
		}
		const cross = popup.querySelector('.ui-system-dialog__header-close-btn');
		if (cross !== null) {
			main_core.Dom.attr(cross, 'data-testid', 'disk-docked-uploader-dismiss-close-btn');
			const label = main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_DIALOG_CLOSE') ?? '';
			if (label !== '') {
				main_core.Dom.attr(cross, 'aria-label', label);
			}
		}
	}
	function showDismissConfirm(pendingCount) {
		return new Promise(resolve => {
			let settled = false;
			let dialog = null;
			const settle = value => {
				if (!settled) {
					settled = true;
					resolve(value);
				}
			};
			const dismiss = value => {
				settle(value);
				dialog?.hide();
			};
			const title = main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_DISMISS_TITLE') ?? '';
			const content = renderContent(pendingCount);
			dialog = new ui_system_dialog.Dialog({
				title,
				content,
				hasOverlay: true,
				width: CARD_WIDTH,
				leftButtons: [makeButton({
					text: main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_DISMISS_CONFIRM') ?? '',
					style: ui_buttons.AirButtonStyle.FILLED_ALERT,
					dataset: {
						testid: 'disk-docked-uploader-dismiss-confirm-btn'
					},
					onclick: () => dismiss(true)
				}), makeButton({
					text: main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_DISMISS_CANCEL') ?? '',
					style: ui_buttons.AirButtonStyle.PLAIN,
					dataset: {
						testid: 'disk-docked-uploader-dismiss-cancel-btn'
					},
					onclick: () => dismiss(false)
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

	exports.showDismissConfirm = showDismissConfirm;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX, BX.UI, BX.UI.System, BX.UI.System.Typography, BX.Disk.DockedUploaderInternal.Lib);
//# sourceMappingURL=dismiss-confirm.bundle.js.map
