import 'ui.info-helper';
import { Type } from 'main.core';
import { UserSelector, type UserSelectorParams } from './user-selector';

export class FieldFactory
{
	static createUserSelector(userSelectorParams: UserSelectorParams): UserSelector
	{
		// eslint-disable-next-line no-param-reassign
		userSelectorParams.encodeValue = (value) => {
			if (!Type.isNil(value.id))
			{
				return value.id === 'all-users' ? 'UA' : value.type + value.id.toString().split(':')[0];
			}

			return null;
		};

		// eslint-disable-next-line no-param-reassign
		userSelectorParams.decodeValue = (value) => {
			if (value === 'UA')
			{
				return {
					type: 'AU',
					id: '',
				};
			}

			const arr = userSelectorParams.enableDepartments
				? value.match(/^(U|DR|D)(\d+)/)
				: value.match(/^(U)(\d+)/);

			if (!Type.isArray(arr))
			{
				return {
					type: null,
					id: null,
				};
			}

			return {
				type: arr[1],
				id: arr[2],
			};
		};

		if (Type.isObject(userSelectorParams.values))
		{
			// eslint-disable-next-line no-param-reassign
			userSelectorParams.values = Object.values(userSelectorParams.values);
		}

		return new UserSelector(userSelectorParams);
	}
}
