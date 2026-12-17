import { BBCodeNodeScheme, type BBCodeNodeSchemeOptions } from './node-scheme';

export class BBCodeTabScheme extends BBCodeNodeScheme
{
	constructor(options: Omit<BBCodeNodeSchemeOptions, 'name'> = {})
	{
		super({ ...options, name: ['#tab'] });
	}
}
