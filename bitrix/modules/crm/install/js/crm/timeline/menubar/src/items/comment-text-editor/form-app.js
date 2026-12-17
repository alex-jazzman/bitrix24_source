import { BitrixVue, markRaw } from 'ui.vue3';

type CommentFormAppParams = {
	host: HTMLElement,
	config: Object,
	editorEvents: Object,
	collapsed: boolean,
	onUploadStateChange(isUploading: boolean): void,
};

export type CommentFormRoot = {
	$refs: { textArea: ?Object },
	$nextTick(): Promise<void>,
	recreate(): void,
	setDisabled(value: boolean): void,
	setCollapsed(value: boolean): void,
};

export function createCommentFormApp(
	CommentTextArea: Object,
	params: CommentFormAppParams,
): { app: Object, root: CommentFormRoot }
{
	const config = markRaw(params.config);
	const editorEvents = markRaw(params.editorEvents);

	const app = BitrixVue.createApp({
		name: 'CrmTimelineMenuBarCommentForm',
		components: {
			CommentTextArea,
		},
		data(): Object
		{
			return {
				config,
				editorEvents,
				disabled: false,
				collapsed: params.collapsed === true,
				instanceKey: 1,
			};
		},
		methods: {
			// the new key mounts a fresh text area, it is created enabled because both changes are rendered at once
			recreate(): void
			{
				this.disabled = false;
				this.instanceKey++;
			},
			setDisabled(value: boolean): void
			{
				this.disabled = value;
			},
			setCollapsed(value: boolean): void
			{
				this.collapsed = value;
			},
			onUploadStateChange(isUploading: boolean): void
			{
				params.onUploadStateChange(isUploading);
			},
		},
		// language=Vue
		template: `
			<CommentTextArea
				:key="instanceKey"
				ref="textArea"
				:config="config"
				:disabled="disabled"
				:editor-events="editorEvents"
				:collapsed="collapsed"
				layout="message"
				@upload-state-change="onUploadStateChange"
			/>
		`,
	});

	const root = app.mount(params.host);

	return { app, root };
}
