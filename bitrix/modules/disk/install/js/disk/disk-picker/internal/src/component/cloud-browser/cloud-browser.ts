import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { defineComponent } from 'ui.vue3';
import { RichLoc } from 'ui.vue3.components.rich-loc';
import { HeadlineSm, HeadlineXs, TextMd, TextSm } from 'ui.system.typography.vue';

import { startCloudAuth } from '../../feature/cloud-auth/cloud-auth';
import {
	openCloudFolder,
	openCloudLevel,
	refreshCloudSources,
	reloadCloudLevel,
} from '../../feature/open-cloud/open-cloud';
import { toggleFileSelection } from '../../feature/toggle-selection/toggle-selection';
import { type CloudItem } from '../../infrastructure/service/cloud/cloud';
import { BITRIX24_LOGO_CLASS, cloudServiceLogoClass } from '../../lib/cloud-service-logo/cloud-service-logo';
import {
	resolveCompositeNavigationIndex,
	type CompositeNavigationKey,
} from '../../lib/composite-navigation/composite-navigation';
import { errorMessageCode } from '../../lib/error-message/error-message';
import { resolveIconType } from '../../lib/icon-type/icon-type';
import { type CloudStatus, useCloudStore } from '../../model/cloud/cloud';
import { useSelectionStore } from '../../model/selection/selection';
import { useSessionStore } from '../../model/session/session';
import { DiskIconView } from '../disk-icon/disk-icon';
import { EmptyState } from '../empty-state/empty-state';
import { ItemRowSkeleton } from '../item-row-skeleton/item-row-skeleton';

import './cloud-browser.css';

const VERTICAL_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp'];
const ROW_ID_PREFIX = 'cloud-row-';
// The path is rendered in the header; a step taken from it hands the focus to the list.
const PATH_SELECTOR = '[data-disk-picker-cloud-path]';
const PAGE_ROW_ESTIMATE = 10;
// Time a screen reader gets to read the announcement before the live region is emptied, so the
// same outcome reached again is a change of the region and is read again.
const ANNOUNCEMENT_CLEAR_DELAY = 5000;

type CloudCrumb = {
	index: number,
	name: string,
};

function loc(messageCode: string, replacements?: { [key: string]: string }): string
{
	return Loc.getMessage(messageCode, replacements) ?? '';
}

// The root level is named after the drive: on a start right on a drive the level is opened
// before the list of drives arrives, so its own name may still be empty.
function cloudCrumbs(): CloudCrumb[]
{
	const cloud = useCloudStore();
	const levels = cloud.active?.levels ?? [];

	return levels.map((level, index) => ({
		index,
		name: index === 0 ? (cloud.activeService?.title || level.name) : level.name,
	}));
}

// The path inside the active external drive, shown in the header in place of the Disk
// breadcrumbs: the root is the drive, the last crumb is the folder shown, every other crumb
// leads back to its level.
export const CloudBreadcrumbs = defineComponent({
	name: 'DiskPickerCloudBreadcrumbs',
	components: {
		HeadlineSm,
		TextSm,
	},
	computed: {
		crumbs(): CloudCrumb[]
		{
			return cloudCrumbs();
		},
		rootCrumb(): CloudCrumb | null
		{
			return this.crumbs.length > 3 ? this.crumbs[0] : null;
		},
		overflowCrumb(): CloudCrumb | null
		{
			return this.crumbs.length > 3 ? this.crumbs[this.crumbs.length - 3] : null;
		},
		linkCrumbs(): CloudCrumb[]
		{
			if (this.crumbs.length > 3)
			{
				return [this.crumbs[this.crumbs.length - 2]];
			}

			return this.crumbs.slice(0, -1);
		},
		current(): CloudCrumb | null
		{
			return this.crumbs.length > 0 ? this.crumbs[this.crumbs.length - 1] : null;
		},
		currentTypography(): string
		{
			return this.crumbs.length > 1 ? 'TextSm' : 'HeadlineSm';
		},
		pathLabel(): string
		{
			return loc('DISK_PICKER_CLOUD_PATH_ARIA');
		},
	},
	methods: {
		navigateLabel(crumb: CloudCrumb): string
		{
			return loc('DISK_PICKER_BREADCRUMB_NAVIGATE', { '#NAME#': crumb.name });
		},
		handleCrumb(crumb: CloudCrumb): void
		{
			void openCloudLevel(crumb.index);
		},
	},
	template: `
		<nav
			class="disk-picker-breadcrumbs"
			:aria-label="pathLabel"
			data-disk-picker-cloud-path
			data-testid="universal-disk-picker-cloud-breadcrumbs"
		>
			<template v-if="rootCrumb">
				<button
					type="button"
					class="disk-picker-breadcrumbs__link"
					:title="rootCrumb.name"
					:aria-label="navigateLabel(rootCrumb)"
					data-testid="universal-disk-picker-cloud-breadcrumb-link"
					@click="handleCrumb(rootCrumb)"
				>
					<TextSm class="disk-picker-breadcrumbs__label">{{ rootCrumb.name }}</TextSm>
				</button>
				<span class="disk-picker-breadcrumbs__separator" aria-hidden="true">&rsaquo;</span>
			</template>
			<template v-if="overflowCrumb">
				<button
					type="button"
					class="disk-picker-breadcrumbs__link disk-picker-breadcrumbs__overflow"
					:title="overflowCrumb.name"
					:aria-label="navigateLabel(overflowCrumb)"
					data-testid="universal-disk-picker-cloud-breadcrumb-overflow"
					@click="handleCrumb(overflowCrumb)"
				>&hellip;</button>
				<span class="disk-picker-breadcrumbs__separator" aria-hidden="true">&rsaquo;</span>
			</template>
			<template v-for="crumb in linkCrumbs" :key="crumb.index">
				<button
					type="button"
					class="disk-picker-breadcrumbs__link"
					:title="crumb.name"
					:aria-label="navigateLabel(crumb)"
					data-testid="universal-disk-picker-cloud-breadcrumb-link"
					@click="handleCrumb(crumb)"
				>
					<TextSm class="disk-picker-breadcrumbs__label">{{ crumb.name }}</TextSm>
				</button>
				<span class="disk-picker-breadcrumbs__separator" aria-hidden="true">&rsaquo;</span>
			</template>
			<component
				:is="currentTypography"
				v-if="current"
				class="disk-picker-breadcrumbs__current"
				:title="current.name"
			>{{ current.name }}</component>
		</nav>
	`,
});

// The list of the active external drive, in place of the Disk list. Folders open the next
// level, files are picked into the shared selection under their selection ids. The state of
// the level - loading, empty, sign-in required, not set up on the portal, error - takes the
// place of the list. A drive file is never previewed: until it is imported it is not a file
// the viewer can open.
export const CloudBrowser = defineComponent({
	name: 'DiskPickerCloudBrowser',
	components: {
		BDiskIcon: DiskIconView,
		BIcon,
		EmptyState,
		HeadlineXs,
		ItemRowSkeleton,
		RichLoc,
		TextMd,
		TextSm,
	},
	setup(): Object
	{
		return {
			bitrix24LogoClass: BITRIX24_LOGO_CLASS,
			skeletonWidths: [230, 180, 260, 200, 150, 240, 190],
		};
	},
	data(): {
		focusedIndex: number,
		focusRowsAfterLoad: boolean,
		liveAnnouncement: string,
		announcementTimer: number | null,
	}
	{
		return {
			focusedIndex: 0,
			focusRowsAfterLoad: false,
			liveAnnouncement: '',
			announcementTimer: null,
		};
	},
	computed: {
		status(): CloudStatus
		{
			return useCloudStore().status;
		},
		loading(): boolean
		{
			return this.status === 'loading' || this.status === 'idle';
		},
		items(): CloudItem[]
		{
			return useCloudStore().items;
		},
		serviceId(): string
		{
			return useCloudStore().active?.serviceId ?? '';
		},
		serviceTitle(): string
		{
			return cloudCrumbs()[0]?.name ?? '';
		},
		levelKey(): string
		{
			const levels = useCloudStore().active?.levels ?? [];

			return `${this.serviceId}|${levels.length}|${levels[levels.length - 1]?.folderId ?? ''}`;
		},
		listLabel(): string
		{
			const crumbs = cloudCrumbs();

			return loc('DISK_PICKER_CLOUD_LIST_ARIA', { '#NAME#': crumbs[crumbs.length - 1]?.name ?? '' });
		},
		// The roving row: the one focused last while it is still listed, else the first.
		rovingIndex(): number
		{
			return this.focusedIndex < this.items.length ? this.focusedIndex : 0;
		},
		hasRows(): boolean
		{
			return this.status === 'ready' && this.items.length > 0;
		},
		isEmpty(): boolean
		{
			return this.status === 'ready' && this.items.length === 0;
		},
		authLinkText(): string
		{
			return loc('DISK_PICKER_CLOUD_AUTH_LINK_TEXT', { '#NAME#': this.serviceTitle });
		},
		authText(): string
		{
			return this.authLinkText.replaceAll(/\[\/?link]/gi, '');
		},
		serviceLogoClass(): string | null
		{
			return cloudServiceLogoClass(this.serviceId);
		},
		notConfiguredText(): string
		{
			return loc('DISK_PICKER_CLOUD_NOT_CONFIGURED', { '#NAME#': this.serviceTitle });
		},
		canSignIn(): boolean
		{
			return useCloudStore().authUrl !== null;
		},
		errorTitle(): string
		{
			return loc(errorMessageCode(useCloudStore().errorCode));
		},
		// The name of the files group: the level shown, or the state that takes its place. It never
		// repeats the list name, the live announcement or the name of the drives group.
		groupLabel(): string | null
		{
			let label = '';
			if (this.status === 'error')
			{
				label = this.errorTitle;
			}
			else if (this.status === 'auth_required')
			{
				label = this.authText;
			}
			else if (this.status === 'not_configured')
			{
				label = this.notConfiguredText;
			}
			else if (this.isEmpty)
			{
				label = loc('DISK_PICKER_CLOUD_EMPTY');
			}
			else
			{
				const crumbs = cloudCrumbs();
				label = crumbs[crumbs.length - 1]?.name ?? '';
			}

			return label === '' ? null : label;
		},
		// The outcome of the level for the live region. The visible texts of the error and the
		// sign-in states are not repeated here: their own phrases say the same in other words.
		announcement(): string
		{
			if (this.loading)
			{
				return loc('DISK_PICKER_LOADING');
			}

			if (this.status === 'error')
			{
				return loc('DISK_PICKER_CLOUD_ERROR_ANNOUNCE_ARIA');
			}

			if (this.status === 'auth_required')
			{
				return loc('DISK_PICKER_CLOUD_AUTH_ANNOUNCE_ARIA', { '#NAME#': this.serviceTitle });
			}

			if (this.status === 'not_configured')
			{
				return loc('DISK_PICKER_CLOUD_NOT_CONFIGURED_ANNOUNCE_ARIA', { '#NAME#': this.serviceTitle });
			}

			if (this.isEmpty)
			{
				return loc('DISK_PICKER_CLOUD_EMPTY');
			}

			return loc('DISK_PICKER_ANNOUNCE_COUNT', { '#COUNT#': String(this.items.length) });
		},
		// The selection ids were given to every row when the level loaded; here they are only read.
		selectedIds(): Set<number>
		{
			return useSelectionStore().selectedIdSet;
		},
		activeObjectId(): number | null
		{
			return useSelectionStore().activeObjectId;
		},
		alertIcon(): string
		{
			return Outline.ALERT;
		},
		folderIcon(): string
		{
			return Outline.FOLDER;
		},
		cloudIcon(): string
		{
			return Outline.CLOUD;
		},
		arrowIcon(): string
		{
			return Outline.ARROW_RIGHT_M;
		},
	},
	watch: {
		// Watchers run before the DOM is patched, so the row or the crumb that started the step
		// still holds the focus here.
		levelKey(): void
		{
			this.focusedIndex = 0;
			const root = this.$el as HTMLElement | undefined;
			const active = document.activeElement;
			this.focusRowsAfterLoad = Boolean(root && active && (
				root.contains(active) || active.closest(PATH_SELECTOR) !== null
			));
		},
		status(status: CloudStatus): void
		{
			if (status === 'loading' || status === 'idle' || !this.focusRowsAfterLoad)
			{
				return;
			}

			this.focusRowsAfterLoad = false;
			this.$nextTick(() => this.focusEntry());
		},
		announcement: {
			handler(text: string): void
			{
				this.announce(text);
			},
			immediate: true,
		},
	},
	beforeUnmount(): void
	{
		this.clearAnnouncementTimer();
	},
	methods: {
		loc(messageCode: string): string
		{
			return loc(messageCode);
		},
		announce(text: string): void
		{
			this.clearAnnouncementTimer();
			this.liveAnnouncement = text;
			this.announcementTimer = setTimeout(() => {
				this.announcementTimer = null;
				this.liveAnnouncement = '';
			}, ANNOUNCEMENT_CLEAR_DELAY);
		},
		clearAnnouncementTimer(): void
		{
			if (this.announcementTimer !== null)
			{
				clearTimeout(this.announcementTimer);
				this.announcementTimer = null;
			}
		},
		rowId(index: number): string
		{
			return `${ROW_ID_PREFIX}${index}`;
		},
		selectionId(item: CloudItem): number
		{
			return useCloudStore().selectionIdFor(this.serviceId, item.id);
		},
		isSelected(item: CloudItem): boolean
		{
			return !item.isFolder && this.selectedIds.has(this.selectionId(item));
		},
		isDisabled(item: CloudItem): boolean
		{
			return !item.isFolder && !item.selectable;
		},
		ariaPressed(item: CloudItem): string | null
		{
			if (item.isFolder || !item.selectable)
			{
				return null;
			}

			return this.isSelected(item) ? 'true' : 'false';
		},
		rowClass(item: CloudItem): { [key: string]: boolean }
		{
			return {
				'--selected': this.isSelected(item),
				'--active': !item.isFolder && this.activeObjectId === this.selectionId(item),
			};
		},
		iconType(item: CloudItem): string
		{
			return resolveIconType({ isFolder: item.isFolder, extension: item.extension, fileType: item.fileType });
		},
		handleRow(item: CloudItem, index: number): void
		{
			this.focusedIndex = index;
			if (item.isFolder)
			{
				void openCloudFolder(item);

				return;
			}

			if (!item.selectable)
			{
				return;
			}

			const cloud = useCloudStore();
			const pickerItem = cloud.toPickerItem(item);
			cloud.rememberSelected(pickerItem.objectId, item);
			toggleFileSelection(pickerItem, useSessionStore().callbacks);
		},
		handleSignIn(): void
		{
			const authUrl = useCloudStore().authUrl;
			if (authUrl !== null)
			{
				startCloudAuth(authUrl, () => {
					this.reloadLevel();
					void refreshCloudSources();
				});
			}
		},
		handleRetry(): void
		{
			this.reloadLevel();
		},
		// The sign-in and retry buttons go away with the state they belong to. While the level
		// loads, the focus is held by the group itself and then handed to the loaded level.
		reloadLevel(): void
		{
			const root = this.$el as HTMLElement | undefined;
			if (root && root.contains(document.activeElement))
			{
				root.focus();
				this.focusRowsAfterLoad = true;
			}

			void reloadCloudLevel();
		},
		handleFocusin(event: FocusEvent): void
		{
			const id = (event.target as HTMLElement).dataset?.compositeId ?? '';
			if (id.startsWith(ROW_ID_PREFIX))
			{
				this.focusedIndex = Number(id.slice(ROW_ID_PREFIX.length));
			}
		},
		handleKeydown(event: KeyboardEvent): void
		{
			const id = (event.target as HTMLElement).dataset?.compositeId ?? '';
			if (!VERTICAL_KEYS.includes(event.key) || !id.startsWith(ROW_ID_PREFIX))
			{
				return;
			}

			event.preventDefault();
			const next = resolveCompositeNavigationIndex(
				Number(id.slice(ROW_ID_PREFIX.length)),
				this.items.length,
				event.key as CompositeNavigationKey,
				PAGE_ROW_ESTIMATE,
			);
			this.focusRow(next);
		},
		focusRow(index: number): boolean
		{
			const root = this.$el as HTMLElement | undefined;
			const row = root?.querySelector<HTMLElement>(`[data-composite-id="${this.rowId(index)}"]`) ?? null;
			if (row === null)
			{
				return false;
			}

			this.focusedIndex = index;
			row.focus();

			return true;
		},
		// Entry point of the files group: the roving row, else the action of the state shown.
		focusEntry(): boolean
		{
			const root = this.$el as HTMLElement | undefined;
			if (!root)
			{
				return false;
			}

			if (this.hasRows && this.focusRow(this.rovingIndex))
			{
				return true;
			}

			(root.querySelector<HTMLElement>('button:not([disabled])') ?? root).focus();

			return true;
		},
	},
	template: `
		<div
			class="disk-picker-item-browser"
			data-disk-picker-group="files"
			data-testid="universal-disk-picker-cloud-browser"
			role="group"
			tabindex="-1"
			:aria-label="groupLabel"
			:aria-busy="loading"
			@focusin="handleFocusin"
			@keydown="handleKeydown"
		>
			<div class="disk-picker-item-browser__status" role="status" aria-live="polite">{{ liveAnnouncement }}</div>

			<div
				v-if="loading"
				class="disk-picker-item-browser__skeleton"
				data-testid="universal-disk-picker-cloud-loader"
				aria-hidden="true"
			>
				<ItemRowSkeleton
					v-for="(width, index) in skeletonWidths"
					:key="index"
					:width="width"
				/>
			</div>

			<div
				v-else-if="status === 'auth_required'"
				class="disk-picker-cloud-auth"
				data-testid="universal-disk-picker-cloud-auth-state"
			>
				<div class="disk-picker-cloud-auth__logos">
					<div
						v-if="serviceLogoClass"
						class="ui-icon disk-picker-cloud-auth__logo"
						:class="serviceLogoClass"
					><i></i></div>
					<BIcon v-else :name="cloudIcon" :size="48" class="disk-picker-cloud-auth__fallback-logo"/>
					<BIcon :name="arrowIcon" :size="24" class="disk-picker-cloud-auth__arrow" aria-hidden="true"/>
					<div class="ui-icon disk-picker-cloud-auth__logo" :class="bitrix24LogoClass"><i></i></div>
				</div>
				<HeadlineXs class="disk-picker-cloud-auth__text">
					<RichLoc tag="span" :text="authLinkText" placeholder="[link]">
						<template #link="{ text }">
							<button
								v-if="canSignIn"
								type="button"
								class="disk-picker-cloud-auth__link"
								data-testid="universal-disk-picker-cloud-auth-btn"
								@click="handleSignIn"
							>{{ text }}</button>
							<template v-else>{{ text }}</template>
						</template>
					</RichLoc>
				</HeadlineXs>
				<TextSm class="disk-picker-cloud-auth__hint">{{ loc('DISK_PICKER_CLOUD_AUTH_SAVE_HINT') }}</TextSm>
			</div>

			<EmptyState
				v-else-if="status === 'not_configured'"
				:icon="alertIcon"
				:title="notConfiguredText"
				test-id="universal-disk-picker-cloud-not-configured-state"
			/>

			<EmptyState
				v-else-if="status === 'error'"
				:icon="alertIcon"
				:title="errorTitle"
				:action-label="loc('DISK_PICKER_RETRY')"
				test-id="universal-disk-picker-cloud-error-state"
				action-test-id="universal-disk-picker-cloud-error-retry"
				@action="handleRetry"
			/>

			<EmptyState
				v-else-if="isEmpty"
				:icon="folderIcon"
				graphic="folder"
				:title="loc('DISK_PICKER_CLOUD_EMPTY')"
				test-id="universal-disk-picker-cloud-empty-state"
			/>

			<div
				v-else-if="hasRows"
				class="disk-picker-item-browser__group-list"
				role="list"
				:aria-label="listLabel"
				data-testid="universal-disk-picker-cloud-list"
			>
				<div
					v-for="(item, index) in items"
					:key="item.id"
					class="disk-picker-item-row-wrap"
					:class="rowClass(item)"
					role="listitem"
				>
					<button
						type="button"
						class="disk-picker-item-row"
						:tabindex="index === rovingIndex ? 0 : -1"
						:aria-pressed="ariaPressed(item)"
						:aria-disabled="isDisabled(item) ? 'true' : null"
						:data-composite-id="rowId(index)"
						data-testid="universal-disk-picker-cloud-row"
						@click="handleRow(item, index)"
					>
						<BDiskIcon :type="iconType(item)" :size="24"/>
						<TextMd class="disk-picker-item-row__name">{{ item.name }}</TextMd>
					</button>
				</div>
			</div>
		</div>
	`,
});
