import { type MarkdownFailureStatus } from '../../model/result/result';

export class FormatFailure extends Error
{
	readonly status: MarkdownFailureStatus;

	constructor(status: MarkdownFailureStatus)
	{
		super(status);
		this.status = status;
	}
}
