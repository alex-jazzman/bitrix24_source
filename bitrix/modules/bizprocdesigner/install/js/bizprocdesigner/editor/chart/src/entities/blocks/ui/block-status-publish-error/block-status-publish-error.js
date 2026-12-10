import { Text, Type } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { inject } from 'ui.vue3';
import { hint, type HintParams } from 'ui.vue3.directives.hint';

import { NODE_CARD_DUPLICATE_TEXT_HIDDEN } from '../../../../shared/constants';

import './block-status-publish-error.css';

// @vue/component
export const BlockStatusPublishError = {
	name: 'BlockStatusPublishError',
	components: {
		BIcon,
	},
	directives: {
		hint,
	},
	props: {
		/** Texts of the publish errors of the node, each shown on its own line of the hint. */
		messages: {
			type: Array,
			default: () => [],
		},
	},
	setup(): Object
	{
		return {
			isDuplicateTextHidden: inject(NODE_CARD_DUPLICATE_TEXT_HIDDEN, false),
		};
	},
	computed: {
		Outline: (): typeof Outline => Outline,
		hintParams(): HintParams | null
		{
			if (!Type.isArrayFilled(this.messages))
			{
				return null;
			}

			// Every text is encoded, so the only markup of the hint is the line breaks between them.
			return {
				html: this.messages.map((message) => Text.encode(message)).join('<br>'),
			};
		},
	},
	template: `
		<div
			class="editor-chart-block-status-publish-error"
			v-hint="hintParams"
			:aria-hidden="isDuplicateTextHidden ? 'true' : null"
		>
			<div class="editor-chart-block-status-publish-error__icon">
				<BIcon :name="Outline.ALERT_ACCENT" :size="16"/>
			</div>
			{{ $Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_BLOCK_PUBLISH_ERROR') }}
		</div>
	`,
};
