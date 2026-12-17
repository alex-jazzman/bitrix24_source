import { BBCodeNodeScheme, type BBCodeNodeSchemeOptions } from './node-scheme';

export class BBCodeTextScheme extends BBCodeNodeScheme
{
	constructor(options: Omit<BBCodeNodeSchemeOptions, 'name'> = {})
	{
		super({ ...options, name: ['#text'] });
	}
}
