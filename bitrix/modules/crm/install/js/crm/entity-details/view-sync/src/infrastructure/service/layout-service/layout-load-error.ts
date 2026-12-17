export class LayoutLoadError extends Error
{
	code: string;

	constructor(code: string, message: string = '')
	{
		super(message || code);
		this.name = 'LayoutLoadError';
		this.code = code;
	}
}
