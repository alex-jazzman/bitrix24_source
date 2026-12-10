import { Loc } from 'main.core';
import 'main.polyfill.intersectionobserver';
import { BIcon, Solid } from 'ui.icon-set.api.vue';
import { defineComponent, h, type VNode } from 'ui.vue3';
import { Avatar } from 'ui.vue3.components.avatar';
import { Text3Xs, TextSm, TextXs } from 'ui.system.typography.vue';

import { CLOUD_STAGE, StageType, StorageType } from '../../const/picker';
import { retrySources } from '../../feature/load-initial-stage/load-initial-stage';
import { loadNextSourcePage, retrySourcePage } from '../../feature/load-source-page/load-source-page';
import { openCloudService } from '../../feature/open-cloud/open-cloud';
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
import { type PickerSource } from '../../model/source/types';
import { SourceRowSkeleton } from '../source-row-skeleton/source-row-skeleton';

import './source-sidebar.css';

// Row and group advances are not declared here: they are read off the layout at mount, from the
// same custom properties the stylesheet lays the rows out with (see lib/metrics).
const SOURCE_VIEWPORT_HEIGHT = 640;
const SOURCE_OVERSCAN = 200;
const SOURCE_PAGINATION_ROOT_MARGIN = '120px 0px';
const SOURCE_SKELETON_WIDTHS = Object.freeze([126, 110, 122]);
// Retry closes the axis: it is rendered below every row, the external drives included.
const RETRY_KEY = 'retry';
const CLOUD_KEY_PREFIX = 'cloud-';
const CLOUD_GROUP_TITLE_KEY = 'DISK_PICKER_SOURCE_GROUP_CLOUD';
const VERTICAL_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp'];

type SourceGroup = {
	titleKey: string,
	// The collapsed rail shows the short title: the full one does not fit 56px.
	shortTitleKey: string,
	sources: PickerSource[],
};

type SourceAvatarOptions = {
	title: string,
	picPath?: string,
	size: number,
};

type SourceEntry = {
	key: string,
	type: 'group' | 'source' | 'cloud',
	titleKey: string,
	// Empty when the collapsed rail shows no title for the group.
	shortTitleKey: string,
	// Full title of the group the entry belongs to; empty for personal disks.
	groupTitleKey: string,
	source: PickerSource | null,
	service: CloudService | null,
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

// Sources are grouped by storage type: personal, company, group and project, and collab.
export const SourceSidebar = defineComponent({
	name: 'DiskPickerSourceSidebar',
	components: {
		Avatar,
		BIcon,
		Text3Xs,
		TextSm,
		TextXs,
		SourceRowSkeleton,
		SourceGroupFrame,
	},
	setup(): Object
	{
		return { recentIcon: Solid.CLOCK, personalIcon: Solid.STORAGE, cloudIcon: Solid.CLOUD };
	},
	data(): {
		focusedSourceKey: string | null,
		scrollTop: number,
		pendingScrollTop: number,
		scrollFrame: number | null,
		sourcePaginationObserver: IntersectionObserver | null,
		metrics: PickerMetrics,
		}
	{
		return {
			focusedSourceKey: null,
			scrollTop: 0,
			pendingScrollTop: 0,
			scrollFrame: null,
			sourcePaginationObserver: null,
			metrics: { ...DEFAULT_METRICS },
		};
	},
	mounted(): void
	{
		this.metrics = readMetrics(this.$el as Element);
		this.sourcePaginationObserver = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting))
				{
					void loadNextSourcePage();
				}
			},
			{
				root: this.$refs.sourceScroll as HTMLElement,
				rootMargin: SOURCE_PAGINATION_ROOT_MARGIN,
			},
		);
		this.observeSourceSentinel();
	},
	computed: {
		isRecentActive(): boolean
		{
			return useSessionStore().stageType === StageType.Recent;
		},
		error(): string | null
		{
			return useSourceStore().sourcesError;
		},
		loading(): boolean
		{
			return useSourceStore().sourcesLoading;
		},
		loadingMore(): boolean
		{
			return useSourceStore().sourcesLoadingMore;
		},
		pageError(): string | null
		{
			return useSourceStore().sourcesPageError;
		},
		hasMore(): boolean
		{
			return useSourceStore().sourcesHasMore;
		},
		skeletonWidths(): readonly number[]
		{
			return SOURCE_SKELETON_WIDTHS;
		},
		sourceCount(): number
		{
			return useSourceStore().sources.length;
		},
		activeStorageId(): number | null
		{
			return useSessionStore().storageId;
		},
		personal(): PickerSource[]
		{
			return useSourceStore().sources.filter((source) => source.storageType === StorageType.User);
		},
		groups(): SourceGroup[]
		{
			const sources = useSourceStore().sources;

			return [
				{
					titleKey: 'DISK_PICKER_SOURCE_GROUP_COMPANY',
					shortTitleKey: 'DISK_PICKER_SOURCE_GROUP_COMPANY_SHORT',
					sources: sources.filter((source) => source.storageType === StorageType.Common),
				},
				{
					titleKey: 'DISK_PICKER_SOURCE_GROUP_GROUPS',
					shortTitleKey: 'DISK_PICKER_SOURCE_GROUP_GROUPS_SHORT',
					sources: sources.filter(
						(source) => source.storageType === StorageType.Group || source.storageType === StorageType.Project,
					),
				},
				{
					titleKey: 'DISK_PICKER_SOURCE_GROUP_COLLABS',
					shortTitleKey: 'DISK_PICKER_SOURCE_GROUP_COLLABS_SHORT',
					sources: sources.filter((source) => source.storageType === StorageType.Collab),
				},
			].filter((group) => group.sources.length > 0);
		},
		sourceEntries(): SourceEntry[]
		{
			const entries: SourceEntry[] = [];
			let top = 0;
			const addSource = (source: PickerSource, groupTitleKey: string): void => {
				entries.push({
					key: `source-${source.storageId}`,
					type: 'source',
					titleKey: '',
					shortTitleKey: '',
					groupTitleKey,
					source,
					service: null,
					top,
					height: this.metrics.sourceRow,
				});
				top += this.metrics.sourceRow;
			};
			const addHeading = (titleKey: string, shortTitleKey: string): void => {
				entries.push({
					key: `group-${titleKey}`,
					type: 'group',
					titleKey,
					shortTitleKey,
					groupTitleKey: titleKey,
					source: null,
					service: null,
					top,
					height: this.metrics.sourceGroup,
				});
				top += this.metrics.sourceGroup;
			};
			// The external drives stand after the company disks, so their place is known only once the
			// loaded pages hold a disk of another kind or nothing more; a failed page puts them after the tail.
			// Without any disk loaded the group stands alone under the skeleton or the error of the catalogue.
			let cloudPending = this.cloudPlaced
				|| this.cloudOutsideList
				|| (this.cloudServices.length > 0 && this.pageError !== null);
			const addCloud = (): void => {
				if (!cloudPending)
				{
					return;
				}

				cloudPending = false;
				addHeading(CLOUD_GROUP_TITLE_KEY, '');
				this.cloudServices.forEach((service) => {
					entries.push({
						key: `${CLOUD_KEY_PREFIX}${service.serviceId}`,
						type: 'cloud',
						titleKey: '',
						shortTitleKey: '',
						groupTitleKey: CLOUD_GROUP_TITLE_KEY,
						source: null,
						service,
						top,
						height: this.metrics.sourceRow,
					});
					top += this.metrics.sourceRow;
				});
			};
			this.personal.forEach((source) => addSource(source, ''));
			this.groups.forEach((group) => {
				if (group.titleKey !== 'DISK_PICKER_SOURCE_GROUP_COMPANY')
				{
					addCloud();
				}
				addHeading(group.titleKey, group.shortTitleKey);
				group.sources.forEach((source) => addSource(source, group.titleKey));
			});
			addCloud();

			return entries;
		},
		// The last company disk is known: a disk of another kind is loaded, or there is nothing more.
		commonBoundaryKnown(): boolean
		{
			return !this.hasMore || useSourceStore().sources.some(
				(source) => source.storageType !== StorageType.User && source.storageType !== StorageType.Common,
			);
		},
		initialLoading(): boolean
		{
			return this.loading && this.sourceCount === 0;
		},
		showSourcesError(): boolean
		{
			return !this.initialLoading && Boolean(this.error);
		},
		// The virtual list is not rendered while the catalogue is first loading or has failed,
		// so the external drives already known are rendered after the skeleton or before the error.
		cloudOutsideList(): boolean
		{
			return this.cloudServices.length > 0 && (this.initialLoading || this.showSourcesError);
		},
		cloudPlaced(): boolean
		{
			return this.cloudServices.length > 0 && this.commonBoundaryKnown;
		},
		// The sidebar loads the next pages itself only to find the place of the external drives.
		awaitingCloudPlace(): boolean
		{
			return this.cloudServices.length > 0
				&& !this.commonBoundaryKnown
				&& this.pageError === null
				&& !this.cloudOutsideList;
		},
		shouldLoadToCloudPlace(): boolean
		{
			const sources = useSourceStore();

			return this.awaitingCloudPlace
				&& !this.loading
				&& !this.loadingMore
				&& !sources.sourcesValidating
				&& sources.sourcesRevision !== null;
		},
		showMoreSkeleton(): boolean
		{
			return this.loadingMore || this.awaitingCloudPlace;
		},
		visibleSourceEntries(): ReturnType<typeof sourceWindow>
		{
			return sourceWindow(this.sourceEntries, Math.max(0, this.scrollTop - this.metrics.sourceRow));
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
		// External drives in the order the server gave them; the group is not shown without any.
		cloudServices(): CloudService[]
		{
			return useCloudStore().services;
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
			const keys = ['recent', ...this.sourceEntries
				.filter((entry) => entry.type !== 'group')
				.map((entry) => entry.key)];
			if (this.error || this.pageError)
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

			return this.sourceNavigationKeys.includes(activeKey) ? activeKey : 'recent';
		},
	},
	watch: {
		sourceCount(): void
		{
			this.$nextTick(() => this.revealActiveSource());
			this.$nextTick(() => this.observeSourceSentinel());
		},
		hasMore(): void
		{
			this.$nextTick(() => this.observeSourceSentinel());
		},
		loadingMore(): void
		{
			this.$nextTick(() => this.observeSourceSentinel());
		},
		pageError(): void
		{
			this.$nextTick(() => this.observeSourceSentinel());
		},
		activeStorageId(): void
		{
			this.$nextTick(() => this.revealActiveSource());
		},
		activeCloudServiceId(): void
		{
			this.$nextTick(() => this.revealActiveSource());
		},
		cloudPlaced(): void
		{
			this.$nextTick(() => this.revealActiveSource());
		},
		shouldLoadToCloudPlace: {
			handler(shouldLoad: boolean): void
			{
				if (shouldLoad)
				{
					void loadNextSourcePage();
				}
			},
			immediate: true,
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
			if (!root || !(active === document.body || root.contains(active)))
			{
				return;
			}

			const fallbackKey = resolveFallbackId(keys, null, previousKeys.indexOf(focusedKey));
			this.$nextTick(() => this.moveFocusTo(fallbackKey as string));
		},
		// The focused drive of the group outside the list is re-created in the virtual list: the focus follows it.
		// A drive that left the axis is handled by the watcher above.
		cloudOutsideList(outside: boolean, wasOutside: boolean): void
		{
			const focusedKey = this.focusedSourceKey;
			if (outside || !wasOutside || focusedKey === null || !focusedKey.startsWith(CLOUD_KEY_PREFIX)
				|| !this.sourceNavigationKeys.includes(focusedKey))
			{
				return;
			}

			const root = this.$el as HTMLElement | undefined;
			const active = document.activeElement as HTMLElement | null;
			const focusedRow = active?.closest<HTMLElement>('[data-composite-id]') ?? null;
			const onFocusedRow = Boolean(root?.contains(active)) && focusedRow?.dataset.compositeId === focusedKey;
			if (!root || !(active === document.body || onFocusedRow))
			{
				return;
			}

			this.$nextTick(() => this.moveFocusTo(focusedKey));
		},
	},
	methods: {
		loc(messageCode: string): string
		{
			return Loc.getMessage(messageCode) ?? '';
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
		cloudTintClass(service: CloudService): string
		{
			return `--tint-${resolveAvatarTint(this.cloudServices.indexOf(service) + 1)}`;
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
		// Entry point of the storage group for Tab: the roving row.
		focusEntry(): boolean
		{
			if (!this.$refs.sourceScroll)
			{
				return false;
			}

			this.moveFocusTo(this.sourceFocusKey);

			return true;
		},
		// Scrolls a row into the virtual window and focuses it once mounted.
		moveFocusTo(key: string): void
		{
			const scroll = this.$refs.sourceScroll as HTMLElement;
			const viewportHeight = scroll.clientHeight || SOURCE_VIEWPORT_HEIGHT;
			// A method may be called on a bare object in a test, where no data is set up.
			const metrics = this.metrics ?? DEFAULT_METRICS;
			const entry = this.sourceEntries.find((sourceEntry) => sourceEntry.key === key);
			const entryTop = key === 'recent' ? 0 : metrics.sourceRow + (entry?.top ?? 0);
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
		handleRetrySourcePage(): void
		{
			void retrySourcePage();
		},
		observeSourceSentinel(): void
		{
			const sentinel = this.$refs.sourceSentinel as HTMLElement | undefined;
			this.sourcePaginationObserver?.disconnect();
			if (sentinel)
			{
				this.sourcePaginationObserver?.observe(sentinel);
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
			const activeTop = metrics.sourceRow + active.top;
			if (activeTop < scroll.scrollTop || activeTop + active.height > scroll.scrollTop + scroll.clientHeight)
			{
				let nextScrollTop = activeTop - metrics.sourceGroup;
				if (cloudServiceId !== null)
				{
					// The drive is shown under its heading when both fit, otherwise the row alone.
					const heading = this.sourceEntries.find((entry) => entry.key === `group-${CLOUD_GROUP_TITLE_KEY}`);
					const headingTop = metrics.sourceRow + (heading?.top ?? active.top);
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
		this.sourcePaginationObserver?.disconnect();
		this.sourcePaginationObserver = null;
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
			<div
				ref="sourceScroll"
				class="disk-picker-source-sidebar__scroll"
				@focusin="handleCompositeFocus"
				@keydown="handleCompositeKeydown"
				@scroll.passive="handleScroll"
			>
				<button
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
				<template v-else-if="!initialLoading">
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
					<div
						v-if="showMoreSkeleton"
						class="disk-picker-source-sidebar__skeleton"
						data-testid="universal-disk-picker-source-more-skeleton"
					>
						<SourceRowSkeleton
							v-for="(width, index) in skeletonWidths"
							:key="index"
							:width="width"
						/>
					</div>
					<div v-else-if="pageError" class="disk-picker-source-sidebar__error --page">
						<button
							type="button"
							class="disk-picker-source-sidebar__retry"
							:tabindex="sourceFocusKey === 'retry' ? 0 : -1"
							data-composite-id="retry"
							data-testid="universal-disk-picker-source-page-retry"
							@click="handleRetrySourcePage"
						>
							<TextXs>{{ loc('DISK_PICKER_RETRY') }}</TextXs>
						</button>
					</div>
					<div
						v-if="hasMore && !pageError"
						ref="sourceSentinel"
						class="disk-picker-source-sidebar__sentinel"
						data-testid="universal-disk-picker-source-sentinel"
						aria-hidden="true"
					></div>
				</template>
			</div>
		</div>
	`,
});
