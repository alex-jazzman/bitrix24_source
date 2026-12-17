import { Loc } from 'main.core';
import { Loader } from 'main.loader';
import { defineComponent, onBeforeUnmount, onMounted, shallowRef } from 'ui.vue3';

export const LimitsLoader = defineComponent({
	name: 'VibecodeconnectorAiLimitsLoader',
	props: {
		size: { type: Number, default: 48 },
	},
	setup(props)
	{
		const target = shallowRef<HTMLElement | null>(null);
		let loader: Loader | null = null;

		onMounted(() => {
			loader = new Loader({ target: target.value, size: props.size, mode: 'inline' });
			void loader.show();
		});
		onBeforeUnmount(() => loader?.destroy());

		return { target, label: Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_LOADING_ARIA') };
	},
	template: '<div ref="target" role="status" :aria-label="label"></div>',
});
