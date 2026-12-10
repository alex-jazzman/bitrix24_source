import { Dom } from 'main.core';
import { Switcher as UISwitcher, type SwitcherOptions } from 'ui.switcher';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';

/*
Example:

<Switcher
	:is-checked="myBoolData"
	:is-disabled="isDisabled"
	@check="myBoolData = true"
	@uncheck="myBoolData = false"
	:options="{
		size: 'extra-small',
		color: 'green',
	}"
/>
 */

// Kept out of data(): the instance is not rendered, and a reactive proxy would break the private #fields of
// ui.switcher. The setup binding is not reactive, so methods reach the instance itself.
type SwitcherSetup = {
	switcher: UISwitcher | null;
};

// @vue/component
export const Switcher = defineComponent({
	// eslint-disable-next-line @bitrix24/vue/multi-word-component-names -- the name is the public API of the extension
	name: 'Switcher',
	props: {
		isChecked: {
			type: Boolean,
			required: true,
		},
		isDisabled: {
			type: Boolean,
			default: false,
		},
		options: {
			type: Object as PropType<SwitcherOptions>,
			default: (): SwitcherOptions => ({}),
		},
	},
	emits: ['check', 'uncheck'],
	setup(): SwitcherSetup
	{
		return {
			switcher: null,
		};
	},
	watch: {
		isChecked(): void {
			// The instance is gone between beforeUnmount and a re-render on changed options.
			this.switcher?.check(this.isChecked, false);
		},
		isDisabled(): void {
			this.switcher?.disable(this.isDisabled, false);
		},
		options(newOptions: SwitcherOptions, oldOptions: SwitcherOptions): void {
			if (this.isOptionsEqual(newOptions, oldOptions))
			{
				return;
			}

			// re-render switcher since options has changed
			this.switcher?.destroy();
			this.switcher = null;
			Dom.clean(this.$refs.container as HTMLElement);
			this.renderSwitcher();
		},
	},
	mounted()
	{
		this.renderSwitcher();
	},
	beforeUnmount()
	{
		// UI.Switcher keeps every instance in a static list, so an unmounted wrapper has to
		// release its own — otherwise the detached node and this component stay reachable.
		this.switcher?.destroy();
		this.switcher = null;
	},
	methods: {
		renderSwitcher(): void {
			// markRaw keeps the instance raw in a reactive state of a consumer as well.
			const switcher = markRaw(new UISwitcher(
				{
					...this.options,
					checked: this.isChecked,
					disabled: this.isDisabled,
					handlers: {
						// checked for when the switcher is made off and unchecked for when the switcher is made on
						// it looks like a bug, but I'm not sure
						checked: () => {
							// switch it back until the state is muted and we reactively change it to a new state
							switcher.check(this.isChecked, false);
							this.$emit('uncheck');
						},
						unchecked: () => {
							// switch it back until the state is muted and we reactively change it to a new state
							switcher.check(this.isChecked, false);
							this.$emit('check');
						},
					},
				},
			));

			this.switcher = switcher;
			switcher.renderTo(this.$refs.container as HTMLElement);
		},
		isOptionsEqual(newOptions: SwitcherOptions, oldOptions: SwitcherOptions): boolean {
			if (Object.keys(newOptions).length !== Object.keys(oldOptions).length)
			{
				return false;
			}

			// Equal key counts and every key of newOptions found in oldOptions leave no extra key in oldOptions.
			for (const [key, value] of Object.entries(newOptions))
			{
				if (!Object.hasOwn(oldOptions, key))
				{
					return false;
				}

				if (value !== oldOptions[key as keyof SwitcherOptions])
				{
					return false;
				}
			}

			return true;
		},
	},
	template: '<a ref="container"></a>',
});
