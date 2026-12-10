import { defineComponent } from 'ui.vue3';
import { TextSm } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { diagramStore } from '../../../../entities/blocks';
import { describeScopePinDirection, useDiagramA11yStore } from '../../../diagram-a11y/index.js';
import { useContractWindowStore } from '../../model/contract-window-store.ts';

import '../../../../shared/styles/template-block-visual.css';
import './scope-pin.css';

/**
 * @typedef {import('../../../../entities/template-blocks/scope-pins.ts').ScopePin} ScopePinDescriptor
 * @typedef {import('../../lib/pin-geometry.ts').ScopePinPlacement} ScopePinPlacement
 */

// @vue/component
export const ScopePin = defineComponent({
	name: 'BizprocdesignerScopePin',
	components: { TextSm, BIcon },
	props: {
		pin: { type: /** @type {import('ui.vue3').PropType<ScopePinDescriptor>} */ (Object), required: true },
		placement: { type: /** @type {import('ui.vue3').PropType<ScopePinPlacement>} */ (Object), required: true },
	},
	setup()
	{
		return {
			a11y: useDiagramA11yStore(),
			diagram: diagramStore(),
			contractWindow: useContractWindowStore(),
			Outline,
		};
	},
	computed: {
		attrs()
		{
			return this.a11y.pinAttrs(this.pin.id);
		},
		directionTitle()
		{
			return describeScopePinDirection(this.pin);
		},
		pinStyle()
		{
			return { left: `${this.placement.x}px`, top: `${this.placement.y}px`, cursor: 'pointer' };
		},
	},
	methods: {
		// The pin opens the window on its own port and stays out of the tab order: the keyboard reaches the
		// same port by the button of the strip and the navigation of the window.
		openContractWindow()
		{
			const scope = this.diagram.templateBlockScope;
			if (!scope)
			{
				return;
			}

			this.contractWindow.open({
				definitionId: scope.definitionId,
				usageId: scope.usageId ?? null,
				selection: { direction: this.pin.direction, portId: this.pin.portId },
			});
		},
	},
	template: `
		<div
			class="bizprocdesigner-scope-pin bizprocdesigner-template-block-visual"
			:class="{ '--output': pin.direction === 'output' }"
			v-bind="attrs"
			:style="pinStyle"
			:title="directionTitle"
			:data-testid="'bizprocdesigner-scope-pin-' + pin.direction + '-' + pin.portId"
			@pointerdown.stop.prevent
			@mousedown.stop.prevent
			@click.stop.prevent="openContractWindow"
			@dblclick.stop.prevent
			@contextmenu.stop.prevent
		>
			<BIcon v-if="pin.direction === 'input'" :name="Outline.LOG_IN" :size="18"
				color="var(--bizprocdesigner-template-block-accent)" aria-hidden="true"/>
			<TextSm wrap="truncate" className="bizprocdesigner-scope-pin__title">{{ pin.title }}</TextSm>
			<BIcon v-if="pin.direction === 'output'" :name="Outline.LOG_OUT" :size="18"
				color="var(--bizprocdesigner-template-block-accent)" aria-hidden="true"/>
			<span class="bizprocdesigner-scope-pin__anchor" aria-hidden="true"
				:data-testid="'bizprocdesigner-scope-pin-anchor-' + pin.direction + '-' + pin.portId"/>
		</div>
	`,
});
