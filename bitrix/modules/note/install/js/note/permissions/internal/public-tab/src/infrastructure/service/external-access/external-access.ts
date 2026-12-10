import { getNoteClient } from 'note.client';
import { type ExternalAccessSaveFields, type ExternalAccessState } from '../../../model/external-access/types';
import { mapDtoToModel } from './mappers';
import { type ExternalAccessDto } from './types';

export type ServiceResult<T> = [null, T] | [Error, null];

// `discard` of the controller is deliberately absent: the window no longer leaves a draft record
// behind, so there is nothing to take away.
const ACTION = Object.freeze({
	Get: 'note.infrastructure.ExternalAccessController.get',
	Save: 'note.infrastructure.ExternalAccessController.save',
});

function toError(error: unknown): Error
{
	return error instanceof Error ? error : new Error(String(error));
}

export class ExternalAccessService
{
	static async get(collectionId: number): Promise<ServiceResult<ExternalAccessState>>
	{
		try
		{
			const dto = await getNoteClient().run<ExternalAccessDto | null>(ACTION.Get, { collectionId });

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [toError(error), null];
		}
	}

	static async save(
		collectionId: number,
		fields: ExternalAccessSaveFields,
	): Promise<ServiceResult<ExternalAccessState>>
	{
		try
		{
			const dto = await getNoteClient().run<ExternalAccessDto | null>(
				ACTION.Save,
				{ collectionId, ...fields },
			);

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [toError(error), null];
		}
	}
}
