type InitialTask = {
	templateId?: number,
	requireResult?: boolean,
};

export function getInitialRequireResult(
	initialTask: InitialTask,
	defaultRequireResult: boolean,
	isRequiredResultAvailable: boolean,
): boolean
{
	if (!isRequiredResultAvailable)
	{
		return false;
	}

	if (initialTask.templateId && initialTask.requireResult !== undefined)
	{
		return initialTask.requireResult;
	}

	return defaultRequireResult;
}
