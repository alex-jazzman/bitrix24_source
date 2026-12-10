import { toRefs, onMounted, onUnmounted, watch } from 'ui.vue3';
import { useGroupable } from '../../composables';

// Wrapping a block in this component is what declares the block a container. It adds no markup, no
// styles and no pointer handlers of its own and starts no gesture: the captured nodes are carried
// by the gesture the wrapped block already runs.
// @vue/component
export const Groupable = {
	name: 'Groupable',
	props: {
		/** @type DiagramBlock */
		block: {
			type: Object,
			required: true,
		},
		// A consumer closing the ability behind a flag of its own keeps the wrapper in its template
		// and switches this instead.
		enabled: {
			type: Boolean,
			default: true,
		},
		// Members the container names itself, on top of the nodes lying entirely inside its area:
		// `(container, blocks) => id[]`. Culling keeps the function with the record of the block after
		// this component unmounts, so it gets the block and the model from the diagram and must not
		// close over the component.
		/** @type DiagramContainerMembersResolver | null */
		resolveMembers: {
			type: Function,
			default: null,
		},
		// A container that may share its area with another overlapping container; the placement rule
		// still keeps it off a rigid one.
		overlapping: {
			type: Boolean,
			default: false,
		},
		// The blocks the container carries, given by the consumer instead of its area: a collapsed
		// container keeps its content out of its plate. Null leaves the capture to the area.
		capturedBlockIds: {
			type: Array,
			default: null,
		},
	},
	setup(props): void
	{
		const { block, enabled, resolveMembers, overlapping, capturedBlockIds } = toRefs(props);
		const {
			registerGroupableBlock,
			unregisterGroupableBlock,
			updateMembersResolver,
		} = useGroupable(block, enabled, resolveMembers, overlapping, capturedBlockIds);

		// The flag may go off without a reload, and a record left behind would keep the block a
		// container for the rest of the session.
		watch(enabled, (isEnabled: boolean) => {
			if (isEnabled)
			{
				registerGroupableBlock();
			}
			else
			{
				unregisterGroupableBlock();
			}
		});

		watch(resolveMembers, updateMembersResolver);

		// Registering again rewrites the record of the block with the current flag and list. The list
		// is watched deeply: a consumer may change it in place.
		watch([overlapping, capturedBlockIds], () => {
			if (props.enabled)
			{
				registerGroupableBlock();
			}
		}, { deep: true });

		onMounted(registerGroupableBlock);
		onUnmounted(unregisterGroupableBlock);
	},
	template: `
		<slot/>
	`,
};
