import { RelationTasksChip } from 'tasks.v2.component.fields.relation-tasks';
import { fieldHighlighter } from 'tasks.v2.lib.field-highlighter';
import { relatedTasksDialog } from 'tasks.v2.lib.relation-tasks-dialog';
import { relatedTasksMeta } from './related-tasks-meta';

// @vue/component
export const RelatedTasksChip = {
	components: {
		RelationTasksChip,
	},
	inject: {
		analytics: {},
		cardType: {},
		embedded: { default: false },
		taskId: {},
	},
	setup(): Object
	{
		return {
			relatedTasksMeta,
		};
	},
	methods: {
		handleAdd(targetNode: HTMLElement, onClose: Function): void
		{
			relatedTasksDialog.show({
				targetNode,
				taskId: this.taskId,
				onClose: () => {
					this.highlightField();
					onClose?.();
				},
				analyticsContext: {
					params: this.analytics,
					cardType: this.cardType,
					embedded: this.embedded,
				},
			});
		},
		highlightField(): void
		{
			void fieldHighlighter.setContainer(this.$root.$el).highlight(relatedTasksMeta.id);
		},
	},
	template: `
		<RelationTasksChip :meta="relatedTasksMeta" @add="handleAdd"/>
	`,
};
