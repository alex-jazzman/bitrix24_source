import { defineComponent, getCurrentInstance } from 'ui.vue3';

import { useScopePins } from '../../composables/use-scope-pins.ts';
import { ScopePin } from '../scope-pin/scope-pin.ts';
import '../../../../shared/styles/template-block-visual.css';
import './scope-pins.css';

// @vue/component
export const ScopePins = defineComponent({
	name: 'BizprocdesignerScopePins',
	components: { ScopePin },
	setup()
	{
		return { ...useScopePins(), layerId: getCurrentInstance().uid };
	},
	computed: {
		markerId()
		{
			const scope = Array.from(this.scopeKey, (character) => character.codePointAt(0).toString(16)).join('-');

			return `bizprocdesigner-scope-pin-arrow-${this.layerId}-${scope}`;
		},
		renderedEdges()
		{
			const pins = new Map(this.projection.pins.map((pin) => [pin.id, pin]));

			return this.layout.edges.filter(({ path }) => path).map((placement) => {
				const { edge } = placement;
				const portId = pins.get(edge.pinId).portId;
				const testId = `bizprocdesigner-scope-pin-connection-${edge.direction}-${portId}-${edge.endpointIndex}`;

				return { ...placement, testId };
			});
		},
	},
	template: `
		<div v-if="scopeKey && layout.pins.length > 0"
			class="bizprocdesigner-scope-pins bizprocdesigner-template-block-visual"
			data-testid="bizprocdesigner-scope-pins"
		>
			<svg class="bizprocdesigner-scope-pins__connections" role="none" aria-hidden="true" focusable="false">
				<defs>
					<marker :id="markerId" viewBox="0 0 10 10" refX="10" refY="5"
						markerWidth="6" markerHeight="6" orient="auto">
						<path class="bizprocdesigner-scope-pins__arrow" d="M 0 0 L 10 5 L 0 10 Z"/>
					</marker>
				</defs>
				<path v-for="placement in renderedEdges" :key="placement.edge.id"
					class="bizprocdesigner-scope-pins__connection is-pin"
					:d="placement.path" :marker-end="'url(#' + markerId + ')'" :data-testid="placement.testId"/>
			</svg>
			<ScopePin v-for="placement in layout.pins" :key="placement.pin.id"
				:pin="placement.pin" :placement="placement"/>
		</div>
	`,
});
