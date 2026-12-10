import { Runtime } from 'main.core';
import { HeadlineXs, TextXs } from 'ui.system.typography.vue';
import { type Component, defineComponent, markRaw } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import './message-error.css';

const ILLUSTRATION_SIZE = 128;
const ILLUSTRATION_EXTENSION = 'ui.system.illustration.vue';

type IllustrationExports = {
	Illustration: Component,
	IllustrationName: Record<string, string>,
};

type MessageErrorSetup = {
	AirButtonStyle: typeof AirButtonStyle,
	ButtonSize: typeof ButtonSize,
	ILLUSTRATION_SIZE: number,
};

type MessageErrorData = {
	illustration: Component | null,
	illustrationName: string,
};

// @vue/component
export const MessageError = defineComponent({
	name: 'MessageError',
	components: { HeadlineXs, TextXs, UiButton },
	emits: ['retry'],
	setup(): MessageErrorSetup
	{
		return { AirButtonStyle, ButtonSize, ILLUSTRATION_SIZE };
	},
	data(): MessageErrorData
	{
		return {
			illustration: null,
			illustrationName: '',
		};
	},
	created(): void
	{
		void this.loadIllustration();
	},
	methods: {
		// This panel is the only place in the messenger that draws an illustration, and on a working portal
		// it is never drawn at all: the extension is fetched when the refusal first appears instead of
		// standing on the start graph of the messenger.
		async loadIllustration(): Promise<void>
		{
			const illustration: IllustrationExports | null = await Runtime.loadExtension(ILLUSTRATION_EXTENSION)
				.then((exports: unknown): IllustrationExports => exports as IllustrationExports)
				// The picture is decorative: the refusal, its explanation and the retry stand without it,
				// exactly as they do until it arrives.
				.catch((): null => null)
			;

			if (illustration === null)
			{
				return;
			}

			this.illustration = markRaw(illustration.Illustration);
			this.illustrationName = illustration.IllustrationName.REFRESH_ISSUE;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-search-results-message-error" data-testid="im-search-results-message-error">
			<component
				:is="illustration"
				v-if="illustration"
				:name="illustrationName"
				:size="ILLUSTRATION_SIZE"
			/>
			<div class="bx-im-search-results-message-error__texts">
				<HeadlineXs align="center" className="bx-im-search-results-message-error__title">
					{{ loc('IM_SEARCH_RESULTS_ERROR_TITLE') }}
				</HeadlineXs>
				<TextXs align="center" className="bx-im-search-results-message-error__subtitle">
					{{ loc('IM_SEARCH_RESULTS_ERROR_SUBTITLE') }}
				</TextXs>
			</div>
			<UiButton
				:text="loc('IM_SEARCH_RESULTS_ERROR_RETRY')"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.FILLED"
				:dataset="{ testid: 'im-search-results-message-retry' }"
				@click="$emit('retry')"
			/>
		</div>
	`,
});
