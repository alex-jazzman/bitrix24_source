import './delete-connection-btn.css';
import { computed, toValue } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { useBlockDiagram } from '../../composables';

type DeleteConnectionBtnSetup = {
	iconSet: string,
	isProxied: boolean,
	onDeleteConnection: () => void,
};

// @vue/component
export const DeleteConnectionBtn = {
	name: 'delete-connection-btn',
	components: {
		BIcon,
	},
	props: {
		connectionId: {
			type: String,
			required: true,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	setup(props): DeleteConnectionBtnSetup
	{
		const { deleteConnectionById, proxiedConnectionIds } = useBlockDiagram();

		// A connection leading to a container that stands in for its hidden end is not the user's to
		// delete: the end is out of sight.
		const isProxied = computed((): boolean => toValue(proxiedConnectionIds).has(props.connectionId));

		function onDeleteConnection(): void
		{
			if (props.disabled || toValue(isProxied))
			{
				return;
			}

			deleteConnectionById(props.connectionId);
		}

		return {
			iconSet: Outline,
			isProxied,
			onDeleteConnection,
		};
	},
	template: `
		<button
			v-if="!isProxied"
			class="ui-block-diagram-delete-connection-btn"
			:data-test-id="$blockDiagramTestId('connectionDeleteBtn', connectionId)"
			@click="onDeleteConnection"
		>
			<div class="ui-block-diagram-delete-connection-btn__icon-wrap">
				<BIcon
					:name="iconSet.TRASHCAN"
					:size="14"
					class="ui-block-diagram-delete-connection-btn__icon"
				/>
			</div>
		</button>
	`,
};
