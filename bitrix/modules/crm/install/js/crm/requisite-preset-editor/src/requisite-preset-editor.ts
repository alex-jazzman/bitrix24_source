import { BitrixVue, ref } from 'ui.vue3';
import { Dialog, type DialogOptions } from 'ui.system.dialog';
import { Event, Loc, Type } from 'main.core';
import { PopupManager } from 'main.popup';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';

import { EditorForm } from './internal/components/editor-form';
import { type CloseResult, type EditorHandle, type EditorOptions, type SaveValues } from './types';

let nextId = 0;

export class RequisitePresetEditor
{
	// eslint-disable-next-line max-lines-per-function
	static open(options: EditorOptions): EditorHandle
	{
		if (options.mode !== 'create' && options.mode !== 'edit')
		{
			throw new TypeError('Invalid editor mode');
		}

		if (options.mode === 'edit' && !options.data.preset)
		{
			throw new TypeError('Edit requires preset data');
		}

		const instanceId = `crm-requisite-preset-editor-${++nextId}`;
		const initiator = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const mountPoint = document.createElement('div');
		const state = ref({ pending: false });
		let closed = false;
		let app: { mount: (element: HTMLElement) => void, unmount: () => void } | null = null;
		let dialogContainer: HTMLElement | null = null;
		let closeButton: HTMLButtonElement | null = null;
		let resizeObserver: ResizeObserver | null = null;
		let submitForm: (() => void) | null = null;

		const trapFocus = (event: KeyboardEvent): void => {
			if (event.key === 'Escape')
			{
				if (!state.value.pending)
				{
					event.preventDefault();
					finish({ reason: 'cancel' });
				}

				return;
			}

			if (event.key !== 'Tab' || !dialogContainer)
			{
				return;
			}
			const focusable = [...dialogContainer.querySelectorAll<HTMLElement>(
				'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
			)];
			if (focusable.length === 0)
			{
				return;
			}
			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			if (event.shiftKey && document.activeElement === first)
			{
				event.preventDefault();
				last.focus();
			}
			else if (!event.shiftKey && document.activeElement === last)
			{
				event.preventDefault();
				first.focus();
			}
		};

		const finish = (result: CloseResult, force = false, hideDialog = true): void => {
			if (closed || (state.value.pending && !force))
			{
				return;
			}
			closed = true;
			resizeObserver?.disconnect();
			if (dialogContainer)
			{
				Event.unbind(dialogContainer, 'keydown', trapFocus);
			}

			if (hideDialog)
			{
				dialog.hide();
			}
			app?.unmount();
			mountPoint.remove();
			if (initiator?.isConnected)
			{
				initiator.focus();
			}
			options.onClose?.(result);
		};

		const saveButton = new Button(({
			text: Loc.getMessage('CRM_REQUISITE_PRESET_EDITOR_SAVE') ?? '',
			size: ButtonSize.LARGE,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			dataset: { testid: 'crm-config-preset-dialog-submit' },
			onclick: (): {} => {
				submitForm?.();

				return {};
			},
		}) as any);
		const cancelButton = new Button(({
			text: Loc.getMessage('CRM_REQUISITE_PRESET_EDITOR_CANCEL') ?? '',
			size: ButtonSize.LARGE,
			style: AirButtonStyle.OUTLINE,
			useAirDesign: true,
			dataset: { testid: 'crm-config-preset-dialog-cancel' },
			onclick: (): {} => {
				finish({ reason: 'cancel' });

				return {};
			},
		}) as any);

		const save = async (values: SaveValues): Promise<void> => {
			if (closed || state.value.pending)
			{
				return;
			}
			state.value.pending = true;
			saveButton.setWaiting(true);
			cancelButton.setDisabled(true);
			if (closeButton)
			{
				closeButton.disabled = true;
			}

			try
			{
				await options.onSave(values);
				finish({ reason: 'saved' }, true);
			}
			catch (error)
			{
				finish({ reason: 'failed', error }, true);
			}
		};

		const root = {
			components: { EditorForm },
			setup: () => ({ state }),
			mounted(this: any): void
			{
				submitForm = () => this.$refs.form?.submit();
				this.$nextTick(() => this.$refs.form?.focusName());
			},
			methods: {
				onSubmit(values: SaveValues): void
				{
					void save(values);
				},
			},
			template: `
				<EditorForm ref="form" :mode="mode" :data="data" :pending="state.pending"
					:instance-id="instanceId" @submit="onSubmit" />
			`,
			data: () => ({
				instanceId,
				mode: options.mode,
				data: options.data,
			}),
		};

		const title = Loc.getMessage(options.mode === 'create'
			? 'CRM_REQUISITE_PRESET_EDITOR_CREATE_TITLE'
			: 'CRM_REQUISITE_PRESET_EDITOR_EDIT_TITLE') ?? '';
		const dialog = new Dialog({
			title,
			content: mountPoint,
			width: 430,
			centerButtons: [saveButton, cancelButton],
			hasOverlay: true,
			closeByEsc: false,
			closeByClickOutside: false,
			events: {
				onShow: () => {
					dialogContainer = mountPoint.closest<HTMLElement>('.ui-system-dialog');
					if (dialogContainer)
					{
						dialogContainer.setAttribute('role', 'dialog');
						dialogContainer.setAttribute('aria-modal', 'true');
						dialogContainer.setAttribute('aria-label', title);
						Event.bind(dialogContainer, 'keydown', trapFocus);
						const popup = PopupManager.getPopups().find((item) => item.getPopupContainer() === dialogContainer);
						if (popup && Type.isFunction(window.ResizeObserver))
						{
							resizeObserver = new ResizeObserver(() => popup.adjustPosition());
							resizeObserver.observe(mountPoint);
						}
						closeButton = dialogContainer.querySelector<HTMLButtonElement>(
							'.ui-system-dialog__header-close-btn',
						);
						closeButton?.setAttribute(
							'aria-label',
							Loc.getMessage('CRM_REQUISITE_PRESET_EDITOR_ARIA_CLOSE') ?? '',
						);
					}
				},
				onAfterShow: () => {},
				onHide: () => finish({ reason: 'cancel' }, false, false),
				onAfterHide: () => {},
			},
		} as DialogOptions);
		app = BitrixVue.createApp(root);
		app.mount(mountPoint);
		dialog.show();

		return {
			close: () => finish({ reason: 'cancel' }),
			destroy: () => finish({ reason: 'cancel' }, true),
		};
	}
}
