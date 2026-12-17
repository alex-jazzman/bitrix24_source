import { BBCodeNodeScheme, type BBCodeNodeSchemeOptions } from './node-scheme';

export class BBCodeNewLineScheme extends BBCodeNodeScheme
{
	constructor(options: Omit<BBCodeNodeSchemeOptions, 'name'> = {})
	{
		super({ ...options, name: ['#linebreak'] });
	}
}
