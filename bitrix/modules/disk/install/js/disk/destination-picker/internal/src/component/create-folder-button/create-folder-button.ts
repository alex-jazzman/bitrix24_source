import { Outline } from 'ui.icon-set.api.vue';
import { defineComponent } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { useFolderTreeStore } from '../../model/folder-tree/folder-tree';
import { useSessionStore } from '../../model/session/session';

import './create-folder-button.css';

// UiButton replaces its placeholder with a node built by `ui.buttons`, so plain
// attributes never survive the swap; the class carries them through `dataset`.
const CREATE_FOLDER_DATASET = Object.freeze({ testid: 'disk-move-copy-create-folder-btn' });

/**
 * The control that opens the row of a new folder, standing at the right end of the path
 * row, beside the path it creates into.
 *
 * Rights to create are not checked here: the popup asks the server and shows what it
 * answered, the same way the confirm control does. The control goes down while a row
 * is already open - there is one row at a time - and while the operation is being
 * sent, when the tree it would appear in is not on screen.
 *
 * It goes down for a level that could not be listed too: the row belongs inside that
 * level, so there would be nowhere to put it. The tree already says why and offers the
 * retry, which is what brings the control back.
 */
export const CreateFolderButton = defineComponent({
	name: 'DiskDestinationPickerCreateFolderButton',
	components: {
		UiButton,
	},
	emits: ['createFolder'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize, Outline, CREATE_FOLDER_DATASET };
	},
	computed: {
		disabled(): boolean
		{
			const session = useSessionStore();
			const tree = useFolderTreeStore();
			if (session.submitting || tree.draft !== null)
			{
				return true;
			}

			const parentId = session.targetFolderId ?? tree.rootFolderId;

			return parentId !== null && tree.levelError(parentId) !== null;
		},
	},
	template: `
		<span class="disk-destination-picker-create-folder">
			<UiButton
				:dataset="CREATE_FOLDER_DATASET"
				:text="loc('DISK_DESTINATION_PICKER_CREATE_FOLDER')"
				:style="AirButtonStyle.PLAIN_NO_ACCENT"
				:size="ButtonSize.MEDIUM"
				:left-icon="Outline.FOLDER_PLUS"
				:disabled="disabled"
				@click="$emit('createFolder')"
			/>
		</span>
	`,
});
