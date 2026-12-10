/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, ui_vue3, ui_vue3_pinia, main_core, disk_dockedUploader_internal_model, disk_dockedUploader_internal_component_queueRow, disk_dockedUploader_internal_component_queueToolbar) {
	'use strict';

	const INITIAL_WINDOW = 80;
	const WINDOW_STEP = 80;
	const LOAD_MORE_THRESHOLD = 200;
	const RELEASE_THRESHOLD = 400;
	const FOCUS_HOLD_ROWS = 3 * WINDOW_STEP;
	const GROUP_SELECTOR = '.disk-docked-uploader-queue-group';
	const ROW_SELECTOR = '[data-row]';
	const ROWS_SELECTOR = '.disk-docked-uploader-queue-rows';
	const QueuePanel = ui_vue3.defineComponent({
		name: 'DiskDockedUploaderQueuePanel',
		components: {
			QueueRow: disk_dockedUploader_internal_component_queueRow.QueueRow,
			QueueToolbar: disk_dockedUploader_internal_component_queueToolbar.QueueToolbar
		},
		props: {
			queues: {
				type: Array,
				default: () => []
			}
		},
		emits: ['action', 'cancelQueue', 'cancelPending'],
		data() {
			return {
				visibleCount: INITIAL_WINDOW,
				released: [],
				collapsedQueueIds: []
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(disk_dockedUploader_internal_model.useQueueStore, ['getTopLevelItems', 'analyzingRows', 'queuesNeedingBizProcParams', 'queuesWaitingForBizProcParams']),
			groups() {
				const groups = [];
				let startIndex = 0;
				this.queues.forEach((queue, position) => {
					const collapsed = this.collapsedQueueIds.includes(queue.queueId);
					const rows = collapsed ? [] : this.getTopLevelItems(queue.queueId);
					groups.push({
						key: queue.queueId,
						queue,
						caption: disk_dockedUploader_internal_model.queueCaptionAt(this.queues, position),
						collapsed,
						rows,
						startIndex,
						firstRow: 0,
						releasedHeight: 0,
						size: rows.length
					});
					startIndex += rows.length;
				});
				const analyzing = this.analyzingRows;
				if (analyzing.length > 0) {
					groups.push({
						key: 'analyzing',
						queue: null,
						caption: '',
						collapsed: null,
						rows: analyzing,
						startIndex,
						firstRow: 0,
						releasedHeight: 0,
						size: analyzing.length
					});
				}
				return groups;
			},
			totalRows() {
				return this.groups.reduce((count, group) => count + group.rows.length, 0);
			},
			canLoadMore() {
				return this.visibleCount < this.totalRows;
			},
			releasedCount() {
				return this.releasedLevel?.start ?? 0;
			},
			releasedLevel() {
				return this.released.length > 0 ? this.released[this.released.length - 1] : null;
			},
			firstKeptItemId() {
				return this.releasedLevel === null ? null : this.itemIdAt(this.releasedCount);
			},
			visibleGroups() {
				const first = this.releasedCount;
				const last = this.visibleCount;
				const visible = [];
				for (const group of this.groups) {
					if (group.startIndex > last || group.startIndex === last && group.rows.length > 0) {
						break;
					}
					const end = group.startIndex + group.rows.length;
					if (first > 0 && end <= first) {
						continue;
					}
					const firstRow = Math.max(0, first - group.startIndex);
					const holdsFirst = group.startIndex <= first && first < end;
					visible.push({
						...group,
						rows: group.rows.slice(firstRow, last - group.startIndex),
						firstRow,
						releasedHeight: holdsFirst ? this.releasedLevel?.rowsHeight ?? 0 : 0
					});
				}
				return visible;
			}
		},
		watch: {
			firstKeptItemId(itemId) {
				if (itemId !== null && itemId !== this.releasedLevel?.itemId) {
					this.rebaseReleased();
				}
			}
		},
		methods: {
			groupTestId(group) {
				return group.queue === null ? 'disk-docked-uploader-pending-group' : `disk-docked-uploader-queue-group-${group.queue.queueId}`;
			},
			awaitsBizProcParams(queue) {
				return disk_dockedUploader_internal_model.needsBizProcParams(queue.queueId, this.queuesNeedingBizProcParams, this.queuesWaitingForBizProcParams);
			},
			listLabel(group) {
				if (group.caption === '') {
					return null;
				}
				return main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_QUEUE_ROWS', {
					'#QUEUE#': group.caption
				}) ?? null;
			},
			toggleRows(queueId) {
				this.collapsedQueueIds = this.collapsedQueueIds.includes(queueId) ? this.collapsedQueueIds.filter(id => id !== queueId) : [...this.collapsedQueueIds, queueId];
			},
			rebaseReleased() {
				const indexes = new Map();
				this.groups.forEach(group => {
					group.rows.forEach((row, offset) => indexes.set(row.itemId, group.startIndex + offset));
				});
				const levels = [];
				for (const level of this.released) {
					const start = indexes.get(level.itemId);
					if (start !== undefined && start > (levels.length > 0 ? levels[levels.length - 1].start : 0)) {
						levels.push({
							...level,
							start
						});
					}
				}
				this.changeReleased(levels, this.rowElement(this.releasedCount));
				void this.$nextTick(() => this.handleScroll());
			},
			focusedSpan() {
				const container = this.$refs.container;
				const active = document.activeElement;
				if (!active || !container.contains(active)) {
					return null;
				}
				const row = active.closest(ROW_SELECTOR);
				if (row) {
					const index = Number(row.dataset.row);
					return {
						first: index,
						last: index
					};
				}
				const group = active.closest(GROUP_SELECTOR);
				if (group) {
					return {
						first: Number(group.dataset.end) - 1,
						last: Number(group.dataset.start)
					};
				}
				return null;
			},
			focusBoundAbove(limit) {
				const focus = this.focusedSpan();
				if (focus === null) {
					return Infinity;
				}
				const near = this.rowElement(focus.first + FOCUS_HOLD_ROWS);
				return !near || this.contentOffset(near) >= limit ? focus.first : Infinity;
			},
			focusBoundBelow(limit) {
				const focus = this.focusedSpan();
				if (focus === null) {
					return -Infinity;
				}
				const near = this.stepOffset(Math.max(0, focus.last - FOCUS_HOLD_ROWS));
				return near === null || near <= limit ? focus.last : -Infinity;
			},
			letFocusGo(container, first, last) {
				const focus = this.focusedSpan();
				if (focus !== null && (focus.first < first || focus.last >= last)) {
					container.focus({
						preventScroll: true
					});
				}
			},
			itemIdAt(index) {
				const group = this.groups.find(candidate => index >= candidate.startIndex && index < candidate.startIndex + candidate.rows.length);
				return group ? group.rows[index - group.startIndex].itemId : '';
			},
			rowElement(index) {
				const container = this.$refs.container;
				return container.querySelector(`[data-row="${index}"]`);
			},
			contentOffset(element) {
				const container = this.$refs.container;
				return element.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
			},
			changeReleased(released, anchor) {
				const before = anchor?.getBoundingClientRect().top ?? 0;
				this.released = released;
				if (anchor === null) {
					return;
				}
				void this.$nextTick(() => {
					const container = this.$refs.container;
					if (!container || !anchor.isConnected) {
						return;
					}
					const shift = anchor.getBoundingClientRect().top - before;
					if (Math.abs(shift) >= 1) {
						container.scrollTop += shift;
					}
				});
			},
			releaseAbove(container) {
				const contentStart = container.firstElementChild;
				if (!contentStart) {
					return;
				}
				const limit = container.scrollTop - RELEASE_THRESHOLD;
				const start = this.contentOffset(contentStart);
				const currentGroup = this.rowElement(this.releasedCount)?.closest(GROUP_SELECTOR) ?? null;
				const bound = this.focusBoundAbove(limit);
				const levels = [];
				let anchor = null;
				for (let next = this.releasedCount + WINDOW_STEP; next < this.visibleCount; next += WINDOW_STEP) {
					const row = this.rowElement(next);
					const group = row?.closest(GROUP_SELECTOR);
					const rows = row?.closest(ROWS_SELECTOR);
					if (!row || !group || !rows) {
						break;
					}
					const offset = this.contentOffset(row);
					if (offset >= limit || next > bound) {
						break;
					}
					const rowsStart = this.contentOffset(rows) - (group === currentGroup ? this.releasedLevel?.rowsHeight ?? 0 : 0);
					levels.push({
						start: next,
						groupsHeight: this.contentOffset(group) - start,
						rowsHeight: offset - rowsStart,
						offset,
						itemId: this.itemIdAt(next)
					});
					anchor = row;
				}
				if (levels.length > 0) {
					this.letFocusGo(container, levels[levels.length - 1].start, Infinity);
					this.changeReleased([...this.released, ...levels], anchor);
				}
			},
			keptLevels(container) {
				const limit = container.scrollTop - RELEASE_THRESHOLD / 2;
				let count = this.released.length;
				while (count > 0 && this.released[count - 1].offset > limit) {
					count--;
				}
				return count;
			},
			stepOffset(index) {
				const row = this.rowElement(index);
				if (row) {
					return this.contentOffset(row);
				}
				for (let level = this.released.length - 1; level >= 0; level--) {
					if (this.released[level].start <= index) {
						return this.released[level].offset;
					}
				}
				return null;
			},
			releaseBelow(container, keptLevels) {
				const limit = container.scrollTop + container.clientHeight + RELEASE_THRESHOLD + LOAD_MORE_THRESHOLD;
				const keptStart = keptLevels > 0 ? this.released[keptLevels - 1].start : 0;
				const floor = Math.max(INITIAL_WINDOW, Math.ceil((keptStart + 1) / WINDOW_STEP) * WINDOW_STEP);
				const bound = this.focusBoundBelow(limit);
				let count = Math.max(floor, Math.min(this.visibleCount, Math.ceil(this.totalRows / WINDOW_STEP) * WINDOW_STEP));
				while (count - WINDOW_STEP >= floor) {
					const offset = this.stepOffset(count - WINDOW_STEP);
					if (offset === null || offset <= limit || count - WINDOW_STEP <= bound) {
						break;
					}
					count -= WINDOW_STEP;
				}
				this.letFocusGo(container, 0, count);
				this.visibleCount = count;
			},
			handleScroll() {
				const container = this.$refs.container;
				if (!container) {
					return;
				}
				const kept = this.keptLevels(container);
				this.releaseBelow(container, kept);
				if (kept < this.released.length) {
					this.changeReleased(this.released.slice(0, kept), this.rowElement(this.releasedCount));
				} else {
					this.releaseAbove(container);
				}
				if (!this.canLoadMore) {
					return;
				}
				const reachedThreshold = container.scrollTop + container.clientHeight >= container.scrollHeight - LOAD_MORE_THRESHOLD;
				if (reachedThreshold) {
					this.visibleCount += WINDOW_STEP;
				}
			}
		},
		template: `
		<div
			ref="container"
			class="disk-docked-uploader-queue-list"
			tabindex="-1"
			data-testid="disk-docked-uploader-queue-list"
			@scroll="handleScroll"
		>
			<div
				v-if="releasedLevel !== null && releasedLevel.groupsHeight > 0"
				class="disk-docked-uploader-queue-released"
				aria-hidden="true"
				:style="{ height: releasedLevel.groupsHeight + 'px' }"
			/>
			<div
				v-for="group in visibleGroups"
				:key="group.key"
				class="disk-docked-uploader-queue-group"
				:data-testid="groupTestId(group)"
				:data-start="group.startIndex"
				:data-end="group.startIndex + group.size"
			>
				<QueueToolbar
					:queue="group.queue"
					:caption="group.caption"
					:rowsCollapsed="group.collapsed"
					:rowsLabel="listLabel(group) ?? ''"
					:awaitingParams="group.queue !== null && awaitsBizProcParams(group.queue)"
					@cancelQueue="$emit('cancelQueue', $event)"
					@cancelPending="$emit('cancelPending')"
					@toggleRows="toggleRows"
				/>
				<div
					v-if="group.releasedHeight > 0"
					class="disk-docked-uploader-queue-released"
					aria-hidden="true"
					:style="{ height: group.releasedHeight + 'px' }"
				/>
				<div
					v-if="group.rows.length > 0"
					class="disk-docked-uploader-queue-rows"
					role="list"
					:aria-label="listLabel(group)"
				>
					<QueueRow
						v-for="(item, offset) in group.rows"
						:key="item.itemId"
						:item="item"
						:index="group.startIndex + group.firstRow + offset"
						:data-row="group.startIndex + group.firstRow + offset"
						:aria-posinset="group.firstRow + offset + 1"
						:aria-setsize="group.size"
						@action="$emit('action', $event)"
					/>
				</div>
			</div>
		</div>
	`
	});

	exports.QueuePanel = QueuePanel;

})(this.BX.Disk.DockedUploaderInternal.Component = this.BX.Disk.DockedUploaderInternal.Component || {}, BX.Vue3, BX.Vue3.Pinia, BX, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Component, BX.Disk.DockedUploaderInternal.Component);
//# sourceMappingURL=queue-panel.bundle.js.map
