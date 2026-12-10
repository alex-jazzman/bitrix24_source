import { Event, Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { NoteThemeContext } from 'note.ui.theme-context';
import { NoteNativePeoplePicker } from 'note.ui.mobile-bridge';

import { FilterMenu } from '../components/filter-menu';
import { SEARCH_SORTS } from '../model/search-window-model';

let nextId = 0;

export const FilterSheet = {
	name: 'NoteSearchFilterSheet',
	components: { BIcon, FilterMenu },
	inject: { navigation: { from: 'noteNavigationState', default: null } },
	props: {
		model: { type: Object, required: true },
		people: { type: Object, required: true },
		returnFocus: { type: null, default: null },
		// The picker of the app when the shell has one; the list of the sheet stays for the browser.
		nativePeople: { type: Object, default: () => NoteNativePeoplePicker },
		// The sheet goes down before it is gone; without motion it is gone at once.
		leaveMs: { type: Number, default: () => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 300) },
	},
	emits: ['close'],
	setup()
	{
		return { Loc, Outline };
	},
	data()
	{
		return {
			page: 'main',
			theme: NoteThemeContext.getDesignSystemContext(),
			touchY: null,
			layerId: `note-search-filters-${++nextId}`,
			viewport: null,
			nativeAvailable: this.nativePeople.isAvailable(),
			leaving: false,
		};
	},
	computed: {
		options()
		{
			return SEARCH_SORTS.map((id) => ({ id, title: Loc.getMessage(`NOTE_SEARCH_WINDOW_SORT_${id.toUpperCase()}`) }));
		},
		sortTitle()
		{
			return this.options.find((row) => row.id === this.model.state.sort).title;
		},
		title()
		{
			return Loc.getMessage({
				main: 'NOTE_SEARCH_SCREEN_SHEET_TITLE',
				sort: 'NOTE_SEARCH_SCREEN_SORT',
				creator: 'NOTE_SEARCH_WINDOW_FILTER_CREATOR',
			}[this.page]);
		},
		// With the keyboard up, iOS leaves the layout viewport behind it: the sheet stands in the part seen.
		overlayStyle()
		{
			return this.viewport ? { top: `${this.viewport.top}px`, height: `${this.viewport.height}px` } : null;
		},
		canReset()
		{
			return this.model.activeSettingsCount() > 0;
		},
		canClearCreator()
		{
			return this.nativeAvailable && Boolean(this.model.state.filter.createdBy);
		},
		creatorTitle()
		{
			const id = this.model.state.filter.createdBy;

			const person = id ? this.people.state.rows.find((row) => row.id === id) : null;

			return id ? person?.name ?? person?.title ?? this.model.creatorName() : '';
		},
	},
	mounted()
	{
		this.focusBack = this.returnFocus ?? document.activeElement;
		this.unsubscribeTheme = NoteThemeContext.subscribe(() => {
			this.theme = NoteThemeContext.getDesignSystemContext();
		});
		this.navigation?.openLayer(this.layerId, this.close);
		history.pushState({ ...history.state, noteSearchSheet: this.layerId }, '');
		this.onPopstate = () => {
			if (history.state?.noteSearchSheet !== this.layerId)
			{
				this.close();
			}
		};
		Event.bind(window, 'popstate', this.onPopstate);
		this.onViewport = () => this.followViewport();
		if (window.visualViewport)
		{
			Event.bind(window.visualViewport, 'resize', this.onViewport);
			Event.bind(window.visualViewport, 'scroll', this.onViewport);
		}
		this.$refs.panel.querySelector('button').focus();
	},
	beforeUnmount()
	{
		clearTimeout(this.leaveTimer);
		this.unsubscribeTheme();
		this.navigation?.closeLayer(this.layerId);
		Event.unbind(window, 'popstate', this.onPopstate);
		if (window.visualViewport)
		{
			Event.unbind(window.visualViewport, 'resize', this.onViewport);
			Event.unbind(window.visualViewport, 'scroll', this.onViewport);
		}

		if (history.state?.noteSearchSheet === this.layerId)
		{
			history.back();
		}
		this.focusBack?.focus({ preventScroll: true });
	},
	methods: {
		close()
		{
			if (this.leaving)
			{
				return;
			}

			if (this.leaveMs <= 0)
			{
				this.$emit('close');

				return;
			}

			this.leaving = true;
			this.leaveTimer = setTimeout(() => this.$emit('close'), this.leaveMs);
		},
		followViewport()
		{
			const viewport = window.visualViewport;
			const layoutHeight = document.documentElement.clientHeight;
			const covered = viewport && Math.round(layoutHeight - viewport.height) > 0;
			this.viewport = covered
				? { top: Math.max(0, Math.round(viewport.offsetTop)), height: Math.round(viewport.height) }
				: null;
		},
		async showPage(page)
		{
			this.page = page;
			if (page === 'creator')
			{
				this.people.setQuery('');
			}
			await this.$nextTick();
			if (page === 'main')
			{
				this.$refs.panel.querySelector('button').focus();
			}
		},
		async toggleTitleOnly()
		{
			const focused = document.activeElement === this.$refs.titleOnly;
			await this.model.setFilter({ titleOnly: !this.model.state.filter.titleOnly });
			await this.$nextTick();
			if (focused)
			{
				this.$refs.titleOnly?.focus();
			}
		},
		chooseSort(row)
		{
			this.model.setSort(row.id);
			this.showPage('main');
		},
		chooseCreator(row)
		{
			this.applyCreator(row);
			this.showPage('main');
		},
		applyCreator(row)
		{
			this.model.chooseCreator(row.id === 'anyone' ? null : { id: row.id, name: row.name ?? row.title });
		},
		openCreator()
		{
			this.nativeAvailable = this.nativePeople.isAvailable();
			const onPick = async (person) => {
				this.applyCreator(person);
				await this.$nextTick();
				this.$refs.creator?.focus({ preventScroll: true });
			};
			const selectedId = this.model.state.filter.createdBy ?? 0;
			const asked = this.nativeAvailable && this.nativePeople.pick(selectedId, onPick);
			if (!asked)
			{
				this.showPage('creator');
			}
		},
		resetAll()
		{
			this.model.resetSettings();
			this.close();
		},
		async clearCreator()
		{
			this.applyCreator({ id: 'anyone' });
			await this.$nextTick();
			this.$refs.creator?.focus({ preventScroll: true });
		},
		peopleInput(event)
		{
			if (event.target instanceof HTMLInputElement && event.target.value !== this.people.state.query)
			{
				this.people.setQuery(event.target.value);
			}
		},
		touchStart(event)
		{
			const list = event.target.closest('.note-search-filter-menu__list, .note-search-sheet__content');
			this.touchY = list?.scrollTop > 0 ? null : event.touches[0]?.clientY ?? null;
		},
		touchEnd(event)
		{
			if (this.touchY !== null && (event.changedTouches[0]?.clientY ?? this.touchY) - this.touchY > 60)
			{
				this.close();
			}
			this.touchY = null;
		},
		onKeydown(event)
		{
			if (event.key === 'Escape')
			{
				event.preventDefault();
				if (this.page === 'main')
				{
					this.close();
				}
				else
				{
					this.showPage('main');
				}
			}

			if (event.key === 'Tab')
			{
				const controls = [...this.$refs.panel.querySelectorAll('button, input, [tabindex="0"]')];
				const index = controls.indexOf(document.activeElement);
				event.preventDefault();
				controls[(index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length]?.focus();
			}
		},
	},
	template: `
		<Teleport to="body">
			<div class="note-search-sheet-overlay" :class="[theme, { '--leaving': leaving }]" :style="overlayStyle"
				@click.self="close"
				@keydown="onKeydown">
				<section ref="panel" class="note-search-sheet" :class="{ '--full': page === 'creator' }" role="dialog"
					aria-modal="true" @touchstart.passive="touchStart" @touchend="touchEnd"
					:aria-label="Loc.getMessage('NOTE_SEARCH_SCREEN_SHEET_TITLE')">
					<div class="note-search-sheet__handle" aria-hidden="true"/>
					<div class="note-search-sheet__header">
						<button v-if="page !== 'main'" type="button" class="note-search-sheet__back"
							:aria-label="Loc.getMessage('NOTE_SEARCH_SCREEN_SHEET_BACK_ARIA')"
							@click="showPage('main')"><BIcon :name="Outline.CHEVRON_LEFT_L" :size="24"/></button>
						<span class="note-search-sheet__title" data-testid="note-search-sheet-title">{{ title }}</span>
					</div>
					<div v-if="page === 'main'" class="note-search-sheet__content">
						<div class="note-search-sheet__main note-search-sheet__group">
							<button type="button" class="note-search-sheet__row" data-testid="note-search-sheet-sort"
								@click="showPage('sort')">
								<BIcon class="note-search-sheet__icon" :name="Outline.A_LETTER_SORT_DOWN" :size="24" aria-hidden="true"/>
								<span class="note-search-sheet__label">{{ Loc.getMessage('NOTE_SEARCH_SCREEN_SORT') }}</span>
								<span class="note-search-sheet__value">{{ sortTitle }}</span>
								<BIcon class="note-search-sheet__chevron" :name="Outline.CHEVRON_RIGHT_L" :size="20"
									aria-hidden="true"/>
							</button>
							<button ref="titleOnly" type="button" class="note-search-sheet__row" role="switch"
								:aria-checked="Boolean(model.state.filter.titleOnly)" @click="toggleTitleOnly">
								<BIcon class="note-search-sheet__icon" :name="Outline.TEXT" :size="24" aria-hidden="true"/>
								<span class="note-search-sheet__label">
									{{ Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_TITLE_ONLY') }}
								</span>
								<span class="note-search-sheet__switch" aria-hidden="true"/>
							</button>
							<div class="note-search-sheet__row --split">
								<button ref="creator" type="button" class="note-search-sheet__row-main"
									data-testid="note-search-sheet-creator" @click="openCreator">
									<BIcon class="note-search-sheet__icon" :name="Outline.PERSON" :size="24"
										aria-hidden="true"/>
									<span class="note-search-sheet__label">
										{{ Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_CREATOR') }}
									</span>
									<span class="note-search-sheet__value">{{ creatorTitle }}</span>
									<BIcon v-if="!canClearCreator" class="note-search-sheet__chevron"
										:name="Outline.CHEVRON_RIGHT_L" :size="20" aria-hidden="true"/>
								</button>
								<button v-if="canClearCreator" type="button" class="note-search-sheet__clear"
									data-testid="note-search-sheet-creator-clear" @click="clearCreator"
									:aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_CREATOR_CLEAR')">
									<BIcon :name="Outline.CROSS_M" :size="24" aria-hidden="true"/>
								</button>
							</div>
						</div>
						<div v-if="canReset" class="note-search-sheet__group --actions">
							<button type="button" class="note-search-sheet__row note-search-sheet__reset"
								data-testid="note-search-sheet-reset" @click="resetAll">
								<span class="note-search-sheet__label">{{ Loc.getMessage('NOTE_SEARCH_WINDOW_RESET_FILTERS') }}</span>
							</button>
						</div>
					</div>
					<div v-else-if="page === 'sort'" class="note-search-sheet__content">
						<FilterMenu key="sort" :options="options" kind="settings"
							:close-on-outside="false" :selected-key="model.state.sort"
							@choose="chooseSort" @close="showPage('main')"/>
					</div>
					<div v-else class="note-search-sheet__page" @input.capture="peopleInput"
						@compositionend="peopleInput">
						<FilterMenu key="creator" :model="people" kind="people"
							:close-on-outside="false" :selected-key="model.state.filter.createdBy ?? null"
							:search-placeholder="Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_PEOPLE_SEARCH_ARIA_LABEL')"
							@choose="chooseCreator" @close="showPage('main')"/>
					</div>
				</section>
			</div>
		</Teleport>
	`,
};
