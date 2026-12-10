import { getNoteClient } from 'note.client';
import { PermissionsKind, type PermissionsKindValue } from '../../../const';
import { type GrantsByLevel, type PermissionsModel } from '../../../model/permissions/types';
import { mapCollectionDtoToModel, mapDtoToModel, mapModelToDto } from './mappers';
import { type CollectionDto, type CollectionModel, type PermissionsDto } from './types';

export type ServiceResult<T> = [null, T] | [Error, null];

const ACTION = Object.freeze({
	CollectionLoad: 'note.infrastructure.CollectionController.getPermissions',
	CollectionSave: 'note.infrastructure.CollectionController.savePermissions',
	CollectionCreate: 'note.infrastructure.CollectionController.create',
	CollectionUpdate: 'note.infrastructure.CollectionController.update',
	CollectionDelete: 'note.infrastructure.CollectionController.delete',
	DocumentLoad: 'note.infrastructure.DocumentController.getPermissions',
	DocumentSave: 'note.infrastructure.DocumentController.savePermissions',
});

function toError(error: unknown): Error
{
	return error instanceof Error ? error : new Error(String(error));
}

export class PermissionsService
{
	static async load(kind: PermissionsKindValue, targetId: number): Promise<ServiceResult<PermissionsModel>>
	{
		const action = kind === PermissionsKind.Collection ? ACTION.CollectionLoad : ACTION.DocumentLoad;
		try
		{
			const dto = await getNoteClient().run<PermissionsDto | null>(action, { id: targetId });

			return [null, mapDtoToModel(dto ?? {})];
		}
		catch (error)
		{
			return [toError(error), null];
		}
	}

	static async save(
		kind: PermissionsKindValue,
		targetId: number,
		byLevel: GrantsByLevel,
	): Promise<ServiceResult<true>>
	{
		const action = kind === PermissionsKind.Collection ? ACTION.CollectionSave : ACTION.DocumentSave;
		try
		{
			await getNoteClient().run(action, { id: targetId, ...mapModelToDto(kind, byLevel) });

			return [null, true];
		}
		catch (error)
		{
			return [toError(error), null];
		}
	}

	static async create(name: string, position: number = 0): Promise<ServiceResult<CollectionModel>>
	{
		try
		{
			const dto = await getNoteClient().run<CollectionDto | null>(ACTION.CollectionCreate, { name, position });
			const collection = mapCollectionDtoToModel(dto, name);
			if (!collection)
			{
				return [new Error('note.permissions: collection create returned no id'), null];
			}

			return [null, collection];
		}
		catch (error)
		{
			return [toError(error), null];
		}
	}

	static async update(collectionId: number, name: string): Promise<ServiceResult<true>>
	{
		try
		{
			await getNoteClient().run(ACTION.CollectionUpdate, { id: collectionId, name });

			return [null, true];
		}
		catch (error)
		{
			return [toError(error), null];
		}
	}

	static async delete(collectionId: number): Promise<ServiceResult<true>>
	{
		try
		{
			await getNoteClient().run(ACTION.CollectionDelete, { id: collectionId });

			return [null, true];
		}
		catch (error)
		{
			return [toError(error), null];
		}
	}
}
