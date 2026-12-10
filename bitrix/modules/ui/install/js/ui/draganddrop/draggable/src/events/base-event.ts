import { BaseEvent as CoreBaseEvent } from 'main.core.events';

export default class BaseEvent<DataType = Record<string, any>> extends CoreBaseEvent<DataType>
{
	declare data: DataType;

	constructor(data: DataType)
	{
		super({ data });
	}
}
