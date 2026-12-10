/**
 * The host of the window «Inputs and outputs of the block».
 *
 * Mounted once by the application, outside the scope of a block: the window works with a definition by its
 * id, so the strip of the scope, a pin and a usage on the outer canvas open it the same way, through the
 * request of the store.
 *
 * The types are written as JSDoc and not as annotations: the entry point of this extension is a `.js`
 * file, so the build runs in the JavaScript mode and hands a `.ts` source straight to the bundler.
 */

import { Loc } from 'main.core';
import { defineComponent, nextTick } from 'ui.vue3';

import { useTemplateBlocksStore } from '../../../../entities/template-blocks/stores/template-blocks.ts';
import { announce } from '../../../../shared/a11y';
import { useContractWindowStore } from '../../model/contract-window-store.ts';
import { ContractWindow } from './contract-window.ts';

// @vue/component
export const ContractWindowHost = defineComponent({
	name: 'BizprocdesignerTemplateBlockContractWindowHost',
	components: { ContractWindow },
	setup()
	{
		return {
			store: useContractWindowStore(),
			definitions: useTemplateBlocksStore(),
		};
	},
	computed: {
		request()
		{
			return this.store.request;
		},
	},
	watch: {
		'request.focusTarget': {
			async handler(target)
			{
				if (!target)
				{
					return;
				}

				const request = this.request;
				await nextTick();
				if (this.request === request && request.focusTarget === target)
				{
					await this.$refs.window?.navigate(target);
					if (this.request === request && request.focusTarget === target)
					{
						delete request.focusTarget;
					}
				}
			},
			immediate: true,
		},
		// The watcher runs before the render, so a request for a definition that is not there never mounts
		// the window. A definition that goes away while the window is open is the window's to tell about.
		request: {
			handler(request)
			{
				if (request && !this.definitions.getDefinition(request.definitionId))
				{
					announce(Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEMPLATE_BLOCK_CONTRACT_WINDOW_ARIA_GONE') ?? '');
					this.store.close();
				}
			},
			immediate: true,
		},
	},
	template: `
		<ContractWindow
			ref="window"
			v-if="request"
			:key="request.definitionId"
			:definitionId="request.definitionId"
			:selection="request.selection"
			@select="store.select($event)"
			@close="store.close()"
		/>
	`,
});
