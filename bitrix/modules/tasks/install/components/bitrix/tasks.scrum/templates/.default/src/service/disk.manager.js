import { DiskPicker } from 'disk.disk-picker';
import {Event, Loc, Runtime, Tag, Text, Type} from 'main.core';
import {Popup} from 'main.popup';
import {EventEmitter} from 'main.core.events';
import {
	FocusKeys,
	FocusMonitor,
	FocusNavigator,
	FocusZone,
	InteractivityChecker,
	LiveAnnouncer,
} from 'ui.a11y';

import {connectActionPanelDialogState} from '../utility/action.panel.dialog.state';

import '../css/disk.manager.css';

const ATTACHMENT_SOURCE_SELECTOR = '[data-scrum-attachment-source]';
const ATTACHMENT_ACTION_SELECTOR = '[data-scrum-attachment-action]';

type Params = {
	targetElement: HTMLElement
}

export class DiskManager extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.DiskManager');

		this.targetElement = params.targetElement;

		this.diskUrls = {
			urlSelect: '/bitrix/tools/disk/uf.php?action=selectFile&SITE_ID=' + Loc.getMessage('SITE_ID'),
			urlRenameFile: '/bitrix/tools/disk/uf.php?action=renameFile',
			urlDeleteFile: '/bitrix/tools/disk/uf.php?action=deleteFile',
			urlUpload: '/bitrix/tools/disk/uf.php?action=uploadFile&ncc=1'
		};

		this.onFinishDebounce = Runtime.debounce(
			(attachedIds) => {
				this.attachedIds = [];

				this.emit('onFinish', attachedIds);
			},
			500
		);
		this.announceUploadResultDebounce = Runtime.debounce(
			() => this.announceUploadResult(),
			500,
		);

		this.attachedIds = [];
		this.uploadSuccessCount = 0;
		this.uploadFailureCount = 0;
		this.diskPickerContainer = null;
		this.diskPicker = null;
		this.popup = null;
		this.focusZone = null;
		this.attachmentMenuKeydownHandler = null;
		this.shouldRestoreAttachmentMenuFocus = false;
		this.diskFileDialogLoadItemsDoneHandler = this.openDiskFileDialog.bind(this);

	}

	showAttachmentMenu(node, lifecycleId: ?number = null)
	{
		const controlId = Text.getRandom();
		this.shouldRestoreAttachmentMenuFocus = false;

		const popup = this.createAttachmentPopup(
			`disk-manager-attachment-menu-${Text.getRandom()}`,
			node,
			{
				content: this.getAttachmentsLoaderContent(controlId),
				ariaLabel: Loc.getMessage('TASKS_SCRUM_A11Y_ATTACH_MENU_LABEL'),
				focusTrap: false,
				cacheable: false,
				autoHide: false,
				closeByEsc: true,
				angle: false,
				offsetTop: 12,
				offsetLeft: -32
			}
		);
		this.popup = popup;
		popup.getPopupContainer().dataset.testid = 'tasks-scrum-attachment-popup';

		connectActionPanelDialogState({
			publisher: this,
			dialog: popup,
			surface: 'attachment',
			lifecycleId,
			closeEvents: ['onClose', 'onDestroy'],
		});

		popup.subscribe('onShow', () => this.initAttachmentUploader(popup, controlId));
		popup.subscribe('onClose', () => this.handleAttachmentMenuClose());
		popup.subscribe('onAfterClose', () => this.restoreAttachmentMenuFocus());
		popup.subscribe('onDestroy', () => this.destroyAttachmentMenu());

		popup.show();
	}

	createAttachmentPopup(popupId: string, bindElement: HTMLElement, options: Object): Popup
	{
		return new Popup(popupId, bindElement, options);
	}

	initAttachmentUploader(popup: Popup, controlId: string)
	{
		const uploadMenu = BX.Disk.UF.add({
			UID: controlId,
			controlName: `[${controlId}][]`,
			hideSelectDialog: false,
			urlSelect: this.diskUrls.urlSelect,
			urlRenameFile: this.diskUrls.urlRenameFile,
			urlDeleteFile: this.diskUrls.urlDeleteFile,
			urlUpload: this.diskUrls.urlUpload,
		});

		const filesChooser = popup.contentContainer.querySelector('#files_chooser');

		/* eslint-disable */
		BX.onCustomEvent(filesChooser, 'DiskLoadFormController', ['show']);
		/* eslint-enable */

		if (DiskPicker.isEnabled())
		{
			const diskSelector = filesChooser.querySelector('.diskuf-selector-link');
			if (diskSelector && uploadMenu)
			{
				this.bindDiskPicker(diskSelector, uploadMenu.getUploader());
			}
		}
		else if (BX.DiskFileDialog)
		{
			EventEmitter.subscribe(
				BX.DiskFileDialog,
				'loadItemsDone',
				this.diskFileDialogLoadItemsDoneHandler,
			);
		}

		this.initAttachmentMenuFocusZone(filesChooser);
	}

	handleAttachmentMenuClose()
	{
		const contentContainer = this.popup.contentContainer;
		const activeElement = FocusNavigator.getActiveElement(contentContainer);
		this.shouldRestoreAttachmentMenuFocus = (
			contentContainer.contains(activeElement)
			|| FocusNavigator.isFocusLost(contentContainer)
		);

		this.deactivateAttachmentMenuFocusZone();
	}

	restoreAttachmentMenuFocus()
	{
		if (!this.shouldRestoreAttachmentMenuFocus)
		{
			return;
		}

		this.shouldRestoreAttachmentMenuFocus = false;
		const focusVisible = FocusMonitor.Instance.getLastInputModality() === 'keyboard';

		if (!this.targetElement.isConnected)
		{
			FocusMonitor.Instance.restoreFocus();

			return;
		}

		if (InteractivityChecker.isFocusable(this.targetElement))
		{
			FocusNavigator.focusTarget(this.targetElement, {
				preventScroll: true,
				focusVisible,
			});

			return;
		}

		FocusNavigator.focusContainer(this.targetElement, {
			preventScroll: true,
			focusVisible,
		});
	}

	deactivateAttachmentMenuFocusZone()
	{
		if (this.focusZone)
		{
			this.focusZone.deactivate();

			this.focusZone = null;
		}
	}

	destroyAttachmentMenu()
	{
		const focusZoneContainer = this.popup.contentContainer.querySelector('.diskuf-extended');
		if (this.attachmentMenuKeydownHandler)
		{
			if (focusZoneContainer)
			{
				Event.unbind(focusZoneContainer, 'keydown', this.attachmentMenuKeydownHandler);
			}

			this.attachmentMenuKeydownHandler = null;
		}

		this.deactivateAttachmentMenuFocusZone();

		if (BX.DiskFileDialog)
		{
			EventEmitter.unsubscribe(
				BX.DiskFileDialog,
				'loadItemsDone',
				this.diskFileDialogLoadItemsDoneHandler,
			);
		}
		this.popup = null;
	}

	initAttachmentMenuFocusZone(filesChooser: HTMLElement)
	{
		const focusZoneContainer = filesChooser.querySelector('.diskuf-extended');
		if (!focusZoneContainer)
		{
			return;
		}

		this.focusZone = new FocusZone(focusZoneContainer, {
			bindKeys: FocusKeys.ArrowVertical | FocusKeys.HomeAndEnd,
			focusOutBehavior: 'wrap',
			focusableElementFilter: (element) => element.matches(ATTACHMENT_SOURCE_SELECTOR),
		});
		this.focusZone.activate();

		this.attachmentMenuKeydownHandler = this.handleAttachmentMenuKeydown.bind(this);
		Event.bind(focusZoneContainer, 'keydown', this.attachmentMenuKeydownHandler);

		const firstAttachmentSource = [...focusZoneContainer.querySelectorAll(ATTACHMENT_SOURCE_SELECTOR)]
			.find((attachmentSource) => InteractivityChecker.isFocusable(attachmentSource))
		;
		if (firstAttachmentSource)
		{
			FocusNavigator.focusTarget(firstAttachmentSource, {
				preventScroll: true,
				focusVisible: true,
			});
		}
	}

	handleAttachmentMenuKeydown(event: KeyboardEvent)
	{
		if (event.key === 'Tab')
		{
			event.preventDefault();
			event.stopPropagation();
			this.closeAttachmentMenu();

			return;
		}

		if (event.key !== 'Enter' && event.key !== ' ')
		{
			return;
		}

		const eventTarget = event.target;
		const focusZoneContainer = event.currentTarget;
		if (!Type.isDomNode(eventTarget) || !Type.isDomNode(focusZoneContainer))
		{
			return;
		}

		const attachmentSource = eventTarget.closest(ATTACHMENT_SOURCE_SELECTOR);
		if (
			!attachmentSource
			|| !focusZoneContainer.contains(attachmentSource)
			|| attachmentSource.getAttribute('role') !== 'button'
		)
		{
			return;
		}

		event.preventDefault();
		const attachmentAction = attachmentSource.querySelector(ATTACHMENT_ACTION_SELECTOR);
		(attachmentAction || attachmentSource).click();
	}

	closeAttachmentMenu()
	{
		if (this.popup)
		{
			this.popup.close();
		}
	}

	isClickInside(event: MouseEvent): boolean
	{
		if (this.diskPicker && this.diskPicker.containsEvent(event))
		{
			return true;
		}

		const node = event.target;
		if (!Type.isDomNode(node))
		{
			return false;
		}

		let isClickInside = false;

		if (this.targetElement.contains(node))
		{
			isClickInside = true;
		}

		if (this.popup && this.popup.getPopupContainer().contains(node))
		{
			isClickInside = true;
		}

		if (this.diskPickerContainer && this.diskPickerContainer.contains(node))
		{
			isClickInside = true;
		}

		if (
			BX.DiskFileDialog
			&& BX.DiskFileDialog.popupWindow !== null
			&& BX.DiskFileDialog.popupWindow.getPopupContainer().contains(node)
		)
		{
			isClickInside = true;
		}

		return isClickInside;
	}

	openDiskFileDialog()
	{
		if (BX.DiskFileDialog.popupWindow !== null)
		{
			BX.DiskFileDialog.popupWindow.subscribe('onClose', () => this.closeAttachmentMenu());
		}
	}

	bindDiskPicker(diskSelector, uploader)
	{
		Event.bind(diskSelector, 'click', (event) => {
			event.stopPropagation();
			this.openDiskPicker(uploader);
		});
	}

	openDiskPicker(uploader)
	{
		const picker = this.createDiskPicker();
		this.diskPicker = picker;
		picker.open({
			selectionMode: 'multiple',
			onOpen: ({ container }) => {
				this.diskPickerContainer = container;
			},
			onSelect: ({ items }) => {
				items.forEach(({ objectId, name }) => {
					uploader.addFile(`n${objectId}`, { name, preload: true });
				});
			},
			onClose: () => {
				this.diskPicker = null;
				this.diskPickerContainer = null;
				this.closeAttachmentMenu();
			},
		});
	}

	createDiskPicker()
	{
		return new DiskPicker();
	}

	getAttachmentsLoaderContent(controlId): HTMLElement
	{
		const filesChooser = Tag.render`
			<div id="files_chooser" data-testid="tasks-scrum-attachment-menu">
			<div id="diskuf-selectdialog-${controlId}" class="diskuf-files-entity diskuf-selectdialog bx-disk">
				<div class="diskuf-files-block" aria-hidden="true">
					<div class="diskuf-placeholder">
						<table class="files-list">
							<tbody class="diskuf-placeholder-tbody"></tbody>
						</table>
					</div>
				</div>
				<div class="diskuf-extended" style="display: block">
					<input type="hidden" name="[${controlId}][]" value=""/>
					<div
						class="diskuf-extended-item"
						role="button"
						tabindex="0"
						data-testid="tasks-scrum-attachment-computer-source"
						data-scrum-attachment-source
					>
						<label for="file_loader_${controlId}" data-scrum-attachment-action>
							${Loc.getMessage('TASKS_SCRUM_FILES_LOADER_POPUP_FROM_COMPUTER')}
						</label>
						<input
							class="diskuf-fileUploader"
							id="file_loader_${controlId}"
							type="file"
							multiple="multiple"
							size="1"
							style="display: none"
						>
					</div>
					<div class="diskuf-extended-item">
						<button
							type="button"
							class="diskuf-selector-link"
							data-testid="tasks-scrum-disk-picker-open-btn"
							data-scrum-attachment-source
						>
							${Loc.getMessage('TASKS_SCRUM_FILES_LOADER_POPUP_FROM_B24')}
						</button>
					</div>
					<div
						class="diskuf-extended-item"
						role="button"
						tabindex="0"
						data-testid="tasks-scrum-attachment-cloud-source"
						data-scrum-attachment-source
					>
						<span
							class="diskuf-selector-link-cloud"
							data-bx-doc-handler="gdrive"
							data-scrum-attachment-action
						>
							<span>${Loc.getMessage('TASKS_SCRUM_FILES_LOADER_POPUP_FROM_CLOUD')}</span>
						</span>
					</div>
				</div>
			</div>
			</div>
		`;

		/* eslint-disable */
		BX.addCustomEvent(filesChooser, 'OnFileUploadSuccess', this.onFileUploadSuccess.bind(this));
		BX.addCustomEvent(filesChooser, 'OnFileUploadFailed', this.onFileUploadFailed.bind(this));
		/* eslint-enable */

		return filesChooser;
	}

	onFileUploadSuccess(fileResult, uf, file, uploaderFile)
	{
		if (Type.isUndefined(file) || Type.isUndefined(uploaderFile))
		{
			return;
		}

		this.uploadSuccessCount++;
		this.announceUploadResultDebounce();

		this.attachedIds.push(fileResult.element_id.toString());

		this.onFinishDebounce(this.attachedIds);
	}

	onFileUploadFailed()
	{
		this.uploadFailureCount++;
		this.announceUploadResultDebounce();
	}

	announceUploadResult()
	{
		const successCount = this.uploadSuccessCount;
		const failureCount = this.uploadFailureCount;
		this.uploadSuccessCount = 0;
		this.uploadFailureCount = 0;

		if (failureCount > 0)
		{
			LiveAnnouncer.announce(
				Loc.getMessage('TASKS_SCRUM_A11Y_ATTACH_MENU_UPLOAD_FAILED', {
					'#count#': failureCount.toString(),
				}),
				'assertive',
			);
		}

		if (successCount > 0)
		{
			LiveAnnouncer.announce(
				Loc.getMessage('TASKS_SCRUM_A11Y_ATTACH_MENU_UPLOAD_SUCCESS', {
					'#count#': successCount.toString(),
				}),
				'polite',
			);
		}
	}
}
