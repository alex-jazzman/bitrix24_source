import { Extension, Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { BIcon, Outline, Solid } from 'ui.icon-set.api.vue';
import { defineComponent, h, type VNode } from 'ui.vue3';
import { Avatar } from 'ui.vue3.components.avatar';
import { Text3Xs, TextSm, TextXs } from 'ui.system.typography.vue';

import { CLOUD_STAGE, SourceGroupId, StageType, StorageType } from '../../const/picker';
import { type SourceGroupIdValue } from '../../const/types';
import { retrySources } from '../../feature/load-initial-stage/load-initial-stage';
import { openCloudService } from '../../feature/open-cloud/open-cloud';
import { loadMoreSources } from '../../feature/source-list/source-list';
import { switchSource } from '../../feature/switch-source/switch-source';
import { switchToRecent } from '../../feature/switch-to-recent/switch-to-recent';
import { type CloudService } from '../../infrastructure/service/cloud/cloud';
import {
	focusCompositeItem,
	resolveCompositeNavigationIndex,
	resolveFallbackId,
	scrollOffsetForEntry,
	type CompositeNavigationKey,
} from '../../lib/composite-navigation/composite-navigation';
import { DEFAULT_METRICS, readMetrics, type PickerMetrics } from '../../lib/metrics/metrics';
import { resolveAvatarInitials, resolveAvatarTint } from '../../lib/source-avatar/source-avatar';
import { useCloudStore } from '../../model/cloud/cloud';
import { useSessionStore } from '../../model/session/session';
import { useSourceStore } from '../../model/source/source';
import {
	type PickerSource,
	type SourceGroups,
	type SourceGroupState,
	type SourceSearchState,
} from '../../model/source/types';
import { ConnectCloud, holdsMenuFocus } from '../connect-cloud/connect-cloud';
import { SourceRowSkeleton } from '../source-row-skeleton/source-row-skeleton';
import { SourceSearch } from '../source-search/source-search';

import './source-sidebar.css';

const FILES_TERMINOLOGY_CODES = new Set([
	'DISK_PICKER_SOURCE_GROUP_COMPANY',
	'DISK_PICKER_SOURCE_GROUP_GROUPS',
	'DISK_PICKER_SOURCE_GROUP_COLLABS',
	'DISK_PICKER_SOURCE_GROUP_GROUPS_SHORT',
	'DISK_PICKER_SOURCE_GROUP_COLLABS_SHORT',
]);

// Row and group advances are not declared here: they are read off the layout at mount, from the
// same custom properties the stylesheet lays the rows out with (see lib/metrics).
const SOURCE_VIEWPORT_HEIGHT = 640;
const SOURCE_OVERSCAN = 200;
const SOURCE_SKELETON_WIDTHS = Object.freeze([126, 110, 122]);
const MORE_SKELETON_WIDTH = 110;
// A failed "More" takes two rows: the message and its Retry.
const MORE_ERROR_ROWS = 2;
// Retry closes the axis: it is rendered below every row, the external drives included.
const RETRY_KEY = 'retry';
const CLOUD_KEY_PREFIX = 'cloud-';
// Not under the prefix above: that one belongs to the rows of the drives.
const CONNECT_CLOUD_KEY = 'connect-cloud';
const MORE_KEY_PREFIX = 'more-';
const CLOUD_GROUP_TITLE_KEY = 'DISK_PICKER_SOURCE_GROUP_CLOUD';
const VERTICAL_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp'];

type SourceGroupDefinition = {
	id: SourceGroupIdValue,
	// Empty for personal disks: they stand outside groups.
	titleKey: string,
	// The collapsed rail shows the short title: the full one does not fit 56px.
	shortTitleKey: string,
	moreAriaKey: string,
};

const PERSONAL_GROUP: SourceGroupDefinition = Object.freeze({
	id: SourceGroupId.Personal as SourceGroupIdValue,
	titleKey: '',
	shortTitleKey: '',
	moreAriaKey: 'DISK_PICKER_SOURCE_MORE_PERSONAL_ARIA',
});

const COMPANY_GROUP: SourceGroupDefinition = Object.freeze({
	id: SourceGroupId.Common as SourceGroupIdValue,
	titleKey: 'DISK_PICKER_SOURCE_GROUP_COMPANY',
	shortTitleKey: 'DISK_PICKER_SOURCE_GROUP_COMPANY_SHORT',
	moreAriaKey: 'DISK_PICKER_SOURCE_MORE_COMPANY_ARIA',
});

// Disk groups after the external drives, in the order they are shown.
const LATER_GROUPS: readonly SourceGroupDefinition[] = Object.freeze([
	{
		id: SourceGroupId.Groups as SourceGroupIdValue,
		titleKey: 'DISK_PICKER_SOURCE_GROUP_GROUPS',
		shortTitleKey: 'DISK_PICKER_SOURCE_GROUP_GROUPS_SHORT',
		moreAriaKey: 'DISK_PICKER_SOURCE_MORE_GROUPS_ARIA',
	},
	{
		id: SourceGroupId.Collabs as SourceGroupIdValue,
		titleKey: 'DISK_PICKER_SOURCE_GROUP_COLLABS',
		shortTitleKey: 'DISK_PICKER_SOURCE_GROUP_COLLABS_SHORT',
		moreAriaKey: 'DISK_PICKER_SOURCE_MORE_COLLABS_ARIA',
	},
]);

const GROUP_DEFINITIONS: readonly SourceGroupDefinition[] = Object.freeze([
	PERSONAL_GROUP,
	COMPANY_GROUP,
	...LATER_GROUPS,
]);

type SourceAvatarOptions = {
	title: string,
	picPath?: string,
	size: number,
};

type SourceEntry = {
	key: string,
	type: 'group' | 'source' | 'cloud' | 'connect' | 'more',
	titleKey: string,
	// Empty when the collapsed rail shows no title for the group.
	shortTitleKey: string,
	// Full title of the group the entry belongs to; empty for personal disks.
	groupTitleKey: string,
	source: PickerSource | null,
	service: CloudService | null,
	// The disk group a "More" entry loads.
	group: SourceGroupIdValue | null,
	top: number,
	height: number,
};

// Rows of one group in the virtual window, or a single row outside groups (empty groupTitleKey).
type SourceBlock = {
	key: string,
	groupTitleKey: string,
	entries: SourceEntry[],
};

// The group wrapper is rendered around the rows of a group only, so personal disks and headings
// stay direct children of the scroller and the virtual geometry does not change.
const SourceGroupFrame = defineComponent({
	name: 'DiskPickerSourceGroupFrame',
	props: {
		label: {
			type: String,
			default: '',
		},
	},
	setup(props, { slots }): () => VNode | VNode[] | undefined
	{
		return () => {
			if (props.label === '')
			{
				return slots.default?.();
			}

			return h('div', {
				class: 'disk-picker-source-sidebar__group-sources',
				role: 'group',
				'aria-label': props.label,
			}, slots.default?.());
		};
	},
});

export function sourceWindow(entries: SourceEntry[], scrollTop: number): {
	entries: SourceEntry[],
	top: number,
	bottom: number,
}
{
	const firstOffset = Math.max(0, scrollTop - SOURCE_OVERSCAN);
	const lastOffset = scrollTop + SOURCE_VIEWPORT_HEIGHT + SOURCE_OVERSCAN;
	const first = entries.findIndex((entry) => entry.top + entry.height > firstOffset);
	const start = first < 0 ? entries.length : first;
	let end = start;
	while (end < entries.length && entries[end].top < lastOffset)
	{
		end += 1;
	}
	const totalHeight = entries.length === 0
		? 0
		: entries[entries.length - 1].top + entries[entries.length - 1].height;

	return {
		entries: entries.slice(start, end),
		top: entries[start]?.top ?? totalHeight,
		bottom: Math.max(0, totalHeight - (entries[end - 1]?.top ?? 0) - (entries[end - 1]?.height ?? 0)),
	};
}

// Sources are grouped by storage type: personal, company, group and project, and collab. Each group
// shows the disks loaded so far and a "More" for the rest; a disk search replaces the overview.
export const SourceSidebar = defineComponent({
	name: 'DiskPickerSourceSidebar',
	components: {
		Avatar,
		BIcon,
		ConnectCloud,
		Text3Xs,
		TextSm,
		TextXs,
		SourceRowSkeleton,
		SourceGroupFrame,
		SourceSearch,
	},
	setup(): Object
	{
		return {
			recentIcon: Solid.CLOCK,
			personalIcon: Solid.STORAGE,
			cloudIcon: Solid.CLOUD,
			moreIcon: Outline.MORE_M,
			moreSkeletonWidth: MORE_SKELETON_WIDTH,
		};
	},
	data(): {
		focusedSourceKey: string | null,
		scrollTop: number,
		pendingScrollTop: number,
		scrollFrame: number | null,
		metrics: PickerMetrics,
		}
	{
		return {
			focusedSourceKey: null,
			scrollTop: 0,
			pendingScrollTop: 0,
			scrollFrame: null,
			metrics: { ...DEFAULT_METRICS },
		};
	},
	mounted(): void
	{
		this.metrics = readMetrics(this.$el as Element);
	},
	computed: {
		isRecentActive(): boolean
		{
			return useSessionStore().stageType === StageType.Recent;
		},
		searchState(): SourceSearchState | null
		{
			return useSourceStore().search;
		},
		// A disk search is shown instead of the overview; Recent is not a search result.
		searching(): boolean
		{
			return this.searchState !== null;
		},
		searchLoading(): boolean
		{
			return this.searchState?.loading === true;
		},
		searchFailed(): boolean
		{
			return Boolean(this.searchState?.error);
		},
		searchEmpty(): boolean
		{
			return this.searching && !this.searchLoading && !this.searchFailed && useSourceStore().searchCount === 0;
		},
		groupStates(): SourceGroups
		{
			return this.searchState?.groups ?? useSourceStore().overview;
		},
		error(): string | null
		{
			return useSourceStore().sourcesError;
		},
		loading(): boolean
		{
			return useSourceStore().sourcesLoading;
		},
		skeletonWidths(): readonly number[]
		{
			return SOURCE_SKELETON_WIDTHS;
		},
		sourceCount(): number
		{
			return GROUP_DEFINITIONS.reduce((count, group) => count + this.groupStates[group.id].sources.length, 0);
		},
		activeStorageId(): number | null
		{
			return useSessionStore().storageId;
		},
		sourceEntries(): SourceEntry[]
		{
			const entries: SourceEntry[] = [];
			if (this.searchFailed)
			{
				return entries;
			}

			let top = 0;
			const push = (entry: Omit<SourceEntry, 'top'>): void => {
				entries.push({ ...entry, top });
				top += entry.height;
			};

			const addHeading = (titleKey: string, shortTitleKey: string): void => {
				push({
					key: `group-${titleKey}`,
					type: 'group',
					titleKey,
					shortTitleKey,
					groupTitleKey: titleKey,
					source: null,
					service: null,
					group: null,
					height: this.metrics.sourceGroup,
				});
			};

			const addGroup = (definition: SourceGroupDefinition): void => {
				const state: SourceGroupState = this.groupStates[definition.id];
				if (state.sources.length === 0)
				{
					return;
				}

				if (definition.titleKey !== '')
				{
					addHeading(definition.titleKey, definition.shortTitleKey);
				}
				state.sources.forEach((source) => push({
					key: `source-${source.storageId}`,
					type: 'source',
					titleKey: '',
					shortTitleKey: '',
					groupTitleKey: definition.titleKey,
					source,
					service: null,
					group: definition.id,
					height: this.metrics.sourceRow,
				}));
				if (state.hasMore || state.loadingMore || state.error !== null)
				{
					push({
						key: `${MORE_KEY_PREFIX}${definition.id}`,
						type: 'more',
						titleKey: definition.moreAriaKey,
						shortTitleKey: '',
						groupTitleKey: definition.titleKey,
						source: null,
						service: null,
						group: definition.id,
						height: this.metrics.sourceRow * (state.error === null ? 1 : MORE_ERROR_ROWS),
					});
				}
			};

			// The external drives follow the company disks. Without any disk loaded the group is
			// rendered outside the list, under the skeleton or the error of the catalogue.
			const addCloud = (): void => {
				if (!this.cloudGroupShown)
				{
					return;
				}

				addHeading(CLOUD_GROUP_TITLE_KEY, '');
				this.cloudServices.forEach((service) => push({
					key: `${CLOUD_KEY_PREFIX}${service.serviceId}`,
					type: 'cloud',
					titleKey: '',
					shortTitleKey: '',
					groupTitleKey: CLOUD_GROUP_TITLE_KEY,
					source: null,
					service,
					group: null,
					height: this.metrics.sourceRow,
				}));
				if (this.connectButtonShown)
				{
					push({
						key: CONNECT_CLOUD_KEY,
						type: 'connect',
						titleKey: '',
						shortTitleKey: '',
						groupTitleKey: CLOUD_GROUP_TITLE_KEY,
						source: null,
						service: null,
						group: null,
						height: this.metrics.sourceRow,
					});
				}
			};
			addGroup(PERSONAL_GROUP);
			addGroup(COMPANY_GROUP);
			addCloud();
			LATER_GROUPS.forEach((definition) => addGroup(definition));

			return entries;
		},
		initialLoading(): boolean
		{
			if (this.searching)
			{
				return this.searchLoading && this.sourceCount === 0 && this.cloudServices.length === 0;
			}

			return this.loading && this.sourceCount === 0;
		},
		showSourcesError(): boolean
		{
			return !this.searching && !this.initialLoading && Boolean(this.error);
		},
		// The virtual list is not rendered while the catalogue is first loading or has failed,
		// so the external drives already known are rendered after the skeleton or before the error.
		cloudOutsideList(): boolean
		{
			return !this.searching && this.cloudGroupShown && (this.initialLoading || this.showSourcesError);
		},
		listShown(): boolean
		{
			return !this.initialLoading && !this.showSourcesError && !this.searchFailed && !this.searchEmpty;
		},
		visibleSourceEntries(): ReturnType<typeof sourceWindow>
		{
			return sourceWindow(this.sourceEntries, Math.max(0, this.scrollTop - this.listOffset()));
		},
		sourceBlocks(): SourceBlock[]
		{
			const blocks: SourceBlock[] = [];
			this.visibleSourceEntries.entries.forEach((entry) => {
				if (entry.type === 'group' || entry.groupTitleKey === '')
				{
					blocks.push({ key: entry.key, groupTitleKey: '', entries: [entry] });

					return;
				}

				const last = blocks[blocks.length - 1];
				if (last && last.groupTitleKey === entry.groupTitleKey)
				{
					last.entries.push(entry);

					return;
				}

				blocks.push({
					key: `group-sources-${entry.groupTitleKey}`,
					groupTitleKey: entry.groupTitleKey,
					entries: [entry],
				});
			});

			return blocks;
		},
		// Headings whose group has rows in the window: the wrapper carries the name, the heading is hidden.
		namedGroupTitleKeys(): Set<string>
		{
			return new Set(this.sourceBlocks
				.filter((block) => block.groupTitleKey !== '')
				.map((block) => block.groupTitleKey));
		},
		// External drives in the order the server gave them, or those the disk search found;
		// the group is not shown without any.
		cloudServices(): CloudService[]
		{
			return this.searchState?.cloudServices ?? useCloudStore().services;
		},
		connectServices(): CloudService[]
		{
			return useCloudStore().connectServices;
		},
		// In the overview the group also holds the button that connects a drive; the search
		// only lists the drives it found.
		cloudGroupShown(): boolean
		{
			return this.cloudServices.length > 0 || this.connectButtonShown;
		},
		connectButtonShown(): boolean
		{
			return !this.searching && this.connectServices.length > 0;
		},
		connectKey(): string
		{
			return CONNECT_CLOUD_KEY;
		},
		activeCloudServiceId(): string | null
		{
			if (useSessionStore().stageType !== CLOUD_STAGE)
			{
				return null;
			}

			return useCloudStore().active?.serviceId ?? null;
		},
		sourceNavigationKeys(): string[]
		{
			const keys = this.searching ? [] : ['recent'];
			keys.push(...this.sourceEntries
				.filter((entry) => entry.type !== 'group')
				.map((entry) => entry.key));
			if (this.showSourcesError || this.searchFailed)
			{
				keys.push(RETRY_KEY);
			}

			return keys;
		},
		sourceFocusKey(): string
		{
			if (this.focusedSourceKey && this.sourceNavigationKeys.includes(this.focusedSourceKey))
			{
				return this.focusedSourceKey;
			}

			let activeKey = this.activeStorageId === null ? 'recent' : `source-${this.activeStorageId}`;
			if (this.activeCloudServiceId !== null)
			{
				activeKey = `${CLOUD_KEY_PREFIX}${this.activeCloudServiceId}`;
			}

			if (this.sourceNavigationKeys.includes(activeKey))
			{
				return activeKey;
			}

			return this.searching ? (this.sourceNavigationKeys[0] ?? '') : 'recent';
		},
	},
	watch: {
		sourceCount(): void
		{
			this.$nextTick(() => this.revealActiveSource());
		},
		activeStorageId(): void
		{
			this.$nextTick(() => this.revealActiveSource());
		},
		activeCloudServiceId(): void
		{
			this.$nextTick(() => this.revealActiveSource());
		},
		// A drive connected while it is open joins the list only now.
		cloudServices(): void
		{
			this.$nextTick(() => this.revealActiveSource());
		},
		// One announcement per answer of the disk search: typing in between is not announced.
		searchLoading(loading: boolean, wasLoading: boolean): void
		{
			if (wasLoading && !loading)
			{
				this.announceSearch();
			}
		},
		// ALG-01 when the focused row leaves the axis, e.g. Retry after a load succeeded.
		sourceNavigationKeys(keys: string[], previousKeys: string[]): void
		{
			const focusedKey = this.focusedSourceKey;
			if (focusedKey === null || keys.includes(focusedKey))
			{
				return;
			}

			const root = this.$el as HTMLElement | undefined;
			const active = document.activeElement;
			if (!root || !(active === document.body || this.listContains(active)))
			{
				return;
			}

			const fallbackKey = resolveFallbackId(keys, null, previousKeys.indexOf(focusedKey));
			if (fallbackKey !== null)
			{
				this.$nextTick(() => this.moveFocusTo(fallbackKey as string));
			}
		},
		// The focused drive of the group outside the list is re-created in the virtual list: the focus follows it.
		// A drive that left the axis is handled by the watcher above.
		cloudOutsideList(outside: boolean, wasOutside: boolean): void
		{
			this.$nextTick(() => this.revealActiveSource());
			const focusedKey = this.focusedSourceKey;
			if (outside || !wasOutside || focusedKey === null
				|| !(focusedKey.startsWith(CLOUD_KEY_PREFIX) || focusedKey === CONNECT_CLOUD_KEY)
				|| !this.sourceNavigationKeys.includes(focusedKey))
			{
				return;
			}

			const root = this.$el as HTMLElement | undefined;
			const active = document.activeElement as HTMLElement | null;
			const focusedRow = active?.closest<HTMLElement>('[data-composite-id]') ?? null;
			const onFocusedRow = Boolean(root?.contains(active)) && focusedRow?.dataset.compositeId === focusedKey;
			// The menu of the outgoing button goes with it, so the focus it holds belongs to the button.
			const connectButton = focusedKey === CONNECT_CLOUD_KEY
				? root?.querySelector<HTMLElement>(`[data-composite-id="${CONNECT_CLOUD_KEY}"]`) ?? null
				: null;
			const inConnectMenu = connectButton !== null && holdsMenuFocus(connectButton);
			if (!root || !(active === document.body || onFocusedRow || inConnectMenu))
			{
				return;
			}

			this.$nextTick(() => this.moveFocusTo(focusedKey));
		},
	},
	methods: {
		loc(messageCode: string): string
		{
			const settings = Extension.getSettings('disk.disk-picker.internal');
			const filesTitle = settings.get('filesTerminologyEnabled', false)
				&& FILES_TERMINOLOGY_CODES.has(messageCode)
				? Loc.getMessage(`${messageCode}_FILES`)
				: null;

			return filesTitle ?? Loc.getMessage(messageCode) ?? '';
		},
		// The list starts under Recent, which the disk search hides.
		listOffset(): number
		{
			const metrics = this.metrics ?? DEFAULT_METRICS;

			return this.searching === true ? 0 : metrics.sourceRow;
		},
		listContains(element: Element | null): boolean
		{
			const scroll = this.$refs.sourceScroll as HTMLElement | undefined;

			return Boolean(scroll && element && scroll.contains(element));
		},
		avatarType(source: PickerSource): string
		{
			return source.storageType === StorageType.Collab ? 'hexagon-guest' : 'round';
		},
		avatarKey(source: PickerSource): string
		{
			return `${source.storageId}:${this.avatarType(source)}:${source.avatarUrl ?? ''}`;
		},
		avatarOptions(source: PickerSource): SourceAvatarOptions
		{
			return {
				title: source.title,
				picPath: source.avatarUrl ?? undefined,
				// Mirrors --ui-size-2xl used by the avatar box in source-sidebar.css:
				// the component takes a number, so both places move together.
				size: 28,
			};
		},
		isPersonalSource(source: PickerSource): boolean
		{
			return source.storageType === StorageType.User;
		},
		// A collab keeps the design-system avatar: its green hexagon carries the meaning
		// of the storage type, and a storage with a picture of its own shows the picture.
		hasLetterAvatar(source: PickerSource): boolean
		{
			return source.avatarUrl === null && source.storageType !== StorageType.Collab;
		},
		letterAvatarClass(source: PickerSource): string
		{
			return `--tint-${resolveAvatarTint(source.storageId)}`;
		},
		sourceInitials(source: PickerSource): string
		{
			return resolveAvatarInitials(source.title);
		},
		isActive(source: PickerSource): boolean
		{
			return useSessionStore().storageId === source.storageId;
		},
		// One current mark at most: Recent wins while the recent feed is shown.
		isCurrent(source: PickerSource): boolean
		{
			return !this.isRecentActive && this.isActive(source);
		},
		handleSelect(source: PickerSource): void
		{
			void switchSource(source, useSessionStore().callbacks);
		},
		cloudKey(service: CloudService): string
		{
			return `${CLOUD_KEY_PREFIX}${service.serviceId}`;
		},
		// A drive keeps its tint in the search: the position is taken from all the drives.
		cloudTintClass(service: CloudService): string
		{
			const all = useCloudStore().services;
			const index = all.findIndex((entry) => entry.serviceId === service.serviceId);

			return `--tint-${resolveAvatarTint((index < 0 ? this.cloudServices.indexOf(service) : index) + 1)}`;
		},
		isCloudCurrent(service: CloudService): boolean
		{
			return this.activeCloudServiceId === service.serviceId;
		},
		handleSelectCloud(service: CloudService): void
		{
			void openCloudService(service.serviceId);
		},
		handleSelectRecent(): void
		{
			void switchToRecent(useSessionStore().callbacks);
		},
		moreState(entry: SourceEntry): SourceGroupState
		{
			return this.groupStates[entry.group as SourceGroupIdValue];
		},
		moreTestId(entry: SourceEntry): string
		{
			return `universal-disk-picker-source-more-${entry.group}`;
		},
		// "More" of one group; once loaded, the focus goes to the first new disk, or stays on
		// "More" (or the last disk of the group) when nothing came.
		async handleMore(group: SourceGroupIdValue): Promise<void>
		{
			if (this.groupStates[group].loadingMore)
			{
				return;
			}

			const before = this.groupStates[group].sources.length;
			const query = this.searchState?.query ?? null;
			const loading = loadMoreSources(group);
			// Retry of a failed "More" leaves with the error: the focus goes to the pending "More".
			const moreKey = `${MORE_KEY_PREFIX}${group}`;
			this.$nextTick(() => {
				if (document.activeElement === document.body && this.sourceNavigationKeys.includes(moreKey))
				{
					this.moveFocusTo(moreKey);
				}
			});
			await loading;
			if ((this.searchState?.query ?? null) !== query)
			{
				return;
			}

			if (this.groupStates[group].error !== null)
			{
				LiveAnnouncer.announce(this.loc('DISK_PICKER_SOURCE_LOAD_FAILED'), 'assertive');
			}

			this.focusAfterMore(group, before);
		},
		focusAfterMore(group: SourceGroupIdValue, before: number): void
		{
			const root = this.$el as HTMLElement | undefined;
			const active = document.activeElement;
			const moreKey = `${MORE_KEY_PREFIX}${group}`;
			const focusedRow = active?.closest<HTMLElement>('[data-composite-id]') ?? null;
			const onMore = Boolean(root?.contains(active)) && focusedRow?.dataset.compositeId === moreKey;
			// The focus moved on while the answer was on its way: it stays where the user put it.
			if (!root || !(active === null || active === document.body || onMore))
			{
				return;
			}

			const sources = this.groupStates[group].sources;
			let key = sources.length > before ? `source-${sources[before].storageId}` : moreKey;
			if (!this.sourceNavigationKeys.includes(key) && sources.length > 0)
			{
				key = `source-${sources[sources.length - 1].storageId}`;
			}

			if (this.sourceNavigationKeys.includes(key))
			{
				this.moveFocusTo(key);
			}
		},
		announceSearch(): void
		{
			const search = useSourceStore().search;
			if (search === null)
			{
				return;
			}

			if (search.error !== null)
			{
				LiveAnnouncer.announce(this.loc('DISK_PICKER_SOURCE_SEARCH_FAILED'), 'assertive');

				return;
			}

			const count = useSourceStore().searchCount;
			const text = count === 0
				? this.loc('DISK_PICKER_SOURCE_SEARCH_EMPTY')
				: Loc.getMessagePlural('DISK_PICKER_SOURCE_SEARCH_COUNT_ARIA', count, { '#COUNT#': String(count) });
			if (text)
			{
				LiveAnnouncer.announce(text);
			}
		},
		handleScroll(event: Event): void
		{
			this.pendingScrollTop = (event.target as HTMLElement).scrollTop;
			if (this.scrollFrame !== null)
			{
				return;
			}

			this.scrollFrame = requestAnimationFrame(() => {
				this.scrollTop = this.pendingScrollTop;
				this.scrollFrame = null;
			});
		},
		handleCompositeFocus(event: FocusEvent): void
		{
			const target = (event.target as HTMLElement).closest<HTMLElement>('[data-composite-id]');
			if (target)
			{
				this.focusedSourceKey = target.dataset.compositeId ?? null;
			}
		},
		handleCompositeKeydown(event: KeyboardEvent): void
		{
			if (!VERTICAL_KEYS.includes(event.key))
			{
				return;
			}

			const target = (event.target as HTMLElement).closest<HTMLElement>('[data-composite-id]');
			const currentKey = target?.dataset.compositeId ?? '';
			const currentIndex = this.sourceNavigationKeys.indexOf(currentKey);
			if (currentIndex < 0)
			{
				return;
			}

			event.preventDefault();
			// The field stands above the list: ArrowUp from the first row goes back to it.
			if (event.key === 'ArrowUp' && currentIndex === 0 && this.isSearchVisible() && this.focusSearch())
			{
				return;
			}

			const scroll = this.$refs.sourceScroll as HTMLElement;
			const metrics = this.metrics ?? DEFAULT_METRICS;
			const pageSize = Math.max(1, Math.floor((scroll.clientHeight || SOURCE_VIEWPORT_HEIGHT) / metrics.sourceRow));
			const nextIndex = resolveCompositeNavigationIndex(
				currentIndex,
				this.sourceNavigationKeys.length,
				event.key as CompositeNavigationKey,
				pageSize,
			);
			this.moveFocusTo(this.sourceNavigationKeys[nextIndex]);
		},
		// Tab from the field goes on to the roving row of the list, even one out of the virtual window.
		handleSearchKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Tab' || event.shiftKey || !this.focusList())
			{
				return;
			}

			event.preventDefault();
		},
		searchFieldElement(): HTMLElement | null
		{
			const root = this.$el as HTMLElement | undefined;

			return root?.querySelector<HTMLElement>('.disk-picker-source-search') ?? null;
		},
		// The field is hidden on the collapsed rail.
		isSearchVisible(): boolean
		{
			const field = this.searchFieldElement();

			return field !== null && field.getClientRects().length > 0;
		},
		focusSearch(): boolean
		{
			const search = this.$refs.search as { focus?: () => boolean } | undefined;

			return search?.focus?.() === true;
		},
		focusList(): boolean
		{
			if (!this.$refs.sourceScroll || this.sourceNavigationKeys.length === 0)
			{
				return false;
			}

			this.moveFocusTo(this.sourceFocusKey);

			return true;
		},
		// Entry point of the storage group for Tab: the search field forward, the roving row backward.
		focusEntry(direction: 1 | -1 = 1): boolean
		{
			if (direction > 0 && this.isSearchVisible() && this.focusSearch())
			{
				return true;
			}

			if (this.focusList())
			{
				return true;
			}

			return this.isSearchVisible() && this.focusSearch();
		},
		// Native Tab still has a stop inside the group: the list after the field, or the field before the list.
		isAwayFromEdge(active: Element | null, backwards: boolean): boolean
		{
			const root = this.$el as HTMLElement | undefined;
			if (!root || !(active instanceof Element) || !root.contains(active))
			{
				return false;
			}

			if (this.searchFieldElement()?.contains(active))
			{
				return !backwards && this.sourceNavigationKeys.length > 0;
			}

			return backwards && this.listContains(active) && this.isSearchVisible();
		},
		// Scrolls a row into the virtual window and focuses it once mounted.
		moveFocusTo(key: string): void
		{
			const scroll = this.$refs.sourceScroll as HTMLElement;
			const viewportHeight = scroll.clientHeight || SOURCE_VIEWPORT_HEIGHT;
			// A method may be called on a bare object in a test, where no data is set up.
			const metrics = this.metrics ?? DEFAULT_METRICS;
			const entry = this.sourceEntries.find((sourceEntry) => sourceEntry.key === key);
			const listOffset = this.listOffset?.() ?? metrics.sourceRow;
			const entryTop = key === 'recent' ? 0 : listOffset + (entry?.top ?? 0);
			const nextScrollTop = key === RETRY_KEY
				? Math.max(0, scroll.scrollHeight - viewportHeight)
				: scrollOffsetForEntry(entryTop, metrics.sourceRow, scroll.scrollTop, viewportHeight);
			this.focusedSourceKey = key;
			scroll.scrollTop = nextScrollTop;
			this.scrollTop = nextScrollTop;
			this.pendingScrollTop = nextScrollTop;
			this.$nextTick(() => focusCompositeItem(scroll, key));
		},
		handleRetrySources(): void
		{
			void retrySources();
		},
		// Retry of the disk search leaves with its error block: the focus waits in the field,
		// or, on the rail without the field, goes to the list once the answer is in.
		async handleRetrySearch(): Promise<void>
		{
			const inField = this.isSearchVisible() && this.focusSearch();
			await retrySources();
			const active = document.activeElement;
			if (!inField && (active === null || active === document.body))
			{
				this.focusList();
			}
		},
		revealActiveSource(): void
		{
			// A method may be called on a bare object in a test, where the computed is not set up.
			const cloudServiceId = this.activeCloudServiceId ?? null;
			const storageId = useSessionStore().storageId;
			if (cloudServiceId === null && storageId === null)
			{
				return;
			}

			const active = cloudServiceId === null
				? this.sourceEntries.find((entry) => entry.source?.storageId === storageId)
				: this.sourceEntries.find((entry) => entry.key === `${CLOUD_KEY_PREFIX}${cloudServiceId}`);
			const scroll = this.$refs.sourceScroll as HTMLElement | undefined;
			// Outside the virtual list the group stands after the skeleton or before the error,
			// and the offsets do not apply.
			if (!active || !scroll || this.cloudOutsideList)
			{
				return;
			}

			const metrics = this.metrics ?? DEFAULT_METRICS;
			const activeTop = (this.listOffset?.() ?? metrics.sourceRow) + active.top;
			if (activeTop < scroll.scrollTop || activeTop + active.height > scroll.scrollTop + scroll.clientHeight)
			{
				let nextScrollTop = activeTop - metrics.sourceGroup;
				if (cloudServiceId !== null)
				{
					// The drive is shown under its heading when both fit, otherwise the row alone.
					const heading = this.sourceEntries.find((entry) => entry.key === `group-${CLOUD_GROUP_TITLE_KEY}`);
					const headingTop = activeTop - active.top + (heading?.top ?? active.top);
					const bothFit = activeTop + active.height - headingTop <= scroll.clientHeight;
					nextScrollTop = bothFit ? headingTop : activeTop;
				}
				scroll.scrollTop = Math.max(0, nextScrollTop);
				this.scrollTop = scroll.scrollTop;
				this.pendingScrollTop = scroll.scrollTop;
			}
		},
	},
	beforeUnmount(): void
	{
		if (this.scrollFrame !== null)
		{
			cancelAnimationFrame(this.scrollFrame);
			this.scrollFrame = null;
		}
	},
	template: `
		<div
			class="disk-picker-source-sidebar"
			data-disk-picker-group="storage"
			data-testid="universal-disk-picker-sidebar"
		>
			<SourceSearch
				ref="search"
				@navigateDown="focusList"
				@keydown="handleSearchKeydown"
			/>
			<div
				ref="sourceScroll"
				class="disk-picker-source-sidebar__scroll"
				@focusin="handleCompositeFocus"
				@keydown="handleCompositeKeydown"
				@scroll.passive="handleScroll"
			>
				<button
					v-if="!searching"
					type="button"
					class="disk-picker-source-sidebar__item --recent"
					:class="{ '--active': isRecentActive }"
					:title="loc('DISK_PICKER_SOURCE_RECENT')"
					:aria-current="isRecentActive ? 'true' : null"
					:tabindex="sourceFocusKey === 'recent' ? 0 : -1"
					data-composite-id="recent"
					data-testid="universal-disk-picker-source-recent"
					@click="handleSelectRecent"
				>
					<span
						class="disk-picker-source-sidebar__icon-avatar --recent --ui-context-content-light"
						aria-hidden="true"
					>
						<BIcon :name="recentIcon" :size="20"/>
					</span>
					<TextSm class="disk-picker-source-sidebar__name">{{ loc('DISK_PICKER_SOURCE_RECENT') }}</TextSm>
				</button>
				<div
					v-if="initialLoading"
					class="disk-picker-source-sidebar__skeleton"
					data-testid="universal-disk-picker-source-skeleton"
				>
					<SourceRowSkeleton
						v-for="(width, index) in skeletonWidths"
						:key="index"
						:width="width"
					/>
				</div>
				<template v-if="cloudOutsideList">
					<TextXs
						class="disk-picker-source-sidebar__group-title"
						aria-hidden="true"
					><span class="disk-picker-source-sidebar__group-title-full">{{
						loc('DISK_PICKER_SOURCE_GROUP_CLOUD')
					}}</span></TextXs>
					<SourceGroupFrame :label="loc('DISK_PICKER_SOURCE_GROUP_CLOUD')">
						<button
							v-for="service in cloudServices"
							:key="cloudKey(service)"
							type="button"
							class="disk-picker-source-sidebar__item"
							:class="{ '--active': isCloudCurrent(service) }"
							:title="service.title"
							:aria-current="isCloudCurrent(service) ? 'true' : null"
							:tabindex="sourceFocusKey === cloudKey(service) ? 0 : -1"
							:data-composite-id="cloudKey(service)"
							:data-testid="'universal-disk-picker-cloud-source-' + service.serviceId"
							@click="handleSelectCloud(service)"
						>
							<span
								class="disk-picker-source-sidebar__avatar --ui-context-content-light"
								aria-hidden="true"
							>
								<span
									class="disk-picker-source-sidebar__icon-avatar"
									:class="cloudTintClass(service)"
								>
									<BIcon :name="cloudIcon" :size="20"/>
								</span>
							</span>
							<TextSm class="disk-picker-source-sidebar__name">{{ service.title }}</TextSm>
						</button>
						<ConnectCloud
							v-if="connectButtonShown"
							:tabindex="sourceFocusKey === connectKey ? 0 : -1"
							:composite-id="connectKey"
						/>
					</SourceGroupFrame>
				</template>
				<div v-if="showSourcesError" class="disk-picker-source-sidebar__error">
					<TextXs>{{ loc('DISK_PICKER_SOURCE_LOAD_FAILED') }}</TextXs>
					<button
						type="button"
						class="disk-picker-source-sidebar__retry"
						:disabled="loading"
						:tabindex="sourceFocusKey === 'retry' ? 0 : -1"
						data-composite-id="retry"
						data-testid="universal-disk-picker-sources-retry"
						@click="handleRetrySources"
					>
						<TextXs>{{ loc('DISK_PICKER_RETRY') }}</TextXs>
					</button>
				</div>
				<div
					v-else-if="searchFailed"
					class="disk-picker-source-sidebar__error"
					data-testid="universal-disk-picker-source-search-error"
				>
					<TextXs>{{ loc('DISK_PICKER_SOURCE_SEARCH_FAILED') }}</TextXs>
					<button
						type="button"
						class="disk-picker-source-sidebar__retry"
						:disabled="searchLoading"
						:tabindex="sourceFocusKey === 'retry' ? 0 : -1"
						data-composite-id="retry"
						data-testid="universal-disk-picker-source-search-retry"
						@click="handleRetrySearch"
					>
						<TextXs>{{ loc('DISK_PICKER_RETRY') }}</TextXs>
					</button>
				</div>
				<div
					v-else-if="searchEmpty"
					class="disk-picker-source-sidebar__empty"
					data-testid="universal-disk-picker-source-search-empty"
				>
					<TextXs>{{ loc('DISK_PICKER_SOURCE_SEARCH_EMPTY') }}</TextXs>
				</div>
				<template v-else-if="listShown">
					<div
						class="disk-picker-source-sidebar__spacer"
						:style="{ height: visibleSourceEntries.top + 'px' }"
						aria-hidden="true"
					></div>
					<SourceGroupFrame
						v-for="block in sourceBlocks"
						:key="block.key"
						:label="block.groupTitleKey === '' ? '' : loc(block.groupTitleKey)"
					><template v-for="entry in block.entries" :key="entry.key">
						<TextXs
							v-if="entry.type === 'group'"
							class="disk-picker-source-sidebar__group-title"
							:aria-hidden="namedGroupTitleKeys.has(entry.titleKey) ? 'true' : null"
						><span class="disk-picker-source-sidebar__group-title-full">{{ loc(entry.titleKey) }}</span><span
							v-if="entry.shortTitleKey !== ''"
							class="disk-picker-source-sidebar__group-title-short"
						>{{ loc(entry.shortTitleKey) }}</span></TextXs>
						<div
							v-else-if="entry.type === 'more' && moreState(entry).error"
							class="disk-picker-source-sidebar__error --more"
						>
							<TextXs>{{ loc('DISK_PICKER_SOURCE_LOAD_FAILED') }}</TextXs>
							<button
								type="button"
								class="disk-picker-source-sidebar__retry"
								:tabindex="sourceFocusKey === entry.key ? 0 : -1"
								:data-composite-id="entry.key"
								:data-testid="moreTestId(entry) + '-retry'"
								@click="handleMore(entry.group)"
							>
								<TextXs>{{ loc('DISK_PICKER_RETRY') }}</TextXs>
							</button>
						</div>
						<div
							v-else-if="entry.type === 'more'"
							class="disk-picker-source-sidebar__more"
						>
							<button
								type="button"
								class="disk-picker-source-sidebar__item --more"
								:class="{ '--loading': moreState(entry).loadingMore }"
								:aria-label="loc(entry.titleKey)"
								:aria-busy="moreState(entry).loadingMore ? 'true' : null"
								:aria-disabled="moreState(entry).loadingMore ? 'true' : null"
								:title="loc(entry.titleKey)"
								:tabindex="sourceFocusKey === entry.key ? 0 : -1"
								:data-composite-id="entry.key"
								:data-testid="moreTestId(entry)"
								@click="handleMore(entry.group)"
							>
								<template v-if="!moreState(entry).loadingMore">
									<span class="disk-picker-source-sidebar__more-icon" aria-hidden="true">
										<BIcon :name="moreIcon" :size="20"/>
									</span>
									<TextSm class="disk-picker-source-sidebar__more-text">{{
										loc('DISK_PICKER_SOURCE_MORE')
									}}</TextSm>
								</template>
							</button>
							<SourceRowSkeleton
								v-if="moreState(entry).loadingMore"
								class="disk-picker-source-sidebar__more-skeleton"
								:width="moreSkeletonWidth"
								:data-testid="moreTestId(entry) + '-skeleton'"
							/>
						</div>
						<ConnectCloud
							v-else-if="entry.type === 'connect'"
							:tabindex="sourceFocusKey === entry.key ? 0 : -1"
							:composite-id="entry.key"
						/>
						<button
							v-else-if="entry.type === 'cloud'"
							type="button"
							class="disk-picker-source-sidebar__item"
							:class="{ '--active': isCloudCurrent(entry.service) }"
							:title="entry.service.title"
							:aria-current="isCloudCurrent(entry.service) ? 'true' : null"
							:tabindex="sourceFocusKey === entry.key ? 0 : -1"
							:data-composite-id="entry.key"
							:data-testid="'universal-disk-picker-cloud-source-' + entry.service.serviceId"
							@click="handleSelectCloud(entry.service)"
						>
							<span
								class="disk-picker-source-sidebar__avatar --ui-context-content-light"
								aria-hidden="true"
							>
								<span
									class="disk-picker-source-sidebar__icon-avatar"
									:class="cloudTintClass(entry.service)"
								>
									<BIcon :name="cloudIcon" :size="20"/>
								</span>
							</span>
							<TextSm class="disk-picker-source-sidebar__name">{{ entry.service.title }}</TextSm>
						</button>
						<button
							v-else
							type="button"
							class="disk-picker-source-sidebar__item"
							:class="{ '--active': isActive(entry.source) }"
							:title="entry.source.title"
							:aria-current="isCurrent(entry.source) ? 'true' : null"
							:tabindex="sourceFocusKey === entry.key ? 0 : -1"
							:data-composite-id="entry.key"
							:data-testid="'universal-disk-picker-source-' + entry.source.storageId"
							@click="handleSelect(entry.source)"
						>
							<span
								class="disk-picker-source-sidebar__avatar --ui-context-content-light"
								:data-testid="'universal-disk-picker-source-' + entry.source.storageId + '-avatar'"
								aria-hidden="true"
							>
								<span
									v-if="isPersonalSource(entry.source)"
									class="disk-picker-source-sidebar__icon-avatar --personal"
								>
									<BIcon :name="personalIcon" :size="20"/>
								</span>
								<span
									v-else-if="hasLetterAvatar(entry.source)"
									class="disk-picker-source-sidebar__icon-avatar"
									:class="letterAvatarClass(entry.source)"
								>
									<Text3Xs
										accent
										class="disk-picker-source-sidebar__initials"
									>{{ sourceInitials(entry.source) }}</Text3Xs>
								</span>
								<Avatar
									v-else
									:key="avatarKey(entry.source)"
									:type="avatarType(entry.source)"
									:options="avatarOptions(entry.source)"
								/>
							</span>
							<TextSm class="disk-picker-source-sidebar__name">{{ entry.source.title }}</TextSm>
						</button>
					</template></SourceGroupFrame>
					<div
						class="disk-picker-source-sidebar__spacer"
						:style="{ height: visibleSourceEntries.bottom + 'px' }"
						aria-hidden="true"
					></div>
				</template>
			</div>
		</div>
	`,
});
