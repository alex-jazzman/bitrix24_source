/**
 * The visible outcome of a search, and nothing else: the panel announces that outcome from a live
 * region of its own, which is why the empty block here stays out of the accessibility tree
 * (`aria-hidden`) instead of saying the same thing a second time.
 */
// @vue/component
export const EmojiSearchResults = {
	name: 'EmojiSearchResults',
	props: {
		results: {
			type: Array,
			required: true,
		},
		resultsId: {
			type: String,
			required: true,
		},
		activeIndex: {
			type: Number,
			required: true,
		},
		emptyText: {
			type: String,
			required: true,
		},
	},
	emits: ['select', 'activate'],
	template: `
		<div class="bx-im-emoji-search-results__container">
			<div
				v-if="results.length > 0"
				:id="resultsId"
				role="listbox"
				class="bx-im-emoji-search-results__list"
			>
				<button
					v-for="(result, index) in results"
					:id="resultsId + '-option-' + index"
					:key="result.key"
					type="button"
					role="option"
					tabindex="-1"
					class="bx-im-emoji-search-results__option"
					:class="{'--active': index === activeIndex}"
					:aria-label="result.accessibleName"
					:aria-selected="index === activeIndex"
					@mouseenter="$emit('activate', index)"
					@mousedown.prevent
					@click="$emit('select', result)"
				>
					<span aria-hidden="true">{{ result.symbol }}</span>
				</button>
			</div>
			<div
				v-else
				:id="resultsId"
				class="bx-im-emoji-search-results__empty"
				aria-hidden="true"
			>
				{{ emptyText }}
			</div>
		</div>
	`,
};
