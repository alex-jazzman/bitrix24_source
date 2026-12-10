import { Dom } from 'main.core';
import { toValue, useTemplateRef, watchEffect } from 'ui.vue3';
import { Connection, DeleteConnectionBtn, useBlockDiagram } from 'bizprocdesigner.block-diagram';

import './connection-inout.css';

// The scale of the camera, written on the current branch alone: its mark divides by it to keep its width
// on the screen at any zoom.
const ZOOM_CSS_VARIABLE = '--editor-chart-connection-zoom';

/**
 * An ordinary connection of the canvas, from an output to an input. The markup is the fallback
 * content bizprocdesigner.block-diagram draws for a connection without a slot of its own (the line, the hovered
 * line and the delete button), so taking the slot over changes nothing on the canvas: it only lets
 * the editor bind attributes to the root `<svg>` the way it does for the auxiliary connection.
 */
// @vue/component
export const ConnectionInout = {
	name: 'connection-inout',
	components: { Connection, DeleteConnectionBtn },
	props:
	{
		/** @type Connection */
		connection:
		{
			type: Object,
			required: true,
		},
		currentBranch: {
			type: Boolean,
			default: false,
		},
	},
	setup(props): void
	{
		const { zoom } = useBlockDiagram();
		const connectionRef = useTemplateRef('connection');

		// Not a binding of the template: the camera publishes the zoom on every step of a gesture, and a
		// binding would render every connection again for the one mark that reads it. The zoom is tracked
		// by the current branch alone, the way the canvas writes it on the active node only.
		watchEffect(() => {
			const element = connectionRef.value?.$el ?? null;
			if (element === null)
			{
				return;
			}

			if (!props.currentBranch)
			{
				Dom.style(element, ZOOM_CSS_VARIABLE, null);

				return;
			}

			const scale = toValue(zoom);
			Dom.style(element, ZOOM_CSS_VARIABLE, String(scale > 0 ? scale : 1));
		}, { flush: 'post' });
	},
	template: `
		<Connection
			ref="connection"
			:connection="connection"
			:key="connection.id"
			:class="{ '--current-branch': currentBranch }"
		>
			<template #default="{ isDisabled }">
				<DeleteConnectionBtn
					:connectionId="connection.id"
					:disabled="isDisabled"
				/>
			</template>
		</Connection>
	`,
};
