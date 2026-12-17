import {Dom, Event, Loc, Tag, Text} from "main.core";
import { Button, ButtonSize, ButtonIcon, AirButtonStyle } from "ui.buttons";
import type {CommonWarningOptions} from "./types";
import 'ui.icon-set.outline';

type SessionEndedWarningOptions = CommonWarningOptions & {
	actionButton?: Button,
};

export default class CustomErrorControl
{
	showWhenTooLarge(
		fileName: string,
		container: HTMLElement,
		targetNode: HTMLElement,
		linkToDownload: string,
		downloadSizeValue: string,
		overlay: boolean = false,
	): void
	{
		this.showCommonWarning({
			container: container,
			targetNode: targetNode,
			title: Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_CUSTOM_ERROR_LARGE_FILE_TITLE'),
			description: Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_CUSTOM_ERROR_LARGE_FILE_DESCR'),
			fileName: fileName,
			linkToDownload: linkToDownload,
			downloadSizeValue: downloadSizeValue,
			overlay,
		});
	}

	showWhenNotFound(container: HTMLElement, targetNode: HTMLElement): void
	{
		this.showCommonWarning({
			container: container,
			targetNode: targetNode,
			title: Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_CUSTOM_ERROR_FILE_TITLE'),
			description: Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_CUSTOM_ERROR_RIGHTS_OR_NOT_FOUND_DESCR'),
		});
	}

	/** The editor is gone and nothing else follows, so the panel has only the way out and holds the focus on it. */
	showWhenSessionEnded(
		container: HTMLElement,
		targetNode: HTMLElement,
		onReopen: () => void,
		fileName: string,
	): void
	{
		const reopenButton = this.createReopenButton(
			Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_SESSION_ENDED_REOPEN'),
			onReopen,
		);

		this.showCommonWarning({
			container,
			targetNode,
			title: Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_SESSION_ENDED_TITLE'),
			description: Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_SESSION_ENDED'),
			fileName,
			actionButton: reopenButton,
		});

		reopenButton.getContainer().focus();
	}

	/** A method of its own: the test page of the template has no `ui.buttons`, so the unit tests replace it. */
	createReopenButton(text: string, onClick: () => void): Button
	{
		return new Button({
			text,
			round: true,
			noCaps: true,
			color: AirButtonStyle.FILLED,
			className: '--air disk-fe-office-warning-btn',
			size: ButtonSize.LARGE,
			onclick: () => onClick(),
		});
	}

	showCommonWarning(options: SessionEndedWarningOptions): void
	{
		const containerClass = 'disk-fe-office-warning--popup';

		let fileNameNode = '';
		if (options.fileName)
		{
			fileNameNode = Tag.render`<div class="disk-fe-office-warning-file-name">${Text.encode(options.fileName)}</div>`;
		}

		let downloadButtonNode = '';
		if (options.linkToDownload)
		{
			let downloadSize = '';
			if (options.downloadSizeValue)
			{
				downloadSize = options.downloadSizeValue;
			}

			const downloadButton = new Button({
				text: Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_HEADER_BTN_DOWNLOAD'),
				round: true,
				noCaps: true,
				tag: Button.Tag.LINK,
				link: options.linkToDownload,
				color: AirButtonStyle.FILLED,
				className: '--air disk-fe-office-warning-btn',
				icon: ButtonIcon.DOWNLOAD,
				iconPosition: 'left',
				size: ButtonSize.LARGE,
				props: {
					target: '_blank',
				},
			});
			downloadButtonNode = downloadButton.render();
			downloadButton.setText(
				`${Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_HEADER_BTN_DOWNLOAD')} ${downloadSize}`,
			);
		}

		if (options.overlay === true)
		{
			this.#showOverlay(options, fileNameNode, downloadButtonNode);

			return;
		}

		const errorControl = Tag.render`
			<div class="disk-fe-office-warning-wrap">
				<div class="disk-fe-office-warning-overlay"></div>
				<div class="disk-fe-office-warning-box" role="alert">
					<div class="disk-fe-office-warning-icon"></div>
					<h1 class="disk-fe-office-warning-title">${options.title}</h1>
					<div class="disk-fe-office-warning-desc">${options.description}</div>
					${fileNameNode}
					${downloadButtonNode}
					${options.actionButton ? options.actionButton.render() : ''}
				</div>
			</div>
		`;

		Dom.addClass(options.container, containerClass);
		Dom.prepend(errorControl, options.targetNode);
	}

	#showOverlay(
		options: CommonWarningOptions,
		fileNameNode: HTMLElement | string,
		downloadButtonNode: HTMLElement | string,
	): void
	{
		const containerClass = 'disk-fe-office-warning--popup';
		const { container, targetNode, title, description } = options;

		const activeElement = document.activeElement;
		const savedNode = (activeElement && activeElement !== document.body) ? activeElement : targetNode;
		const getRestoreTarget = (): HTMLElement => (savedNode.isConnected ? savedNode : targetNode);

		const idSuffix = Text.getRandom(8).toLowerCase();
		const titleId = `disk-fe-office-warning-title-${idSuffix}`;
		const descriptionId = `disk-fe-office-warning-desc-${idSuffix}`;
		const hasDescription = Boolean(description);

		const closeButton = Tag.render`<button type="button" class="disk-fe-office-warning-btn-close"></button>`;
		Dom.attr(closeButton, 'aria-label', Loc.getMessage('DISK_FILE_EDITOR_ONLYOFFICE_CUSTOM_ERROR_BTN_CLOSE'));

		const titleNode = Tag.render`<h1 class="disk-fe-office-warning-title">${title}</h1>`;
		Dom.attr(titleNode, 'id', titleId);

		const descriptionNode = Tag.render`<div class="disk-fe-office-warning-desc">${description}</div>`;

		const box = Tag.render`
			<div class="disk-fe-office-warning-box" role="alertdialog" aria-modal="true">
				${closeButton}
				<div class="disk-fe-office-warning-icon"></div>
				${titleNode}
				${descriptionNode}
				${fileNameNode}
				${downloadButtonNode}
			</div>
		`;
		Dom.attr(box, 'aria-labelledby', titleId);
		if (hasDescription)
		{
			Dom.attr(descriptionNode, 'id', descriptionId);
			Dom.attr(box, 'aria-describedby', descriptionId);
		}

		const errorControl = Tag.render`
			<div class="disk-fe-office-warning-wrap">
				<div class="disk-fe-office-warning-overlay"></div>
				${box}
			</div>
		`;

		const FocusTrap = BX.UI?.Accessibility?.FocusTrap;
		let focusTrap = null;
		if (FocusTrap)
		{
			focusTrap = new FocusTrap(box, {
				initialFocus: () => closeButton,
				restoreFocus: getRestoreTarget,
			});
		}

		let closed = false;
		const close = (): void => {
			if (closed)
			{
				return;
			}
			closed = true;

			if (focusTrap)
			{
				focusTrap.deactivate();
			}
			else
			{
				getRestoreTarget().focus();
			}

			Dom.remove(errorControl);
			Dom.removeClass(container, containerClass);
		};

		Event.bind(closeButton, 'click', close);
		Event.bind(box, 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Escape')
			{
				// The editor slider closes itself on Escape without checking defaultPrevented.
				event.preventDefault();
				event.stopPropagation();
				close();
			}
		});

		Dom.addClass(container, containerClass);
		Dom.prepend(errorControl, targetNode);

		if (focusTrap)
		{
			focusTrap.activate();
		}
		else
		{
			closeButton.focus();
		}
	}
}
