import { Dom } from 'main.core';

import { markRaw } from 'ui.vue3';

import { ScheduleCell } from './schedule-cell';

// wire-id of a period-segment column - ReplicationProvider::periodColumnId()
const PERIOD_COLUMN_PREFIX = 'PERIOD_';

const CURRENT_COLUMN_CLASS = 'tasks-replication-column-current';

/**
 * Schedule overlays: every cell-column (`[data-replication-cell][data-bucket-key]`) gets its
 * bucket rendered by {@see ScheduleCell} teleported into the cell node. A year of segments is
 * up to twelve cells per row, so the cells share this component's root instead of each one
 * carrying its own Vue app; the teleport target is the grid node, so the overlay still
 * survives `Grid::updated` (like {@see RuleFields}).
 *
 * The projection is requested only for visible rows (performance); changing the
 * period re-mounts the cells with the updated projection from the store.
 */
// @vue/component
export const ScheduleFields = {
	name: 'ReplicationScheduleFields',
	components: {
		ScheduleCell,
	},
	props: {
		getGrid: {
			type: Function,
			required: true,
		},
		store: {
			type: Object,
			required: true,
		},
	},
	data(): Object
	{
		return {
			// [{ key, templateId, anchor, bucket }] - anchor is a raw grid cell node
			cells: [],
		};
	},
	beforeUnmount(): void
	{
		this.cells = [];
	},
	methods: {
		/** Rebuild the overlay: collect visible templateId, request the projection, mount the cells. */
		async update(): Promise<void>
		{
			await this.loadAndMount();
		},

		async loadAndMount(): Promise<void>
		{
			this.hydrateCells();

			this.mountCells();
			this.markCurrentColumn();

			await this.$nextTick();
		},
		unmountRows(templateIds: number[]): void
		{
			this.dropCells(templateIds);
		},
		updateRows(templateIds: number[]): void
		{
			this.hydrateCells(templateIds);
			this.mountCells(templateIds);
			this.markCurrentColumn();
		},

		/**
		 * Tints the column of the segment holding the current moment - its header and all its
		 * cells (layout `recurring-seg-head-2` / `recurring-row-N-seg-2`). The segment comes from
		 * the projection (`isToday`), the column is addressed by its wire id `PERIOD_<key>`.
		 */
		markCurrentColumn(): void
		{
			const grid = this.getGrid();
			if (!grid)
			{
				return;
			}

			const key = this.store.getTodayBucketKey();
			const columnId = key === null ? null : `${PERIOD_COLUMN_PREFIX}${key}`;

			// a single traversal per render: the nodes marked earlier and the nodes of the
			// current segment are collected by the same selector
			const selector = columnId === null
				? `.${CURRENT_COLUMN_CLASS}`
				: `.${CURRENT_COLUMN_CLASS}, th[data-name="${columnId}"], td[data-column-id="${columnId}"]`
			;

			grid.querySelectorAll(selector).forEach((node: HTMLElement) => {
				const isCurrent = columnId !== null
					&& (node.dataset.name === columnId || node.dataset.columnId === columnId)
				;

				if (!isCurrent)
				{
					Dom.removeClass(node, CURRENT_COLUMN_CLASS);
					Dom.attr(node, 'aria-current', null);

					return;
				}

				Dom.addClass(node, CURRENT_COLUMN_CLASS);
				// the tint is the only marker of the current segment, so the header carries
				// the same meaning for a screen reader (WCAG 1.3.1); repeating it on every
				// cell of the column would only add noise
				if (node.tagName === 'TH')
				{
					Dom.attr(node, 'aria-current', 'true');
				}
			});
		},

		/**
		 * Collects the projection from grid cells: the backend embeds each cell's bucket in
		 * `data-bucket`, the row - in the nearest `[data-id]`. The store is restored from the DOM
		 * without an API-S3 request (the schedule arrives together with the grid).
		 */
		hydrateCells(templateIds: ?number[] = null): void
		{
			const grid = this.getGrid();
			const byTemplate = new Map();
			const targetIds = this.toIdSet(templateIds);

			(grid?.querySelectorAll('[data-replication-cell][data-bucket-key]') ?? []).forEach((node: HTMLElement) => {
				const templateId = this.getTemplateId(node);
				if (templateId === null || (targetIds !== null && !targetIds.has(templateId)))
				{
					return;
				}

				const bucket = this.parseBucket(node);
				if (bucket === null)
				{
					return;
				}

				let cell = byTemplate.get(templateId);
				if (!cell)
				{
					cell = { templateId, buckets: [] };
					byTemplate.set(templateId, cell);
				}

				// the left sticky clone only repeats NAME, but dedup by key
				// guards against a duplicate cell of the same bucket
				if (!cell.buckets.some((item: Object) => item.key === bucket.key))
				{
					cell.buckets.push(bucket);
				}
			});

			const cells = [...byTemplate.values()];
			if (targetIds === null)
			{
				this.store.setCells(cells);
			}
			else
			{
				this.store.replaceCells([...targetIds], cells);
			}
		},

		parseBucket(node: HTMLElement): ?Object
		{
			return this.parseJson(node.dataset.bucket);
		},

		parseJson(raw: ?string): ?Object
		{
			if (!raw)
			{
				return null;
			}

			try
			{
				return JSON.parse(raw);
			}
			catch
			{
				return null;
			}
		},

		mountCells(templateIds: ?number[] = null): void
		{
			const grid = this.getGrid();
			if (!grid)
			{
				return;
			}

			const targetIds = this.toIdSet(templateIds);
			const mounted = [];

			grid.querySelectorAll('[data-replication-cell]').forEach((node: HTMLElement, index: number) => {
				const templateId = this.getTemplateId(node);
				if (templateId === null || (targetIds !== null && !targetIds.has(templateId)))
				{
					return;
				}

				mounted.push({
					// the pinned column may clone a cell, so the node order completes the key
					key: `${templateId}:${node.dataset.bucketKey ?? ''}:${index}`,
					templateId,
					// a DOM node must not become a reactive proxy - it is only a teleport target
					anchor: markRaw(node),
					bucket: this.getBucket(templateId, node.dataset.bucketKey),
				});
			});

			this.cells = targetIds === null
				? mounted
				: [...this.cells.filter((cell: Object) => !targetIds.has(cell.templateId)), ...mounted]
			;
		},

		dropCells(templateIds: ?number[] = null): void
		{
			const targetIds = this.toIdSet(templateIds);

			this.cells = targetIds === null
				? []
				: this.cells.filter((cell: Object) => !targetIds.has(cell.templateId))
			;
		},

		toIdSet(templateIds: ?number[]): ?Set<number>
		{
			return templateIds === null || templateIds === undefined
				? null
				: new Set(templateIds.map((templateId: number) => Number(templateId)))
			;
		},

		getTemplateId(node: HTMLElement): ?number
		{
			const id = Number(node.closest('[data-id]')?.dataset.id);

			return Number.isInteger(id) && id > 0 ? id : null;
		},

		getBucket(templateId: number, key: ?string): ?Object
		{
			const buckets = this.store.getCell(templateId)?.buckets ?? [];

			return buckets.find((bucket: Object) => bucket.key === key) ?? null;
		},
	},
	// the component itself renders nothing in place - every cell is teleported into the grid
	template: `
		<Teleport v-for="cell in cells" :key="cell.key" :to="cell.anchor">
			<ScheduleCell :bucket="cell.bucket"/>
		</Teleport>
	`,
};
