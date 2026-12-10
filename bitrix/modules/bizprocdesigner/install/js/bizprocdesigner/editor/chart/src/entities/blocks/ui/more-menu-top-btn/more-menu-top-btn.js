import { Loc } from 'main.core';
import { type MenuOptions } from 'main.popup';
import { Outline } from 'ui.icon-set.api.vue';

import {
	useContextMenu,
	useBlockDiagram,
	type DiagramContextMenuItemOptions,
	type UseContextMenu,
	type InputState,
} from 'bizprocdesigner.block-diagram';

import { type Block } from '../../../../shared/types';
import { IconButton } from '../../../../shared/ui';
import { getKeyboardMenuOptions } from '../../../../shared/utils/keyboard-menu';
import { getContextMenuName } from '../../utils';

import './more-menu-top-btn.css';

type MoreMenuTopBtnProps = {
	block: Block,
	moreMenuItems: DiagramContextMenuItemOptions[],
};

type MoreMenuTopBtnSetup = {
	iconSet: { [string]: string };
	zoom: number;
	inputState: InputState;
	isOpen: boolean;
	showMenu: (point: { clientX: number, clientY: number }, options: ?MenuOptions) => void,
	closeContextMenu: () => void,
};

const OFFSET_MORE_MENU_RIGHT = 15;
const OFFSET_MORE_MENU_TOP = 10;

function useInitialContextMenu(props: MoreMenuTopBtnProps): UseContextMenu
{
	return useContextMenu(getContextMenuName(props.block.id));
}

// @vue/component
export const MoreMenuTopBtn = {
	name: 'MoreMenuTopBtn',
	components: {
		IconButton,
	},
	props: {
		/** @type Block */
		block: {
			type: Object,
			required: true,
		},
		moreMenuItems: {
			type: Array,
			default: () => ([]),
		},
		menuTargetContainer: {
			type: HTMLElement,
			default: null,
		},
		size: {
			type: Number,
			default: 16,
		},
	},
	setup(props: MoreMenuTopBtnProps): MoreMenuTopBtnSetup
	{
		const {
			isOpen,
			showMenu,
			closeContextMenu,
		} = useInitialContextMenu(props);
		const { zoom, inputState } = useBlockDiagram();

		return {
			iconSet: Outline,
			Loc,
			zoom,
			inputState,
			isOpen,
			showMenu,
			closeContextMenu,
		};
	},
	methods: {
		onOpenMoreMenu(): void
		{
			const buttonEl = this.$refs.buttonMore?.$el;
			const { top = 0, right = 0 } = buttonEl?.getBoundingClientRect() ?? {};

			const options = { items: this.moreMenuItems, ...getKeyboardMenuOptions(this.inputState) };
			if (this.menuTargetContainer)
			{
				options.targetContainer = this.menuTargetContainer;
				options.bindElement = buttonEl;
			}

			this.showMenu(
				{
					clientX: right + (OFFSET_MORE_MENU_RIGHT * this.zoom),
					clientY: top - (OFFSET_MORE_MENU_TOP * this.zoom),
				},
				options,
			);
		},
	},
	template: `
		<IconButton
			ref="buttonMore"
			:aria-label="Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_MORE_ARIA_LABEL')"
			:active="isOpen"
			:size="size"
			:icon-name="iconSet.MORE_L"
			@click="onOpenMoreMenu"
		/>
	`,
};
