/**
 * @module im/messenger/provider/pull/dialog/copilot-title
 */
jn.define('im/messenger/provider/pull/dialog/copilot-title', (require, exports, module) => {
	function getRenameFlags(params, canApply)
	{
		if (typeof params.isDefault === 'boolean' && !canApply)
		{
			return params.isDefault ? null : { titleIsCustom: true, titleIsDefault: false, skipName: true };
		}

		return { titleIsCustom: true, titleIsDefault: params.isDefault === true, skipName: false };
	}

	function getMetadataFlags(params)
	{
		const flags = {};
		if (typeof params.titleIsCustom === 'boolean')
		{
			flags.titleIsCustom = params.titleIsCustom;
		}
		if (typeof params.titleIsDefault === 'boolean')
		{
			flags.titleIsDefault = params.titleIsDefault;
		}
		if (Object.keys(flags).length === 0)
		{
			return { titleIsCustom: true, titleIsDefault: false };
		}

		return flags;
	}

	async function applyCopilotRename(store, dialogId, params)
	{
		const flags = getRenameFlags(params, store.getters['dialoguesModel/copilotModel/canApplyDefaultTitle'](dialogId));
		if (!flags)
		{
			return;
		}
		let ownFlagsPending = true;
		let newerTerminal = false;
		const unsubscribe = store.subscribe(({ type, payload }) => {
			if (!['dialoguesModel/copilotModel/update', 'dialoguesModel/copilotModel/add'].includes(type)
				|| payload?.data?.dialogId !== dialogId || payload.actionName !== 'updateTitleFlags')
			{
				return;
			}
			if (ownFlagsPending)
			{
				ownFlagsPending = false;

				return;
			}
			const chat = payload.data.fields?.chats?.find((item) => item.dialogId === dialogId);
			if (chat?.titleIsCustom === true && chat?.titleIsDefault === false)
			{
				newerTerminal = true;
			}
		}, { prepend: true });
		try
		{
			const flagsUpdate = store.dispatch('dialoguesModel/copilotModel/updateTitleFlags', {
				dialogId, ...flags,
				...(params.isDefault !== true ? {
					confirmedTitle: params.name, titleIsAutomatic: params.isDefault === false,
				} : {}),
			});
			ownFlagsPending = false;
			await flagsUpdate;
			if (!flags.skipName && !newerTerminal
				&& (!flags.titleIsDefault || store.getters['dialoguesModel/copilotModel/canApplyDefaultTitle'](dialogId)))
			{
				await store.dispatch('dialoguesModel/update', { dialogId, fields: { name: params.name } });
			}
		}
		finally
		{
			unsubscribe();
		}
	}

	async function applyCopilotMetadata(store, dialogId, params)
	{
		if (typeof params.name === 'string' && params.titleIsCustom === true
			&& typeof params.titleIsDefault === 'boolean')
		{
			await applyCopilotRename(store, dialogId, {
				name: params.name,
				...(typeof params.isDefault === 'boolean' ? { isDefault: params.isDefault } : {}),
			});

			return;
		}
		await store.dispatch('dialoguesModel/copilotModel/updateTitleFlags', {
			dialogId, ...getMetadataFlags(params),
		});
	}

	module.exports = { getRenameFlags, getMetadataFlags, applyCopilotRename, applyCopilotMetadata };
});
