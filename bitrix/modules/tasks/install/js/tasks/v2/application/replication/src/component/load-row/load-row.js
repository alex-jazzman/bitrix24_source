/**
 * Bottom "Workload" row - the schedule number strip (SCHEDULE column, outside pagination).
 * Mounted on the server anchor `[data-replication-workload]`; the columns follow the same
 * buckets of the aggregate slice (`store.state.load.buckets`) as the period headers and the
 * schedule cells, so the numbers align with the task-instance columns. The aggregate label
 * ("Workload" + summary) lives separately in the NAME column ({@see LoadLabel}).
 */
// @vue/component
export const LoadRow = {
	name: 'ReplicationLoadRow',
	props: {
		store: {
			type: Object,
			required: true,
		},
	},
	computed: {
		buckets(): Object[]
		{
			return this.store.state.load.buckets ?? [];
		},
		maxTotal(): number
		{
			return this.buckets.reduce((max: number, bucket: Object) => Math.max(max, bucket.total ?? 0), 0);
		},
		gridStyle(): Object
		{
			return {
				gridTemplateColumns: `repeat(${Math.max(this.buckets.length, 1)}, minmax(0, 1fr))`,
			};
		},
	},
	methods: {
		heatClass(total: number): string
		{
			if (!total || total <= 0)
			{
				return '--h0';
			}

			const ratio = this.maxTotal > 0 ? total / this.maxTotal : 0;
			if (ratio <= 0.55)
			{
				return '--h1';
			}

			return ratio <= 0.82 ? '--h2' : '--h3';
		},
	},
	template: `
		<div v-if="buckets.length > 0" class="tasks-replication-load-row__strip" :style="gridStyle">
			<div
				v-for="(bucket, index) in buckets"
				:key="bucket.key ?? index"
				class="tasks-replication-load-row__num"
				:class="heatClass(bucket.total)"
			>{{ bucket.total ?? 0 }}</div>
		</div>
	`,
};
