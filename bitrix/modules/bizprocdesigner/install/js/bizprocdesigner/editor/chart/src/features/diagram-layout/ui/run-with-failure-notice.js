/**
 * Phrase of a run that threw. The history snapshot is the only step of a run past the write into
 * the model, so a throw leaves the diagram arranged with no step to undo it by.
 */
export const RUN_FAILED_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_DIAGRAM_LAYOUT_ERROR_HISTORY';

/**
 * Every way into a layout command ends here. Every outcome of a completed run is reported by the
 * run itself; a throw is not, and left alone it would reject the call with no notice of a result
 * the user cannot undo.
 */
export async function runWithFailureNotice(
	run: () => Promise<mixed>,
	notice: (messageId: string) => void,
): Promise<void>
{
	try
	{
		await run();
	}
	catch
	{
		notice(RUN_FAILED_MESSAGE_ID);
	}
}
