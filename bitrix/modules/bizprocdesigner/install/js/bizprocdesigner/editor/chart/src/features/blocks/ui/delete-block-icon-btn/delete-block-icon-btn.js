import { Outline } from 'ui.icon-set.api.vue';
import { Loc } from 'main.core';
import { useBlockDiagram } from 'bizprocdesigner.block-diagram';

import { IconButton } from '../../../../shared/ui';
// eslint-disable-next-line no-unused-vars
import { type BlockId } from '../../../../shared/types';
import { diagramStore as useDiagramStore } from '../../../../entities/blocks';
import { trackFocusThroughDeletion } from '../../../../shared/utils/focus-rescue';

type DeleteBlockIconBtnSetup = {
	onDeleteBlock: () => Promise<void>;
};

// @vue/component
export const DeleteBlockIconBtn = {
	name: 'DeleteBlockIconBtn',
	components: {
		IconButton,
	},
	props: {
		/** @type BlockId */
		blockId: {
			type: String,
			required: true,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		size: {
			type: Number,
			default: 18,
		},
		// A block deleting itself its own way (the pool announces it and moves the focus) passes the
		// handler; the button then neither deletes nor saves on its own.
		/** @type ?(blockId: BlockId) => Promise<mixed> */
		deleteHandler: {
			type: Function,
			default: null,
		},
	},
	emits: ['deletedBlock'],
	setup(props, { emit }): DeleteBlockIconBtnSetup
	{
		const blockDiagram = useBlockDiagram();
		const { deleteBlockById } = blockDiagram;
		const diagramStore = useDiagramStore();
		const { saveDraftWithStatus } = diagramStore;

		// The button reaches further than the top menu the lock hides: the header of the settings
		// panel keeps it, and the panel opens over a version being viewed. Deletion is refused here,
		// where every button of the kind goes through, rather than by each place that shows one.
		async function onDeleteBlock(): Promise<void>
		{
			const { isWriteLocked } = diagramStore;
			if (props.disabled || isWriteLocked)
			{
				return;
			}

			if (props.deleteHandler)
			{
				emit('deletedBlock', props.blockId);
				await props.deleteHandler(props.blockId);

				return;
			}

			// The listeners close the settings of the block, which hand the focus to the block itself:
			// the focus is settled after them.
			const settleFocus = trackFocusThroughDeletion(blockDiagram, [props.blockId]);
			deleteBlockById(props.blockId);
			emit('deletedBlock', props.blockId);
			settleFocus();
			await saveDraftWithStatus();
		}

		return {
			iconSet: Outline,
			Loc,
			onDeleteBlock,
		};
	},
	template: `
		<IconButton
			:icon-name="iconSet.TRASHCAN"
			:aria-label="Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_DELETE_ARIA_LABEL')"
			:size="size"
			:color="'var(--ui-color-palette-gray-40)'"
			:data-test-id="$testId('blockDelete', blockId)"
			@mousedown.stop
			@mouseup.stop
			@click="onDeleteBlock"
		/>
	`,
};
