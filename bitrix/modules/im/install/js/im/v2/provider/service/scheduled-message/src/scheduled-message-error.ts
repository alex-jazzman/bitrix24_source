export class ScheduledMessageError extends Error
{
	code: string;

	constructor(code: string)
	{
		super(`ScheduledMessage: ${code}`);
		this.code = code;
	}
}
