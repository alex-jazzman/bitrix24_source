/**
 * @module im/messenger/provider/services/chat/title-update
 */
jn.define('im/messenger/provider/services/chat/title-update', (require, exports, module) => {
	async function updateCopilotTitle({ store, dialogId, title, send })
	{
		if (typeof title === 'string' && title.trim() === '')
		{
			return send();
		}

		const appliedTitle = jnComponent.convertHtmlEntities(title);
		const previousTitle = store.getters['dialoguesModel/getById'](dialogId)?.name;
		const previousChat = store.getters['dialoguesModel/copilotModel/getByDialogId'](dialogId)?.chats?.[0];
		const previousFlags = {
			titleIsCustom: previousChat?.titleIsCustom === true,
			titleIsDefault: previousChat?.titleIsDefault === true,
		};
		let confirmedTitle = null;
		let hasConfirmedManualTitle = previousFlags.titleIsCustom && !previousFlags.titleIsDefault;
		let hasNewerManualTitle = false;
		let ownFlagsPending = true;
		const observe = ({ type, payload }) => {
			if (!['dialoguesModel/copilotModel/update', 'dialoguesModel/copilotModel/add'].includes(type))
			{
				return;
			}
			const data = payload?.data;
			if (data?.dialogId !== dialogId)
			{
				return;
			}
			if (payload.actionName === 'updateTitleFlags')
			{
				if (ownFlagsPending)
				{
					ownFlagsPending = false;

					return;
				}
				if (typeof data.confirmedTitle === 'string'
					&& (!data.titleIsAutomatic || !hasConfirmedManualTitle))
				{
					confirmedTitle = data.confirmedTitle;
					hasConfirmedManualTitle ||= !data.titleIsAutomatic;
					hasNewerManualTitle ||= !data.titleIsAutomatic;
				}
			}
		};
		const unsubscribe = store.subscribe(observe, { prepend: true });

		const restore = async () => {
			if (store.getters['dialoguesModel/getById'](dialogId)?.name !== appliedTitle)
			{
				return;
			}
			if (confirmedTitle !== null)
			{
				await store.dispatch('dialoguesModel/update', { dialogId, fields: { name: confirmedTitle } });

				return;
			}
			const restored = await store.dispatch('dialoguesModel/copilotModel/restoreTitleFlags', {
				dialogId, expectedTitle: appliedTitle, ...previousFlags,
			});
			if (restored && store.getters['dialoguesModel/getById'](dialogId)?.name === appliedTitle)
			{
				await store.dispatch('dialoguesModel/update', {
					dialogId, fields: { name: confirmedTitle ?? previousTitle },
				});
			}
		};

		try
		{
			const flagsUpdate = store.dispatch('dialoguesModel/copilotModel/updateTitleFlags', {
				dialogId, titleIsCustom: true, titleIsDefault: false,
			});
			ownFlagsPending = false;
			await flagsUpdate;
			if (!hasNewerManualTitle)
			{
				await store.dispatch('dialoguesModel/update', { dialogId, fields: { name: title } });
			}

			const result = await send();
			if (result.error())
			{
				await restore();
			}

			return result;
		}
		catch (error)
		{
			await restore();
			throw error;
		}
		finally
		{
			unsubscribe();
		}
	}

	module.exports = { updateCopilotTitle };
});
