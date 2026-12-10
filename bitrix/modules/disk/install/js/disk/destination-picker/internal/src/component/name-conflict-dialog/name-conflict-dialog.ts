import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { HeadlineXs, TextMd } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { Popup } from 'ui.vue3.components.popup';

import { useFolderTreeStore } from '../../model/folder-tree/folder-tree';
import { useSessionStore } from '../../model/session/session';

import './name-conflict-dialog.css';

// One name for the one dialog that may be open: the popup manager destroys a shell
// left over under the same id instead of stacking a second one on top of it.
export const NAME_CONFLICT_DIALOG_ID = 'disk-move-copy-conflict-dialog';

const DIALOG_WIDTH = 440;
const CLOSE_ICON_SIZE = 20;

const CANCEL_DATASET = Object.freeze({ testid: 'disk-move-copy-conflict-dialog-cancel-btn' });
// `autofocus` lands the initial focus of the trap on the action that destroys nothing.
const KEEP_BOTH_DATASET = Object.freeze({ testid: 'disk-move-copy-conflict-dialog-keep-both-btn', autofocus: '' });

const DIALOG_TITLE = 'DISK_DESTINATION_PICKER_CONFLICT_TITLE';

// Two wordings, because the suffix lands on different objects: a copy gets it when
// copying, the object itself when moving (ADR sec. 3). Each of them has three more,
// for what the popup may be unable to name: `_NAMELESS` is a target the tree cannot
// name, `_OBJECT` a session the host gave the name of the moved object. Whatever is
// missing, the popup still has to say what will happen.
const MOVE_TEXT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE';
const COPY_TEXT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY';
const MOVE_TEXT_NAMELESS = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE_ANY';
const COPY_TEXT_NAMELESS = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY_ANY';
const MOVE_TEXT_OBJECT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE_OBJECT';
const COPY_TEXT_OBJECT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY_OBJECT';
const MOVE_TEXT_NAMELESS_OBJECT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE_ANY_OBJECT';
const COPY_TEXT_NAMELESS_OBJECT = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY_ANY_OBJECT';
const MOVE_TEXT_SELECTION = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE_SELECTION';
const COPY_TEXT_SELECTION = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY_SELECTION';
const MOVE_TEXT_SELECTION_NAMELESS = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_MOVE_SELECTION_ANY';
const COPY_TEXT_SELECTION_NAMELESS = 'DISK_DESTINATION_PICKER_CONFLICT_TEXT_COPY_SELECTION_ANY';

// The server does not say which objects of a selection collide, so the dialog speaks
// of the selection as a whole; one answer covers all of them.
function selectionConflictTextCode(isCopy: boolean, hasFolderName: boolean): string
{
	if (hasFolderName)
	{
		return isCopy ? COPY_TEXT_SELECTION : MOVE_TEXT_SELECTION;
	}

	return isCopy ? COPY_TEXT_SELECTION_NAMELESS : MOVE_TEXT_SELECTION_NAMELESS;
}

function conflictTextCode(isCopy: boolean, hasFolderName: boolean, hasObjectName: boolean): string
{
	if (hasObjectName)
	{
		if (hasFolderName)
		{
			return isCopy ? COPY_TEXT_OBJECT : MOVE_TEXT_OBJECT;
		}

		return isCopy ? COPY_TEXT_NAMELESS_OBJECT : MOVE_TEXT_NAMELESS_OBJECT;
	}

	if (hasFolderName)
	{
		return isCopy ? COPY_TEXT : MOVE_TEXT;
	}

	return isCopy ? COPY_TEXT_NAMELESS : MOVE_TEXT_NAMELESS;
}

/**
 * The dialog of a name the target folder already holds.
 *
 * It is opened by the refused operation, never by the hint of the precheck: the hint
 * is one request old, and between the two the name may have been taken or freed. The
 * hint is worth only the wording, which is why this component reads the operation and
 * not the conflict flag.
 *
 * Refusing here closes the dialog alone: the storage, the opened levels and the
 * chosen folder are all left as they were, so the person can pick another folder
 * without starting over (ERR-003, AC-009).
 *
 * Built as a popup of its own rather than a node inside the picker: the popup manager
 * hands the newer popup the higher z-index, and Escape is resolved by that z-index -
 * so the topmost layer is the dialog by construction, not by a rule someone has to
 * keep in sync.
 */
export const NameConflictDialog = defineComponent({
	name: 'DiskDestinationPickerNameConflictDialog',
	components: {
		BIcon,
		HeadlineXs,
		Popup,
		TextMd,
		UiButton,
	},
	emits: ['keepBoth', 'cancel'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonSize,
			Outline,
			DIALOG_TITLE,
			CLOSE_ICON_SIZE,
			CANCEL_DATASET,
			KEEP_BOTH_DATASET,
		};
	},
	computed: {
		popupOptions(): { [key: string]: unknown }
		{
			// No bindElement: an unbound popup is centred in the viewport, which is where
			// the dialog belongs. Auto-hide stays off - an overlay swallows the outside
			// click anyway, and the three ways out are the cross, the
			// DISK_DESTINATION_PICKER_CANCEL control and Escape.
			//
			// The name goes on the popup container, which belongs to main.popup: the
			// heading below is inside the content and never reaches the dialog node.
			return {
				id: NAME_CONFLICT_DIALOG_ID,
				className: 'disk-destination-picker-conflict-popup',
				ariaLabel: Loc.getMessage(DIALOG_TITLE) ?? '',
				width: DIALOG_WIDTH,
				padding: 0,
				contentPadding: 0,
				closeIcon: false,
				closeByEsc: true,
				autoHide: false,
				overlay: true,
				cacheable: false,
				angle: false,
				// Explicit, since the portal ships with useFocusTrapInDialogs off. The trap
				// activates after the fade, once the content is in place; the focus is
				// returned by the App, which knows where the outcome leaves the picker.
				focusTrap: {
					initialFocus: ['[data-autofocus]', 'container'],
					restoreFocus: false,
				},
			};
		},
		targetFolderName(): string
		{
			const session = useSessionStore();

			return useFolderTreeStore().pathTo(session.targetFolderId).at(-1)?.name ?? '';
		},
		// `loc()` of the mixin lives in the template only; a computed reads the phrase
		// from main.core itself.
		text(): string
		{
			const session = useSessionStore();
			const folderName = this.targetFolderName;
			const objectName = session.objectName;
			const isCopy = session.operation === 'copy';
			const code = session.isGroup
				? selectionConflictTextCode(isCopy, folderName !== '')
				: conflictTextCode(isCopy, folderName !== '', objectName !== '');

			return Loc.getMessage(code, { '#FOLDER#': folderName, '#OBJECT#': objectName }) ?? '';
		},
	},
	template: `
		<Popup :options="popupOptions" @close="$emit('cancel')">
			<div class="disk-destination-picker-conflict-dialog" data-testid="disk-move-copy-conflict-dialog">
				<div class="disk-destination-picker-conflict-dialog__header">
					<HeadlineXs
						class="disk-destination-picker-conflict-dialog__title"
						data-testid="disk-move-copy-conflict-dialog-title"
					>{{ loc(DIALOG_TITLE) }}</HeadlineXs>
					<button
						type="button"
						class="disk-destination-picker-conflict-dialog__close"
						data-testid="disk-move-copy-conflict-dialog-close-btn"
						:aria-label="loc('DISK_DESTINATION_PICKER_CLOSE')"
						@click="$emit('cancel')"
					>
						<BIcon :name="Outline.CROSS_M" :size="CLOSE_ICON_SIZE" color="var(--ui-color-base-4)"/>
					</button>
				</div>
				<TextMd
					class="disk-destination-picker-conflict-dialog__text"
					data-testid="disk-move-copy-conflict-dialog-text"
				>{{ text }}</TextMd>
				<div
					class="disk-destination-picker-conflict-dialog__actions"
					data-testid="disk-move-copy-conflict-dialog-actions"
				>
					<UiButton
						:dataset="CANCEL_DATASET"
						:text="loc('DISK_DESTINATION_PICKER_CANCEL')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.LARGE"
						@click="$emit('cancel')"
					/>
					<UiButton
						:dataset="KEEP_BOTH_DATASET"
						:text="loc('DISK_DESTINATION_PICKER_CONFLICT_KEEP_BOTH')"
						:style="AirButtonStyle.FILLED"
						:size="ButtonSize.LARGE"
						@click="$emit('keepBoth')"
					/>
				</div>
			</div>
		</Popup>
	`,
});
