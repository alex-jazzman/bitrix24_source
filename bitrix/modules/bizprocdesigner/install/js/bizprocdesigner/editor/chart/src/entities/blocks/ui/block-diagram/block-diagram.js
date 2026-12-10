import { BlockDiagram as UiBlockDiagram } from 'bizprocdesigner.block-diagram';
import type { MenuItemOptions } from 'ui.vue3.components.menu';
import type { Block, Connection } from '../../../../shared/types';
import { BLOCK_SLOT_NAMES, CONNECTION_SLOT_NAMES } from '../../constants';

type BlockDiagramSetup = {
	blockSlotNames: { [string]: string };
	connectionSlotNames: { [string]: string };
};

type Props = {
	blocks: Array<Block>,
	connections: Array<Connection>,
	disabled: boolean,
	contextMenuItems: Array<MenuItemOptions>,
	blockLayers: Map<string, number>,
};

// @vue/component
export const BlockDiagram = {
	name: 'BlockDiagram',
	components: {
		UiBlockDiagram,
	},
	props: {
		/** @type Array<Block> */
		blocks: {
			type: Array,
			default: () => ([]),
		},
		/** @type Array<Connection> */
		connections: {
			type: Array,
			default: () => ([]),
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		enableGrouping: {
			type: Boolean,
			default: false,
		},
		/** @type Array<MenuItemOptions> */
		contextMenuItems: {
			type: Array,
			default: () => ([]),
		},
		navigationOrder: {
			type: Function,
			default: null,
		},
		additionalAriaKeyshortcuts: {
			type: Array,
			default: () => [],
		},
		// Block id → layer slot of the frame owning it; one map changed in place, so the canvas rereads
		// only the blocks whose slot changed.
		/** @type Map<string, number> */
		blockLayers: {
			type: Map,
			default: () => new Map(),
		},
	},
	emits: [
		'update:blocks',
		'update:connections',
		'blockTransitionEnd',
	],
	setup(props: Props): BlockDiagramSetup
	{
		return {
			blockSlotNamesMap: BLOCK_SLOT_NAMES,
			connectionSlotNamesMap: CONNECTION_SLOT_NAMES,
		};
	},
	computed: {
		blockSlotNames(): string[]
		{
			return Object.values(this.blockSlotNamesMap);
		},
		connectionSlotNames(): string[]
		{
			return Object.values(this.connectionSlotNamesMap);
		},
	},
	template: `
		<UiBlockDiagram
			:blocks="blocks"
			:connections="connections"
			:disabled="disabled"
			:enableGrouping="enableGrouping"
			:contextMenuItems="contextMenuItems"
			:navigationOrder="navigationOrder"
			:additionalAriaKeyshortcuts="additionalAriaKeyshortcuts"
			:snapToGrid="true"
			:liftsDraggedNodes="true"
			:blockLayers="blockLayers"
			@update:blocks="$emit('update:blocks', $event)"
			@update:connections="$emit('update:connections', $event)"
			@blockTransitionEnd="$emit('blockTransitionEnd', $event)"
		>
			<template
				v-for="slotName in blockSlotNames"
				#[slotName]="{ block }"
			>
				<slot
					:name="slotName"
					:block="block"
				/>
			</template>

			<template
				v-for="slotName in connectionSlotNames"
				#[slotName]="{ connection }"
			>
				<slot
					:name="slotName"
					:connection="connection"
				/>
			</template>

			<template #group-selection-box>
				<slot name="group-selection-box"/>
			</template>
		</UiBlockDiagram>
	`,
};
