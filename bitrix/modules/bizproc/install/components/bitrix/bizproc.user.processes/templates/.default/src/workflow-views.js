import { Label, LabelSize, LabelStyle } from 'ui.system.label';
import { Text as TypographyText } from 'ui.system.typography';

import { Task, InlineTaskView } from 'bizproc.task';
import { WorkflowFaces } from 'bizproc.workflow.faces';
import { Summary } from 'bizproc.workflow.faces.summary';
import { WorkflowResult } from 'bizproc.workflow.result';

/**
 * The views a row of the list is drawn with. The renderer is handed them rather than importing them itself:
 * the harness of the unit tests of a template cannot reach the namespaces of these extensions, so a case gives
 * the renderer views of its own.
 */
export type WorkflowViews = {
	Task: typeof Task,
	InlineTaskView: typeof InlineTaskView,
	WorkflowFaces: typeof WorkflowFaces,
	Summary: typeof Summary,
	WorkflowResult: typeof WorkflowResult,
	Label: typeof Label,
	LabelSize: typeof LabelSize,
	LabelStyle: typeof LabelStyle,
	Typography: typeof TypographyText,
};

export function getWorkflowViews(): WorkflowViews
{
	return {
		Task,
		InlineTaskView,
		WorkflowFaces,
		Summary,
		WorkflowResult,
		Label,
		LabelSize,
		LabelStyle,
		Typography: TypographyText,
	};
}
