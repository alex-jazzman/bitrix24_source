import { inject } from 'ui.vue3';

import './block-status-not-published.css';
import { useLoc } from '../../../../shared/composables';
import type { GetMessage } from '../../../../shared/composables';
import { NODE_CARD_DUPLICATE_TEXT_HIDDEN } from '../../../../shared/constants';

type BlockStatusNotPublishedSetup = {
	getMessage: GetMessage,
	isDuplicateTextHidden: boolean,
}

// @vue/component
export const BlockStatusNotPublished = {
	name: 'block-status-not-published',
	setup(): BlockStatusNotPublishedSetup
	{
		const { getMessage } = useLoc();

		return {
			getMessage,
			isDuplicateTextHidden: inject(NODE_CARD_DUPLICATE_TEXT_HIDDEN, false),
		};
	},
	template: `
		<p
			class="editor-chart-block-status-not-published"
			:aria-hidden="isDuplicateTextHidden ? 'true' : null"
		>
			{{ getMessage('BIZPROCDESIGNER_EDITOR_BLOCK_NOT_PUBLISHED_STATUS') }}
		</p>
	`,
};
