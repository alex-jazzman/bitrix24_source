export class EmojiSearchLoadError extends Error
{
	transient: boolean;

	constructor(message: string, transient: boolean)
	{
		super(message);
		this.transient = transient;
	}
}
