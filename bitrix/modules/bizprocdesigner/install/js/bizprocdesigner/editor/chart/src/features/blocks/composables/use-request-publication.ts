import { Loc, Page, Type } from 'main.core';
import { computed, ref } from 'ui.vue3';

import { BLOCK_TOAST_TYPES, diagramStore } from '../../../entities/blocks';
import { editorAPI } from '../../../shared/api';
import { useToastStore } from '../../../shared/stores';
import { getBackToListUrl, handleResponseError } from '../../../shared/utils';
import { PublicationRequestPopup } from '../ui/publication-request-popup/publication-request-popup.ts';

export function useRequestPublication(readonly)
{
	const diagram = diagramStore();
	const toastStore = useToastStore();
	const isChecking = ref(false);
	const isPopupOpen = ref(false);
	const isDisabled = computed(() => (
		readonly() || diagram.isWriteLocked || diagram.isPublishing || isChecking.value || isPopupOpen.value
	));

	const finishEditing = async () => {
		diagram.flushPendingDraftSave();
		if (!await diagram.saveDraftWithStatus())
		{
			return false;
		}

		if (diagram.hasLease && !await diagram.releaseTemplateLease())
		{
			return false;
		}

		Page.redirect(getBackToListUrl());

		return true;
	};

	const requestPublication = async () => {
		if (isDisabled.value || diagram.canPublish || diagram.isEditorReadonly)
		{
			return;
		}

		isChecking.value = true;
		toastStore.clearAllOfType(BLOCK_TOAST_TYPES.ACTIVITY_PUBLIC_ERROR);
		try
		{
			diagram.flushPendingDraftSave();
			if (!await diagram.saveDraftWithStatus())
			{
				return;
			}

			await editorAPI.publicationPreflight({ templateId: diagram.templateId });
			isPopupOpen.value = true;
			isChecking.value = false;
			await PublicationRequestPopup.open({
				templateId: diagram.templateId,
				onSend: (recipientId, comment) => editorAPI.requestPublication({
					templateId: diagram.templateId,
					recipientId,
					comment,
				}),
				onExit: finishEditing,
			});
		}
		catch (error)
		{
			const refusal = error;
			if (!diagram.handlePublicationFailure(refusal))
			{
				if (Type.isArrayFilled(refusal.data?.activityErrors))
				{
					toastStore.addCustom(
						Loc.getMessage('BIZPROCDESIGNER_EDITOR_PUBLISH_ERROR_TOAST') ?? '',
						BLOCK_TOAST_TYPES.ACTIVITY_PUBLIC_ERROR,
					);
				}

				handleResponseError(refusal);
			}
		}
		finally
		{
			isChecking.value = false;
			isPopupOpen.value = false;
		}
	};

	return { isChecking, isDisabled, requestPublication };
}
