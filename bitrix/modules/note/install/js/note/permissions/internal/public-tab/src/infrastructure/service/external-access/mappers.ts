import { type ExternalAccessState } from '../../../model/external-access/types';
import { type ExternalAccessDto } from './types';

/**
 * Only one direction lives here. The body of a write is one changed key beside the confirmed state,
 * and the one place that puts it together is `WriteExternalAccess`.
 */
export function mapDtoToModel(dto: ExternalAccessDto | null): ExternalAccessState
{
	return {
		isEnabled: dto?.isEnabled === true,
		url: dto?.url ?? null,
		expiresAt: dto?.expiresAt ?? null,
		hasPassword: dto?.hasPassword === true,
	};
}
