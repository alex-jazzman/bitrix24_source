import { Event, Loc } from 'main.core';
import { defineComponent, markRaw } from 'ui.vue3';
import { BInput, InputSize } from 'ui.system.input.vue';

import { SourceQueryLength } from '../../const/picker';
import { setSourceQuery } from '../../feature/search-sources/search-sources';
import { useSourceStore } from '../../model/source/source';

import './source-search.css';

// Mirrors the breakpoint of source-search.css where the collapsed rail hides the field.
const RAIL_MEDIA_QUERY = '(max-width: 999px)';

// The disk search field above the sidebar list. The typed text stays local: the store
// keeps the trimmed query, and a cleared search empties the field.
export const SourceSearch = defineComponent({
	name: 'DiskPickerSourceSearch',
	components: {
		BInput,
	},
	emits: ['navigateDown'],
	expose: ['focus'],
	data(): { query: string, railQuery: MediaQueryList | null }
	{
		return {
			query: useSourceStore().search?.query ?? '',
			railQuery: null,
		};
	},
	computed: {
		inputSize(): string
		{
			return InputSize.Md;
		},
		searchShown(): boolean
		{
			return useSourceStore().search !== null;
		},
		placeholder(): string
		{
			return Loc.getMessage('DISK_PICKER_SOURCE_SEARCH_PLACEHOLDER') ?? '';
		},
		ariaLabel(): string
		{
			return Loc.getMessage('DISK_PICKER_SOURCE_SEARCH_ARIA') ?? '';
		},
	},
	watch: {
		searchShown(shown: boolean): void
		{
			if (!shown)
			{
				this.query = '';
			}
		},
	},
	mounted(): void
	{
		// BInput takes no maxlength: the limit goes on its own input.
		this.inputElement()?.setAttribute('maxlength', String(SourceQueryLength.Max));
		const railQuery = window.matchMedia?.(RAIL_MEDIA_QUERY) ?? null;
		if (railQuery === null)
		{
			return;
		}

		this.railQuery = markRaw(railQuery);
		Event.bind(railQuery, 'change', this.handleRailChange);
		if (railQuery.matches)
		{
			this.resetHiddenSearch();
		}
	},
	beforeUnmount(): void
	{
		if (this.railQuery !== null)
		{
			Event.unbind(this.railQuery, 'change', this.handleRailChange);
		}
		this.railQuery = null;
	},
	methods: {
		inputElement(): HTMLInputElement | null
		{
			return (this.$el as HTMLElement | undefined)?.querySelector('input') ?? null;
		},
		focus(): boolean
		{
			const input = this.inputElement();
			input?.focus({ preventScroll: true });

			return input !== null && document.activeElement === input;
		},
		handleInput(value: string): void
		{
			this.query = value;
			setSourceQuery(value);
		},
		// Results without their field could not be cleared from the keyboard: the rail shows the overview.
		handleRailChange(): void
		{
			if (this.railQuery?.matches)
			{
				this.resetHiddenSearch();
			}
		},
		resetHiddenSearch(): void
		{
			if (useSourceStore().search === null)
			{
				return;
			}

			this.query = '';
			setSourceQuery('');
		},
		handleClear(): void
		{
			this.query = '';
			setSourceQuery('');
			this.focus();
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (event.key === 'ArrowDown')
			{
				event.preventDefault();
				this.$emit('navigateDown');

				return;
			}

			// Escape that cancels an IME composition keeps the query, and the picker keeps open.
			if (event.key === 'Escape' && event.isComposing)
			{
				useSourceStore().claimEscape();

				return;
			}

			// The first Escape empties a filled field and stays here; the picker keeps open.
			if (event.key === 'Escape' && this.query !== '')
			{
				this.query = '';
				setSourceQuery('');
				useSourceStore().claimEscape();
			}
		},
	},
	template: `
		<div
			class="disk-picker-source-search"
			data-testid="universal-disk-picker-source-search"
			@keydown="handleKeydown"
		>
			<BInput
				:modelValue="query"
				:size="inputSize"
				:placeholder="placeholder"
				:ariaLabel="ariaLabel"
				:withSearch="query === ''"
				:withClear="query !== ''"
				stretched
				@update:modelValue="handleInput"
				@clear="handleClear"
			/>
		</div>
	`,
});
