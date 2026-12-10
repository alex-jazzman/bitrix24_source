import { toValue, watch, computed } from 'ui.vue3';
import {
	useHighlightedBlocks,
	useGroupSelectionLogic,
	useGroupDragLogic,
	useContextMenu,
	useBlockDiagram,
	useSelectionModifier,
} from '../../composables';

import './group-selection-box.css';

const DEFAULT_SELECTION_PADDING = 17;
const DEFAULT_BLOCK_SIZE = { width: 150, height: 100 };

export const GroupSelectionBox = {
	name: 'GroupSelectionBox',
	props: {
		menuItems: {
			type: Array,
			default: () => [],
		},
		padding: {
			type: [Number, Object],
			default: DEFAULT_SELECTION_PADDING,
		},
		defaultBlockSize: {
			type: Object,
			default: DEFAULT_BLOCK_SIZE,
		},
	},
	setup(props): {...}
	{
		const highlightedBlocks = useHighlightedBlocks();
		const { selectionWorldRect, isSelectionActive } = useBlockDiagram();
		const { showMenu, closeContextMenu } = useContextMenu();
		const {
			onCanvasSelect,
			onSelectionStart,
			groupSelectionStyle,
		} = useGroupSelectionLogic(
			closeContextMenu,
			{
				padding: computed(() => props.padding),
				defaultBlockSize: props.defaultBlockSize,
			},
		);

		watch(selectionWorldRect, (newRect) => {
			onCanvasSelect(newRect);
		});

		watch(isSelectionActive, (isActive) => {
			if (isActive)
			{
				onSelectionStart();
			}
		});

		const { onGroupMouseDown } = useGroupDragLogic(
			closeContextMenu,
		);

		// The frame covers the nodes it surrounds, so while the modifier is held it stops taking
		// presses and the node under the pointer answers instead. A press that still lands on the
		// frame - the class reaches the markup a flush later - is refused by `onGroupMouseDown`.
		const { isHeld: isSelectionModifierHeld } = useSelectionModifier();

		function onGroupContextMenu(event): void
		{
			const ids = toValue(highlightedBlocks.highlitedBlockIds);
			if (!ids || ids.length === 0 || props.menuItems.length === 0)
			{
				return;
			}

			showMenu(
				{ clientX: event.clientX, clientY: event.clientY },
				{ items: props.menuItems },
			);
		}

		return {
			groupSelectionStyle,
			isSelectionModifierHeld,
			onGroupMouseDown,
			onGroupContextMenu,
		};
	},
	template: `
		<div
			v-if="groupSelectionStyle"
			:style="groupSelectionStyle"
			class="ui-block-diagram-group-box"
			:class="{ '--pass-through': isSelectionModifierHeld }"
			data-testid="ui-block-diagram-group-box"
			@mousedown="onGroupMouseDown"
		>
			<div
				class="ui-block-diagram-group-box__layout"
				@contextmenu.prevent.stop="onGroupContextMenu"
			>
			</div>
		</div>
	`,
};
