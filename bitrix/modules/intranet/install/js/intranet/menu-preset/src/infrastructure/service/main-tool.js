import { ajax } from 'main.core';
import type { MainToolSelection } from '../../model/picker/types';

export class MainToolService
{
	static apply(selection: MainToolSelection): Promise
	{
		return ajax.runAction('intranet.v2.MainTool.apply', {
			method: 'POST',
			timeout: 30,
			json: selection,
		});
	}
}
