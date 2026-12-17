import { Extension, Loc } from 'main.core';
import { BIcon, Outline, Solid } from 'ui.icon-set.api.vue';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { Text2Xs, Text3Xs, TextSm, TextXs } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { Avatar } from 'ui.vue3.components.avatar';

import { StorageSection, StorageType } from '../../const/destination';
import { switchStorage } from '../../feature/switch-storage/switch-storage';
import {
	type CompositeNavigationKey,
	resolveCompositeNavigationIndex,
} from '../../lib/composite-navigation/composite-navigation';
import { swallowNextEscapeKeyUp } from '../../lib/escape-guard/escape-guard';
import { resolveAvatarInitials, resolveAvatarTint } from '../../lib/storage-avatar/storage-avatar';
import { showTariffSlider } from '../../lib/tariff-slider/tariff-slider';
import { useSessionStore } from '../../model/session/session';
import {
	type DestinationStorage,
	type DestinationStorageGroup,
	useStorageStore,
} from '../../model/storage/storage';

import './storage-sidebar.css';

// The control of the narrow layout that opens and closes this column. It lives outside the
// column, in the row with the object of the operation.
const DISKS_TESTID = 'disk-move-copy-picker-disks-btn';

// Mirrors --ui-size-2xl used by the avatar box in storage-sidebar.css: the component takes
// a number, so both places move together.
const AVATAR_SIZE = 28;
const LOCK_ICON_SIZE = 16;
const PERSONAL_ICON_SIZE = 20;
const SEARCH_QUERY_DELAY = 200;
const SEARCH_ICON_SIZE = 20;

const ROW_SELECTOR = '.disk-destination-picker-storage-sidebar__item[data-storage-id]';
const ROW_NAVIGATION_KEYS: ReadonlySet<string> = new Set<CompositeNavigationKey>([
	'ArrowUp',
	'ArrowDown',
	'Home',
	'End',
	'PageUp',
	'PageDown',
]);

// Numbers the columns on the page, so the headings that name their sections never share an id.
let sidebarInstanceCount = 0;

type SidebarRow = {
	index: number,
	storage: DestinationStorage,
};

type SidebarSection = {
	index: number,
	type: string,
	title: string,
	shortTitle: string,
	rows: SidebarRow[],
	titled: boolean,
};

// The heading of a section as the 64px rail can carry it: the full one the server sent
// does not fit there. Keyed by section, because the rail names the kind of disk rather
// than repeating the wording of the wide column.
const SECTION_SHORT_TITLES: Record<string, string> = Object.freeze({
	[StorageSection.Common]: 'DISK_DESTINATION_PICKER_STORAGE_GROUP_COMMON_SHORT',
	[StorageSection.Group]: 'DISK_DESTINATION_PICKER_STORAGE_GROUP_GROUP_SHORT',
	[StorageSection.Collab]: 'DISK_DESTINATION_PICKER_STORAGE_GROUP_COLLAB_SHORT',
});

type SidebarData = {
	draftQuery: string,
	commitTimeoutId: number | null,
	instanceId: number,
	focusedStorageId: number | null,
};

type AvatarOptions = {
	title: string,
	picPath?: string,
	size: number,
};

/**
 * The destination column: every storage the object may be moved or copied into, in the
 * sections the server grouped and named.
 *
 * The list is never filtered here - a storage the person cannot write to is already
 * absent from the answer, and a storage closed by the tariff stays visible on purpose.
 * The search field narrows what is on screen and asks the server nothing.
 *
 * The rows go down for as long as the pick is frozen: picking a storage drops the
 * chosen folder, and the operation on its way - or the dialog asking about it - is
 * about the folder that was chosen when it was sent. The search field stays alive:
 * what is on screen is nobody's destination.
 */
export const StorageSidebar = defineComponent({
	name: 'DiskDestinationPickerStorageSidebar',
	emits: ['expand', 'collapse'],
	props: {
		// Whether the column stands at its full width. On a wide window it always does;
		// on a narrow one the rail asks for it by the search button and gives it back.
		expanded: {
			type: Boolean,
			default: false,
		},
		// The id of the column as the host renders it: the rail search button names the
		// region it opens. Without one the button names nothing.
		navId: {
			type: String,
			default: undefined,
		},
	},
	components: {
		Avatar,
		BIcon,
		BInput,
		Text2Xs,
		Text3Xs,
		TextSm,
		TextXs,
	},
	setup(): Object
	{
		return {
			InputDesign,
			InputSize,
			lockIcon: Outline.LOCK_M,
			searchIcon: Outline.SEARCH,
			SEARCH_ICON_SIZE,
			personalIcon: Solid.STORAGE,
			LOCK_ICON_SIZE,
			PERSONAL_ICON_SIZE,
		};
	},
	data(): SidebarData
	{
		return {
			draftQuery: useStorageStore().searchQuery,
			commitTimeoutId: null,
			instanceId: 0,
			// The row the focus last stood on. It lives in the instance: a new opening of the
			// dialog starts from the picked storage.
			focusedStorageId: null,
		};
	},
	computed: {
		loading(): boolean
		{
			return useStorageStore().loading;
		},
		error(): string | null
		{
			return useStorageStore().error;
		},
		targetLocked(): boolean
		{
			return useSessionStore().targetLocked;
		},
		hasStorages(): boolean
		{
			return !useStorageStore().isEmpty;
		},
		// The field answers every keystroke, the filter over the whole column only a
		// pause in typing: narrowing the list is what a keystroke costs here.
		query: {
			get(): string
			{
				return this.draftQuery;
			},
			set(value: string): void
			{
				this.draftQuery = value;
				this.scheduleCommit(value);
			},
		},
		// Rows are numbered across the whole column, the way the mockup numbers them, so
		// a section dropped by the search does not renumber the sections above it.
		sections(): SidebarSection[]
		{
			let rowIndex = 0;

			return useStorageStore().visibleGroups.map((group: DestinationStorageGroup, index: number) => ({
				index,
				type: group.type,
				title: group.title,
				// No short heading means the rail has nothing to write: the full one, cut to
				// the width of the rail, reads as a broken line rather than a name.
				shortTitle: this.shortTitleOf(group.type),
				// The personal disk is one row and names itself; a heading over it repeats
				// the row. Every other section holds several disks and needs its name.
				titled: group.type !== StorageSection.User,
				rows: group.storages.map((storage: DestinationStorage) => {
					const row = { index: rowIndex, storage };
					rowIndex += 1;

					return row;
				}),
			}));
		},
		visibleStorageIds(): number[]
		{
			return this.sections.flatMap((section: SidebarSection) => {
				return section.rows.map((row: SidebarRow) => row.storage.id);
			});
		},
		// The rows are one stop of Tab (roving tabindex): the row the focus left, else the
		// picked storage, else the first row on screen.
		tabbableStorageId(): number | null
		{
			const ids: number[] = this.visibleStorageIds;
			if (this.focusedStorageId !== null && ids.includes(this.focusedStorageId))
			{
				return this.focusedStorageId;
			}

			const selectedId = useStorageStore().selectedStorageId;
			if (selectedId !== null && ids.includes(selectedId))
			{
				return selectedId;
			}

			return ids[0] ?? null;
		},
	},
	watch: {
		// A row the search took away is forgotten rather than skipped: once the query is
		// cleared, the stop goes back to the picked storage.
		visibleStorageIds(ids: number[]): void
		{
			if (this.focusedStorageId !== null && !ids.includes(this.focusedStorageId))
			{
				this.focusedStorageId = null;
			}
		},
	},
	created(): void
	{
		sidebarInstanceCount += 1;
		this.instanceId = sidebarInstanceCount;
	},
	beforeUnmount(): void
	{
		this.cancelCommit();
	},
	methods: {
		// The timer is ours rather than a debounce wrapper because it has to be taken
		// back on unmount: a commit fired at a closed popup wakes a disposed store.
		scheduleCommit(value: string): void
		{
			const store = useStorageStore();

			this.cancelCommit();
			this.commitTimeoutId = setTimeout(() => {
				this.commitTimeoutId = null;
				store.setSearchQuery(value);
			}, SEARCH_QUERY_DELAY);
		},
		cancelCommit(): void
		{
			if (this.commitTimeoutId !== null)
			{
				clearTimeout(this.commitTimeoutId);
				this.commitTimeoutId = null;
			}
		},
		isSelected(storage: DestinationStorage): boolean
		{
			return useStorageStore().selectedStorageId === storage.id;
		},
		isRestricted(storage: DestinationStorage): boolean
		{
			return storage.restriction !== null;
		},
		// The lock the server sent no helper for: the row leads nowhere, and nothing but
		// the row itself can say so - it keeps the name, the role and the place of a row
		// that opens the slider (WCAG 4.1.2). The state is spoken rather than enforced:
		// `aria-disabled` keeps the row in the Tab order, so the reason on it stays
		// readable, while `handleSelect` is what actually refuses.
		offersNothing(storage: DestinationStorage): boolean
		{
			return storage.restriction !== null && storage.restriction.helperId === null;
		},
		avatarType(storage: DestinationStorage): string
		{
			return storage.type === StorageType.Collab ? 'hexagon-guest' : 'round';
		},
		// The avatar is an imperative class rendered once on create, so a storage that
		// comes back with another picture needs a new component instance.
		avatarKey(storage: DestinationStorage): string
		{
			return `${storage.id}:${this.avatarType(storage)}:${storage.avatar?.url ?? ''}`;
		},
		avatarOptions(storage: DestinationStorage): AvatarOptions
		{
			return {
				title: storage.name,
				picPath: storage.avatar?.url ?? undefined,
				size: AVATAR_SIZE,
			};
		},
		isPersonalStorage(storage: DestinationStorage): boolean
		{
			return storage.type === StorageType.User;
		},
		// A collab keeps the hexagon the product draws for it everywhere; everything else
		// without a picture of its own gets the lettered circle instead of flat grey.
		hasLetterAvatar(storage: DestinationStorage): boolean
		{
			return !storage.avatar?.url && storage.type !== StorageType.Collab;
		},
		letterAvatarClass(storage: DestinationStorage): string
		{
			return `--tint-${resolveAvatarTint(storage.id)}`;
		},
		storageInitials(storage: DestinationStorage): string
		{
			return resolveAvatarInitials(storage.name);
		},
		sectionTitleId(section: SidebarSection): string
		{
			return `disk-destination-picker-storage-sidebar-${this.instanceId}-group-title-${section.index}`;
		},
		handleRowFocus(storage: DestinationStorage): void
		{
			this.focusedStorageId = storage.id;
		},
		handleRowKeydown(event: KeyboardEvent): void
		{
			if (event.altKey || event.ctrlKey || event.metaKey || !ROW_NAVIGATION_KEYS.has(event.key))
			{
				return;
			}

			const target = event.target;
			if (!(target instanceof HTMLElement) || !target.matches(ROW_SELECTOR))
			{
				return;
			}

			const rows = this.rowElements();
			const index = rows.indexOf(target);
			if (index < 0)
			{
				return;
			}

			// Taken at the edges too: the key would scroll the column instead.
			event.preventDefault();
			const next = resolveCompositeNavigationIndex(
				index,
				rows.length,
				event.key as CompositeNavigationKey,
				this.measurePageSize(rows),
			);
			rows[next]?.focus();
		},
		rowElements(): HTMLElement[]
		{
			const viewport = this.$refs.viewport as HTMLElement | undefined;

			return [...(viewport?.querySelectorAll<HTMLElement>(ROW_SELECTOR) ?? [])];
		},
		// The step of a row is read at the keystroke from two neighbours of one section, so
		// neither a heading nor the gap between sections counts; with no such pair - the
		// height of a row. Zero or non-finite pages are left to the index function.
		measurePageSize(rows: HTMLElement[]): number
		{
			if (rows.length === 0)
			{
				return 1;
			}

			let step = rows[0].offsetHeight;
			for (let index = 1; index < rows.length; index++)
			{
				const row = rows[index - 1];
				const next = rows[index];
				if (row.parentElement === next.parentElement)
				{
					step = next.offsetTop - row.offsetTop;
					break;
				}
			}

			const viewport = this.$refs.viewport as HTMLElement | undefined;

			return Math.floor((viewport?.clientHeight ?? 0) / step);
		},
		handleSelect(storage: DestinationStorage): void
		{
			const restriction = storage.restriction;
			if (restriction !== null)
			{
				// The storage stays unpicked and the tree unasked: the slider is the only
				// thing a locked row offers, and a lock the server sent no helper for
				// offers not even that - the row keeps the lock and leads nowhere.
				if (restriction.helperId !== null)
				{
					void showTariffSlider(restriction.helperId);
				}

				return;
			}

			switchStorage(storage);
			this.handleSearchClose();
		},
		// The heading of a section as the rail carries it. A phrase the portal has not
		// delivered answers empty, and the caller falls back to the full title: a section
		// with no name at all would be worse than one named too long.
		shortTitleOf(sectionType: string): string
		{
			const code = SECTION_SHORT_TITLES[sectionType] ?? '';
			if (code === '')
			{
				return '';
			}

			const settings = Extension.getSettings('disk.destination-picker.internal');
			const filesTitle = settings.get('filesTerminologyEnabled', false)
				&& (sectionType === StorageSection.Group || sectionType === StorageSection.Collab)
				? Loc.getMessage(`${code}_FILES`)
				: null;

			return filesTitle ?? Loc.getMessage(code) ?? '';
		},
		// The rail has no room for the field, so the button asks the column back to its
		// full width and the field takes the focus there.
		handleSearchOpen(): void
		{
			this.$emit('expand');
			void this.$nextTick(() => {
				const field = this.$refs.search as { $el?: HTMLElement } | undefined;
				field?.$el?.querySelector('input')?.focus();
			});
		},
		// The column gives the width back as soon as the search is over: a disk was picked,
		// the key was pressed, or the focus left the column altogether.
		handleSearchClose(): void
		{
			this.$emit('collapse');
		},
		handleSearchKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Escape')
			{
				return;
			}

			// The popup closes on the keyup of Escape, and a key pressed to leave the search
			// must not take the whole dialog with it. With nothing to undo - an empty field in
			// a column already at its full width - the key belongs to the dialog.
			if (this.query !== '' || this.expanded)
			{
				event.stopPropagation();
				swallowNextEscapeKeyUp();
			}

			this.handleClearQuery();
			this.handleSearchClose();
		},
		handleFocusOut(event: FocusEvent): void
		{
			const next = event.relatedTarget;
			if (next instanceof Node && this.$el.contains(next))
			{
				return;
			}

			// The control that opens the column is the one that closes it, and on the way to
			// it the focus leaves the column first: folding on that focus alone would meet
			// the click with a closed column and open it straight back.
			if (next instanceof Element && next.closest(`[data-testid="${DISKS_TESTID}"]`) !== null)
			{
				return;
			}

			this.handleSearchClose();
		},
		handleClearQuery(): void
		{
			// The clear cross of BInput only reports itself; the field is ours to reset.
			this.query = '';
		},
	},
	template: `
		<div
			class="disk-destination-picker-storage-sidebar"
			:class="{ '--expanded': expanded }"
			data-testid="disk-move-copy-nav-list"
			@focusout="handleFocusOut"
		>
			<button
				type="button"
				class="disk-destination-picker-storage-sidebar__search-btn"
				data-testid="disk-move-copy-nav-search-btn"
				:aria-label="loc('DISK_DESTINATION_PICKER_STORAGE_SEARCH')"
				:aria-expanded="expanded ? 'true' : 'false'"
				:aria-controls="navId ?? null"
				:disabled="targetLocked"
				@click="handleSearchOpen"
			>
				<BIcon :name="searchIcon" :size="SEARCH_ICON_SIZE" color="var(--ui-color-base-4)"/>
			</button>
			<BInput
				ref="search"
				v-model="query"
				class="disk-destination-picker-storage-sidebar__search"
				data-testid="disk-move-copy-nav-search"
				@keydown="handleSearchKeydown"
				:size="InputSize.Md"
				:design="InputDesign.LightGrey"
				:placeholder="loc('DISK_DESTINATION_PICKER_STORAGE_SEARCH')"
				:aria-label="loc('DISK_DESTINATION_PICKER_STORAGE_SEARCH')"
				with-search
				:with-clear="query.length > 0"
				stretched
				@clear="handleClearQuery"
			/>
			<div
				v-if="!error"
				class="disk-destination-picker-storage-sidebar__scroll-area"
				data-testid="disk-move-copy-nav-scroll-area"
			>
				<div
					class="disk-destination-picker-storage-sidebar__scroll"
					ref="viewport"
					data-testid="disk-move-copy-nav-scroll-viewport"
					data-scroll-container
					@keydown="handleRowKeydown"
				>
					<div role="status">
						<Text2Xs
							v-if="sections.length === 0 && hasStorages"
							class="disk-destination-picker-storage-sidebar__empty"
							data-testid="disk-move-copy-nav-empty"
						>{{ loc('DISK_DESTINATION_PICKER_STORAGES_NOT_FOUND') }}</Text2Xs>
					</div>
					<div
						v-for="section in sections"
						:key="section.type"
						class="disk-destination-picker-storage-sidebar__group"
						:role="section.titled ? 'group' : null"
						:aria-labelledby="section.titled ? sectionTitleId(section) : null"
						:data-testid="'disk-move-copy-nav-group-' + section.index"
					>
						<div
							v-if="section.titled"
							class="disk-destination-picker-storage-sidebar__group-title"
							:data-testid="'disk-move-copy-nav-group-title-' + section.index"
						>
							<TextXs
								:id="sectionTitleId(section)"
								class="disk-destination-picker-storage-sidebar__group-title-full"
								:data-testid="'disk-move-copy-nav-group-label-' + section.index"
							>{{ section.title }}</TextXs>
							<TextXs
								class="disk-destination-picker-storage-sidebar__group-title-short"
								:data-testid="'disk-move-copy-nav-group-short-label-' + section.index"
							>{{ section.shortTitle }}</TextXs>
						</div>
						<button
							v-for="row in section.rows"
							:key="row.storage.id"
							type="button"
							class="disk-destination-picker-storage-sidebar__item"
							:class="{
								'--selected': isSelected(row.storage),
								'--restricted': isRestricted(row.storage),
							}"
							:title="row.storage.name"
							:aria-current="isSelected(row.storage) ? 'page' : null"
							:aria-disabled="offersNothing(row.storage) ? 'true' : null"
							:disabled="targetLocked"
							:tabindex="row.storage.id === tabbableStorageId ? 0 : -1"
							:data-storage-id="row.storage.id"
							:data-testid="'disk-move-copy-nav-disk-' + row.index"
							@click="handleSelect(row.storage)"
							@focusin="handleRowFocus(row.storage)"
						>
							<span
								class="disk-destination-picker-storage-sidebar__avatar --ui-context-content-light"
								:data-testid="'disk-move-copy-nav-disk-avatar-' + row.index"
								aria-hidden="true"
							>
								<span
									v-if="isPersonalStorage(row.storage)"
									class="disk-destination-picker-storage-sidebar__icon-avatar --personal"
								>
									<BIcon :name="personalIcon" :size="PERSONAL_ICON_SIZE"/>
								</span>
								<span
									v-else-if="hasLetterAvatar(row.storage)"
									class="disk-destination-picker-storage-sidebar__icon-avatar"
									:class="letterAvatarClass(row.storage)"
								>
									<Text3Xs
										accent
										class="disk-destination-picker-storage-sidebar__initials"
									>{{ storageInitials(row.storage) }}</Text3Xs>
								</span>
								<Avatar
									v-else
									:key="avatarKey(row.storage)"
									:type="avatarType(row.storage)"
									:options="avatarOptions(row.storage)"
								/>
							</span>
							<TextSm
								class="disk-destination-picker-storage-sidebar__name"
								wrap="truncate"
								:data-testid="'disk-move-copy-nav-disk-name-' + row.index"
							>{{ row.storage.name }}</TextSm>
							<BIcon
								v-if="isRestricted(row.storage)"
								class="disk-destination-picker-storage-sidebar__lock"
								:data-testid="'disk-move-copy-nav-disk-lock-' + row.index"
								:name="lockIcon"
								:size="LOCK_ICON_SIZE"
								color="var(--ui-color-base-4)"
								role="img"
								:aria-label="loc('DISK_DESTINATION_PICKER_STORAGE_RESTRICTED')"
							/>
						</button>
					</div>
				</div>
			</div>
		</div>
	`,
});
