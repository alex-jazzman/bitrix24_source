import { ajax } from 'main.core';
import { mapConfigDto, mapConfigError } from './mappers';
import { type CommentEditorConfig, type CommentEditorConfigDto, type CommentEditorConfigParams } from './types';

const GET_CONFIG_ACTION = 'crm.timeline.commenteditor.getConfig';

export async function fetchCommentEditorConfig(params: CommentEditorConfigParams): Promise<CommentEditorConfig>
{
	try
	{
		const response: { data: CommentEditorConfigDto } = await ajax.runAction(GET_CONFIG_ACTION, {
			data: {
				ownerTypeId: params.ownerTypeId,
				ownerId: params.ownerId,
				commentId: params.commentId,
			},
		});

		return mapConfigDto(response.data);
	}
	catch (response)
	{
		throw mapConfigError(response);
	}
}
