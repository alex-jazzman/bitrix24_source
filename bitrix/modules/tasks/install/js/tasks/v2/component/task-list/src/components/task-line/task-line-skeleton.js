import { BLine, BCircle } from 'ui.system.skeleton.vue';
import './task-line.css';

// @vue/component
export const TaskLineSkeleton = {
	components: {
		BLine,
		BCircle,
	},
	inject: {
		fields: {},
	},
	props: {
		isSubTask: {
			type: Boolean,
			default: false,
		},
		isLastSubTask: {
			type: Boolean,
			default: false,
		},
	},
	computed: {
		sideIconClass(): string
		{
			return this.isLastSubTask ? '--last' : '--side';
		},
	},
	template: `
		<div
			class="tasks-task-line-row --skeleton"
			:class="{ '--sub-task': isSubTask, '--last': isLastSubTask }"
			aria-hidden="true"
		>
			<div class="tasks-task-line-title-container-wrapper" :class="{ '--sub-task': isSubTask }" aria-hidden="true">
				<div v-if="isSubTask" class="tasks-task-line-side-icon" :class="sideIconClass"/>
				<BLine class="tasks-task-line-skeleton-title" :width="200" :height="10"/>
			</div>
			<div class="tasks-task-line-fields">
				<div v-if="fields.has('responsible')" class="tasks-task-line-field" aria-hidden="true">
					<BCircle :size="24" style="margin-left: 2px"/>
				</div>
				<div v-if="fields.has('deadline')" class="tasks-task-line-field" aria-hidden="true">
					<BLine :width="80" :height="12" style="margin: 0 10px"/>
				</div>
				<div v-if="fields.has('gantt')" class="tasks-task-line-field" aria-hidden="true">
					<BLine :width="80" :height="12" style="margin: 0 10px"/>
				</div>
			</div>
			<div class="tasks-task-line-more" aria-hidden="true">
				<BCircle :size="20"/>
			</div>
		</div>
	`,
};
