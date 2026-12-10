import isMergeableKey from '../../internal/is-mergeable-key';
import Type from '../type';

export default function merge(current: any, target: any): any
{
	return Object.entries(target).reduce((acc, [key, value]) => {
		if (!isMergeableKey(key))
		{
			return acc;
		}

		if (!Type.isDomNode(acc[key]) && Type.isObjectLike(acc[key]) && Type.isObjectLike(value))
		{
			acc[key] = merge(acc[key], value);

			return acc;
		}

		acc[key] = value;

		return acc;
	}, current);
}
