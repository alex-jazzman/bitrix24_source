import { Outline } from 'ui.icon-set.api.vue';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import 'ui.icon-set.outline';

// @vue/component
export const PinnedSearch = {
	name: 'PinnedSearch',
	components:
	{
		BInput,
	},
	props:
	{
		query: {
			type: String,
			required: true,
		},
	},
	emits: ['update:query', 'clear'],
	computed:
	{
		InputDesign: () => InputDesign,
		Outline: () => Outline,
		InputSize: () => InputSize,
		// The query belongs to the list and the field only relays it: a copy here would be a second
		// string to keep in step with the reset the empty state offers.
		fieldQuery: {
			get(): string
			{
				return this.query;
			},
			set(value: string): void
			{
				this.$emit('update:query', value);
			},
		},
		isEmptyQuery(): boolean
		{
			return this.query.length === 0;
		},
		// Doubles as the name of the field: the placeholder is gone the moment anything is typed.
		placeholder(): string
		{
			return this.loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_PLACEHOLDER');
		},
	},
	// The row appears by a press on the icon, so the field takes the focus at once.
	mounted(): void
	{
		this.$refs.input?.focus();
	},
	methods:
	{
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-dialog-chat__pinned_search" data-testid="im-pinned-search-row">
			<!--
				The cross is drawn by the field (withClear), so it stands inside the frame and not in
				the header; it both clears and closes the search, and that handler belongs to the
				owner of the query.
			-->
			<BInput
				ref="input"
				v-model="fieldQuery"
				:placeholder="placeholder"
				:ariaLabel="placeholder"
				:design="InputDesign.LightGrey"
				:size="InputSize.Md"
				:icon="Outline.SEARCH"
				:withClear="!isEmptyQuery"
				stretched
				data-testid="im-pinned-search"
				@clear="$emit('clear')"
			/>
		</div>
	`,
};
