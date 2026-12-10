import { defineComponent } from 'ui.vue3';

import '../css/disabled-panel.css';

/**
 * ERR-002: the owner may turn threads off while a thread is open. The thread stays readable, and the
 * place of the reply field is taken by the reason it is gone - without it the field simply vanishes.
 */
// @vue/component
export const ThreadDisabledPanel = defineComponent({
	name: 'ImThreadDisabledPanel',
	methods: {
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-content-thread-disabled-panel__container" data-testid="im-thread-disabled-panel">
			<div class="bx-im-content-thread-disabled-panel__hint">
				{{ loc('IM_CONTENT_THREAD_DISABLED_PANEL_HINT') }}
			</div>
		</div>
	`,
});
