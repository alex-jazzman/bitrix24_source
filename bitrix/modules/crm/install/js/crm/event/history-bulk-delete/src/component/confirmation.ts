import { Dom, Loc, Runtime, Tag } from 'main.core';
import { type Popup as PopupClass } from 'main.popup';
import { type FocusTrap as FocusTrapClass } from 'ui.a11y';
import { type AirButtonStyle, type Button, type ButtonSize, type CancelButton } from 'ui.buttons';
import { type Dialog as DialogClass, type DialogBackground } from 'ui.system.dialog';
import { type Text as TextClass } from 'ui.system.typography';

import { type Scope } from '../const/types';

export type DialogUi = {
	Dialog: typeof DialogClass;
	DialogBackground: typeof DialogBackground;
	Popup: typeof PopupClass;
	FocusTrap: typeof FocusTrapClass;
	Button: typeof Button;
	CloseButton: typeof Button;
	CancelButton: typeof CancelButton;
	ButtonSize: typeof ButtonSize;
	AirButtonStyle: typeof AirButtonStyle;
	Text: typeof TextClass;
};

export async function loadDialogUi(): Promise<DialogUi>
{
	const extensions = await Promise.all([
		Runtime.loadExtension('ui.system.dialog'),
		Runtime.loadExtension('main.popup'),
		Runtime.loadExtension('ui.a11y'),
		Runtime.loadExtension('ui.buttons'),
		Runtime.loadExtension('ui.system.typography'),
	]);

	return Object.assign({}, ...extensions) as DialogUi;
}

export function message(key: string, replacements?: Record<string, string>): string
{
	return Loc.getMessage(key, replacements) ?? '';
}

type HistoryDialogOptions = {
	title: string;
	content: HTMLElement;
	buttons?: Button[];
	centerButtons?: Button[];
	hasCloseButton?: boolean;
	closeByClickOutside?: boolean;
	background?: typeof DialogBackground[keyof typeof DialogBackground];
	closeByEsc?: boolean;
	onClose?: () => void;
};

export type HistoryDialog = {
	show: () => void;
	hide: () => void;
	getContainer: () => HTMLElement | null;
};

export function createHistoryDialog(options: HistoryDialogOptions, ui: DialogUi): HistoryDialog
{
	let container: HTMLElement | null = null;
	let trap: FocusTrapClass | null = null;
	let shown = false;
	const nativeTrap = ui.Popup.shouldUseFocusTrapByDefault();
	const dialog = new ui.Dialog({
		title: options.title,
		content: options.content,
		leftButtons: options.buttons ?? [],
		centerButtons: options.centerButtons ?? [],
		hasCloseButton: options.hasCloseButton ?? false,
		hasOverlay: true,
		closeByClickOutside: options.closeByClickOutside ?? false,
		closeByEsc: options.closeByEsc ?? true,
		background: options.background,
	});
	dialog.subscribe('onShow', () => {
		container = options.content.closest('[role="dialog"]');
		Dom.attr(container, 'aria-label', options.title);
	});
	dialog.subscribe('onAfterShow', () => {
		if (!nativeTrap && container)
		{
			trap = new ui.FocusTrap(container, {
				initialFocus: ['[data-autofocus]', 'container'],
				restoreFocus: true,
				isolateOutside: true,
			});
			trap.activate();
		}
	});
	dialog.subscribe('onHide', () => {
		shown = false;
		trap?.destroy();
		trap = null;
		options.onClose?.();
	});

	return {
		show: () => {
			shown = true;
			dialog.show();
		},
		hide: () => {
			if (shown)
			{
				dialog.hide();
			}
		},
		getContainer: () => container,
	};
}

export class Confirmation
{
	#dialog: HistoryDialog | null = null;
	#revision: number = 0;

	async showConfirmation(scope: Scope, onConfirm: () => void, onCancel: () => void): Promise<void>
	{
		this.hide();
		const revision = this.#revision;
		if (scope.count === 0)
		{
			onCancel();

			return;
		}

		const ui = await loadDialogUi();
		if (revision !== this.#revision)
		{
			return;
		}

		let settled = false;
		const content = Tag.render`<div data-testid="crm-history-bulk-delete-confirmation"></div>`;
		if (scope.mode === 'filter')
		{
			Dom.append(ui.Text.render(message('CRM_EVENT_BULK_SCOPE_FILTER'), { tag: 'p', size: 'md' }), content);
		}

		Dom.append(ui.Text.render(message('CRM_EVENT_BULK_SCOPE_SELECTED', {
			'#COUNT#': String(scope.count),
		}), { tag: 'p', size: 'md' }), content);
		Dom.append(ui.Text.render(message('CRM_EVENT_BULK_PROTECTED'), { tag: 'p', size: 'md' }), content);
		const dialog = createHistoryDialog({
			title: message('CRM_EVENT_BULK_CONFIRM_ARIA'),
			content,
			hasCloseButton: true,
			closeByClickOutside: true,
			background: ui.DialogBackground.vibrant,
			centerButtons: [
				new ui.Button({
					text: message('CRM_EVENT_BULK_CONFIRM'),
					useAirDesign: true,
					collapsedIcon: '',
					style: ui.AirButtonStyle.FILLED_ALERT,
					size: ui.ButtonSize.LARGE,
					dataset: { testid: 'crm-history-bulk-delete-confirm' },
					onclick: () => {
						if (!settled)
						{
							settled = true;
							dialog.hide();
							onConfirm();
						}

						return true;
					},
				}),
				new ui.CancelButton({
					text: message('CRM_EVENT_BULK_CANCEL'),
					useAirDesign: true,
					collapsedIcon: '',
					style: ui.AirButtonStyle.OUTLINE,
					size: ui.ButtonSize.LARGE,
					props: { 'data-autofocus': 'true' },
					onclick: () => {
						dialog.hide();

						return true;
					},
				}),
			],
			onClose: () => {
				if (!settled)
				{
					settled = true;
					onCancel();
				}
			},
		}, ui);
		this.#dialog = dialog;
		dialog.show();
		Dom.attr(dialog.getContainer()?.querySelector('.ui-system-dialog__header-close-btn'), {
			'aria-label': message('CRM_EVENT_BULK_CANCEL'),
		});
	}

	getContainer(): HTMLElement | null
	{
		return this.#dialog?.getContainer() ?? null;
	}

	hide(): void
	{
		this.#revision++;
		this.#dialog?.hide();
		this.#dialog = null;
	}
}
