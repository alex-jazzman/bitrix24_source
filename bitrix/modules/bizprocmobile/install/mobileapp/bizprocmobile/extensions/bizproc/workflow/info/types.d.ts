/**
 * Props of WorkflowInfo.open: a link or a screen addresses either a workflow (string id)
 * or one of its tasks (numeric id), and never both.
 */
type WorkflowInfoProps = {
	uid?: string | null;
	title?: string | null;
	workflowId?: string | null;
	taskId?: number | null;
	targetUserId?: number | null;
	readOnlyTimeline?: boolean | null;
	showNotifications?: boolean | null;
	presentation?: Presentation | null;
	canOpenInDefault?: boolean | null;
}

export { WorkflowInfoProps };
