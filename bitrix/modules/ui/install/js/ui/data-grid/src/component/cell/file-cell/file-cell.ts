import { Dom, Reflection, Runtime, Type } from 'main.core';
import { DiskIcon, DiskIconType } from 'ui.icon-set.api.disk';
import { defineComponent } from 'ui.vue3';

import { isFullTextColumn } from '../../../lib/cell-type/cell-type';
import { getViewerAttributes } from '../../../lib/file-viewer/file-viewer';
import { type FileValue } from '../../../model/grid/types';
import { cellProps } from '../cell-props';
import { vOverflowHint } from '../../../lib/overflow-hint/overflow-hint';
import { createPendingTracker, type PendingTracker } from '../../../lib/pending/pending';

import './file-cell.css';

const KNOWN_TYPES: Set<string> = new Set(Object.values(DiskIconType));
const ICON_SIZE = 24;
/** The galleries of the cells: ui.viewer pages through the files of a group in the whole page, of all its grids. */
let lastViewerGroup = 0;

/**
 * The icon of a type without a preview, drawn by DiskIcon once and copied into the cells: an instance of
 * the icon and of its glyph, and a parse of their markup, for each cell would be paid for every row of a
 * feed as it scrolls.
 */
const typeIcons: Map<string, HTMLElement> = new Map();

function copyTypeIcon(node: HTMLElement, type: string): void
{
	let drawn = typeIcons.get(type);
	if (!drawn)
	{
		drawn = document.createElement('span');
		new DiskIcon({ type, size: ICON_SIZE }).renderOnNode(drawn);
		typeIcons.set(type, drawn);
	}

	// As DiskIcon.renderOnNode does: the node takes the attributes of the icon and its glyph.
	[...node.attributes].forEach((attribute: Attr): void => node.removeAttribute(attribute.name));
	[...drawn.attributes].forEach((attribute: Attr): void => node.setAttribute(attribute.name, attribute.value));
	Dom.clean(node);
	[...drawn.childNodes].forEach((child: Node): void => {
		Dom.append(child.cloneNode(true) as HTMLElement, node);
	});
}

/**
 * A file as the icon of its type and its name opening it. A list of files shows the first one and
 * how many more there are. A file with a preview shows it in place of the icon. In a column with the viewer
 * (GridColumn.viewer) a file opens in ui.viewer, which pages through all the files of the cell; otherwise
 * the name is a link to the file.
 *
 * The icon is the plain DiskIcon kept out of the reactive state: its Vue wrapper stores
 * the instance in data(), and the proxy breaks its private fields on update and destroy.
 */
export const FileCell = defineComponent({
	name: 'UiDataGridFileCell',
	directives: {
		'overflow-hint': vOverflowHint,
	},
	props: cellProps,
	setup()
	{
		lastViewerGroup += 1;

		return {
			holder: {
				icon: null as DiskIcon | null,
				tracker: null as PendingTracker | null,
			},
			viewerGroup: `ui-data-grid-files-${lastViewerGroup}`,
		};
	},
	data()
	{
		return {
			/** The viewer loads long enough to show it: the icon of the file waits in its place. */
			isOpening: false,
		};
	},
	computed: {
		/** The name keeps to the lines of the cell, or shows whole in a column the user wrapped. */
		nameClass(): string
		{
			if (isFullTextColumn(this.column))
			{
				return '--break-words';
			}

			return this.lines > 1 ? '--break-words --clamp' : '--truncate';
		},
		files(): FileValue[]
		{
			if (Type.isArray(this.value))
			{
				return this.value as FileValue[];
			}

			return Type.isPlainObject(this.value) ? [this.value as FileValue] : [];
		},
		file(): FileValue | null
		{
			return this.files[0] ?? null;
		},
		iconType(): string
		{
			const extension = String(this.file?.name.split('.').pop() ?? '').toLowerCase();

			return KNOWN_TYPES.has(extension) ? extension : DiskIconType.file;
		},
		/** The picture in place of the icon: the preview of the file, never the file itself, which may be large. */
		previewUrl(): string
		{
			return this.file?.previewUrl ?? '';
		},
		iconKey(): string
		{
			return `${this.iconType}|${this.previewUrl}`;
		},
	},
	watch: {
		iconKey: {
			flush: 'post',
			handler(): void
			{
				this.renderIcon();
			},
		},
	},
	created(): void
	{
		this.holder.tracker = createPendingTracker((key: string, isShown: boolean): void => {
			this.isOpening = isShown;
		});
	},
	mounted(): void
	{
		this.renderIcon();
	},
	beforeUnmount(): void
	{
		this.holder.tracker?.stop();
		this.holder.icon?.destroy();
	},
	methods: {
		/** The attributes of the viewer, grouped by the cell so that the viewer pages through its files. */
		viewerAttributes(file: FileValue): { [attribute: string]: string }
		{
			return this.column.viewer ? getViewerAttributes(file, this.viewerGroup) : {};
		},
		/**
		 * A viewer already on the page takes the click itself, before it gets here; otherwise
		 * the viewer is loaded on the first click, so a grid without files never loads it.
		 * A click while it loads opens nothing more.
		 */
		handleOpen(event: MouseEvent): void
		{
			const isViewed = this.file !== null && Object.keys(this.viewerAttributes(this.file)).length > 0;
			if (!isViewed || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey)
			{
				return;
			}

			event.preventDefault();
			const node = event.currentTarget as HTMLElement;
			this.holder.tracker?.run('viewer', (): Promise<unknown> => Runtime.loadExtension('ui.viewer') as Promise<unknown>)
				?.then((): void => {
					const viewer = Reflection.getClass('BX.UI.Viewer.Instance') as { openByNode: (node: HTMLElement) => void } | null;
					viewer?.openByNode(node);
				})
				.catch((): void => {
					window.open(this.file?.url, '_blank', 'noopener');
				});
		},
		renderIcon(): void
		{
			this.holder.icon?.destroy();
			this.holder.icon = null;

			const node = this.$refs.icon as HTMLElement | undefined;
			if (!node || !this.file)
			{
				return;
			}

			if (!this.previewUrl)
			{
				copyTypeIcon(node, this.iconType);

				return;
			}

			// A preview is loaded by the icon itself when the cell comes into sight.
			Dom.clean(node);
			this.holder.icon = new DiskIcon({ type: this.iconType, size: ICON_SIZE, previewUrl: this.previewUrl });
			this.holder.icon.renderOnNode(node);
		},
	},
	template: `
		<div v-if="file" class="ui-data-grid-file-cell" :data-testid="'ui-data-grid-file-' + rowId">
			<span v-show="!isOpening" ref="icon" class="ui-data-grid-file-cell__icon" aria-hidden="true"/>
			<span
				v-if="isOpening"
				class="ui-data-grid-file-cell__icon ui-btn --air ui-btn-xs ui-btn-collapsed --style-plain-no-accent ui-btn-wait"
				aria-hidden="true"
			/>
			<component
				:is="file.url ? 'a' : 'span'"
				v-overflow-hint
				class="ui-text --sm ui-data-grid-file-cell__name"
				:class="nameClass"
				v-bind="viewerAttributes(file)"
				:href="file.url"
				target="_blank"
				rel="noopener noreferrer"
				:aria-busy="isOpening || null"
				:data-testid="'ui-data-grid-file-name-' + rowId + '-' + column.id"
				@click="handleOpen"
			>{{ file.name }}</component>
			<span v-if="files.length > 1" class="ui-text --xs ui-data-grid-file-cell__meta">+{{ files.length - 1 }}</span>
			<span
				v-for="(rest, index) in files.slice(1)"
				v-show="false"
				:key="index"
				v-bind="viewerAttributes(rest)"
			/>
		</div>
	`,
});
