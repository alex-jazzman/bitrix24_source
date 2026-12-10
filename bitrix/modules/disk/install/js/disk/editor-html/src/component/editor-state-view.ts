import { Loc, Text } from 'main.core';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { defineComponent, onBeforeUnmount, type PropType, watch } from 'ui.vue3';

import { type EditorRefusal } from '../application/error-mapper';

export const EditorStateView = defineComponent({
	name: 'DiskHtmlEditorStateView',
	emits: ['action'],
	props: {
		refusal: {
			type: Object as PropType<EditorRefusal | null>,
			default: null,
		},
	},
	setup(props, { emit })
	{
		let dialog: MessageBox | null = null;

		watch(() => props.refusal, (refusal, previous) => {
			if (refusal !== null && refusal.messageCode === previous?.messageCode
				&& refusal.action === previous.action && dialog?.getPopupWindow().isShown())
			{
				return;
			}

			dialog?.getPopupWindow().destroy();
			dialog = null;
			if (refusal === null)
			{
				return;
			}

			const actionCode = refusal.action === 'recoverEditing' ? 'RETRY' : refusal.action.toUpperCase();
			dialog = new MessageBox({
				title: Text.encode(Loc.getMessage('DISK_HTML_EDITOR_ERROR_DIALOG_TITLE') ?? ''),
				message: Text.encode(Loc.getMessage(refusal.messageCode) ?? ''),
				okCaption: Loc.getMessage(`DISK_HTML_EDITOR_ACTION_${actionCode}`),
				buttons: MessageBoxButtons.OK,
				popupOptions: { closeByEsc: true },
				onOk: () => {
					emit('action', refusal.action);

					return true;
				},
			});
			dialog.getPopupWindow().getPopupContainer().dataset.testid = 'disk-html-editor-refusal';
			dialog.getButtons()[0].getContainer().dataset.testid = 'disk-html-editor-recovery';
			dialog.show();
		}, { immediate: true });

		onBeforeUnmount(() => dialog?.getPopupWindow().destroy());
	},
	template: '<div class="disk-html-editor-state-view"><slot></slot></div>',
});
