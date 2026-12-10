/**
 * @module vibecode/catalog/src/item-actions-controller
 */
jn.define('vibecode/catalog/src/item-actions-controller', (require, exports, module) => {
	const { inAppUrl } = require('in-app-url');
	const { Haptics } = require('haptics');
	const { Loc } = require('loc');
	const { requireLazy } = require('require-lazy');
	const { showErrorToast, showToast } = require('toast');
	const { Icon } = require('assets/icons');
	const { PopupMenu, PopupMenuPosition } = require('ui-system/popups/popup-menu');
	const { Logger, LogType } = require('utils/logger');
	const VibeCodeAppOpenerAnalytics = require('vibecode/app-opener');
	const { VibeCodeAppOpener } = VibeCodeAppOpenerAnalytics;
	const { CATALOG_SELECTION, VIBECODE_MENU_SECTION_CODE } = require('vibecode/catalog/src/const');
	const {
		normalizeAbsoluteUrl,
		normalizePositiveInteger,
	} = require('vibecode/catalog/src/utils');

	const logger = new Logger([LogType.ERROR]);
	const viewedCatalogCards = new Set();

	class VibeCodeCatalogItemActionsController
	{
		constructor(renderer)
		{
			this.renderer = renderer;
			this.vibeCodeItemPopupMenu = null;
			this.pendingFavoriteGuards = new Map();
			this.pendingFavoriteActions = new Map();
			this.reactionStates = new Map();
			this.chatOpeningItemIds = new Set();
			this.newAppsCountHiddenStates = new Map();
			this.isDisposed = false;
		}

		dispose()
		{
			this.isDisposed = true;
			this.pendingFavoriteGuards.clear();
			this.pendingFavoriteActions.clear();
			this.reactionStates.clear();
			this.chatOpeningItemIds.clear();
			this.newAppsCountHiddenStates.clear();
			this.vibeCodeItemPopupMenu?.hide?.();
			this.vibeCodeItemPopupMenu = null;
		}

		handleItemClick = (itemId, itemData = null, itemParams = {}) => {
			const resolvedItem = this.resolveItem(itemId, itemData);
			const analyticsSelection = itemParams?.analyticsSelection ?? null;
			if (this.isItemClickOpensChat())
			{
				this.openVibeCodeItemChat(resolvedItem, analyticsSelection);

				return;
			}

			this.openVibeCodeItem(resolvedItem, analyticsSelection);
		};

		handleItemActionClick = (itemId, itemData = null, itemParams = {}) => {
			const resolvedItem = this.resolveItem(itemId, itemData);

			this.showVibeCodeItemMenu(
				resolvedItem,
				itemParams?.targetRef ?? null,
				itemParams?.analyticsSelection ?? null,
			);
		};

		handleShelfFavoriteClick = (itemId, itemData = null) => {
			if (this.renderer.getProvider().getPreviewUserId() !== null)
			{
				return;
			}

			this.toggleVibeCodeItemFavorite(this.resolveItem(itemId, itemData), true);
		};

		handleItemLongClick = (itemId, itemData = null, itemParams = {}) => {
			const resolvedItem = this.resolveItem(itemId, itemData);
			if (!resolvedItem)
			{
				return;
			}

			Haptics.impactLight();
			this.showVibeCodeItemMenu(
				resolvedItem,
				itemParams?.targetRef ?? null,
				itemParams?.analyticsSelection ?? null,
			);
		};

		resolveItem(itemId, itemData = null)
		{
			return (itemData && typeof itemData === 'object')
				? itemData
				: ((itemId && typeof itemId === 'object') ? itemId : null)
			;
		}

		getAnalyticsSource(analyticsSelection = null)
		{
			const selection = analyticsSelection
				?? this.renderer.getRequestContext?.()?.selection
				?? this.renderer.getCatalogState?.()
				?? null
			;

			return VibeCodeAppOpenerAnalytics.catalogSource(selection);
		}

		handleCardsView(items = [], analyticsSelection = null)
		{
			if (this.isDisposed || !Array.isArray(items))
			{
				return;
			}

			const source = this.getAnalyticsSource(analyticsSelection);
			items.forEach((item) => {
				const appId = normalizePositiveInteger(item?.id);
				if (appId === null)
				{
					return;
				}

				const viewKey = `${appId}:${source.section}:${source.subSection}`;
				if (viewedCatalogCards.has(viewKey))
				{
					return;
				}

				viewedCatalogCards.add(viewKey);
				VibeCodeAppOpenerAnalytics.sendCatalogEvent('card_view', 'success', source, appId);
			});
		}

		openVibeCodeItem(item = null, analyticsSelection = null)
		{
			if (!item)
			{
				return;
			}

			const title = item?.title ?? this.renderer.getHeaderTitle();
			const catalogItemId = normalizePositiveInteger(item?.id);
			const source = this.getAnalyticsSource(analyticsSelection);

			if (this.canOpenVibeCodeItemAppPage(item))
			{
				this.handleSharedRecordOpenOutcome(
					() => VibeCodeAppOpener.open({ catalogItemId, title, source }),
				);

				return;
			}

			const openUrl = this.getVibeCodeItemOpenUrl(item);
			if (!openUrl)
			{
				return;
			}

			let launch = null;
			let navigationStarted = false;
			if (catalogItemId !== null)
			{
				launch = VibeCodeAppOpenerAnalytics.startCatalogLaunch(catalogItemId, source);
				this.handleSharedRecordOpenOutcome(
					() => VibeCodeAppOpener.recordOpen(catalogItemId),
					(outcome) => VibeCodeAppOpenerAnalytics.finishCatalogLaunch(
						launch,
						outcome?.isSuccess === true && navigationStarted ? 'success' : 'error',
					),
				);
			}

			try
			{
				inAppUrl.open(openUrl, { title });
				navigationStarted = true;
			}
			catch (error)
			{
				if (launch)
				{
					VibeCodeAppOpenerAnalytics.finishCatalogLaunch(launch, 'error');
				}
				throw error;
			}
		}

		canOpenVibeCodeItemAppPage(item = {})
		{
			const externalId = String(item?.externalId ?? '').trim();

			return externalId !== '' && normalizePositiveInteger(item?.id) !== null;
		}

		getVibeCodeItemOpenUrl(item = {})
		{
			return normalizeAbsoluteUrl(item?.viewUrl);
		}

		isItemClickOpensChat()
		{
			return this.renderer.isItemClickOpensChat?.() === true;
		}

		openVibeCodeItemChat(item = {}, analyticsSelection = null)
		{
			const appChatId = this.getVibeCodeItemAppChatId(item);
			if (appChatId === null)
			{
				this.openVibeCodeItem(item, analyticsSelection);

				return;
			}
			const catalogItemId = normalizePositiveInteger(item?.id);
			const launch = catalogItemId === null
				? null
				: VibeCodeAppOpenerAnalytics.startCatalogLaunch(
					catalogItemId,
					this.getAnalyticsSource(analyticsSelection),
					'chat_open',
				)
			;

			if (item?.appChatAccessible !== true)
			{
				if (launch)
				{
					VibeCodeAppOpenerAnalytics.finishCatalogLaunch(launch, 'error');
				}
				showErrorToast({
					message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_CHAT_UNAVAILABLE'),
				}, this.renderer.getParentWidget());

				return;
			}

			void this.openVibeCodeDialog(`chat${appChatId}`)
				.then(() => {
					if (launch)
					{
						VibeCodeAppOpenerAnalytics.finishCatalogLaunch(launch, 'success');
					}
				})
				.catch((error) => {
					if (launch)
					{
						VibeCodeAppOpenerAnalytics.finishCatalogLaunch(launch, 'error');
					}
					logger.error('[vibecode/catalog] failed to open the app chat', error);
					showErrorToast({
						message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_CHAT_ERROR'),
					}, this.renderer.getParentWidget());
				})
			;
		}

		/**
		 * The menu goes through the server like the web catalog: openChat returns a user who left the chat
		 * to it before the dialog opens, which a direct open of `appChatId` would not do.
		 */
		async openVibeCodeItemChatFromMenu(item = {}, analyticsSelection = null)
		{
			const catalogItemId = normalizePositiveInteger(item?.id);
			if (catalogItemId === null || this.chatOpeningItemIds.has(catalogItemId))
			{
				return;
			}

			this.chatOpeningItemIds.add(catalogItemId);
			let launch = null;
			try
			{
				const chatId = await this.renderer.getProvider().openChat(catalogItemId);
				if (this.isDisposed)
				{
					return;
				}

				launch = VibeCodeAppOpenerAnalytics.startCatalogLaunch(
					catalogItemId,
					this.getAnalyticsSource(analyticsSelection),
					'chat_open',
				);
				await this.openVibeCodeDialog(`chat${chatId}`);
				VibeCodeAppOpenerAnalytics.finishCatalogLaunch(launch, 'success');
			}
			catch (error)
			{
				if (launch)
				{
					VibeCodeAppOpenerAnalytics.finishCatalogLaunch(launch, 'error');
				}

				logger.error('[vibecode/catalog] failed to open the app chat', catalogItemId, error);
				if (!this.isDisposed)
				{
					showErrorToast({
						message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_CHAT_UNAVAILABLE'),
					}, this.renderer.getParentWidget());
				}
			}
			finally
			{
				this.chatOpeningItemIds.delete(catalogItemId);
			}
		}

		canOpenVibeCodeItemChat(item = {})
		{
			return this.getVibeCodeItemAppChatId(item) !== null && item?.appChatAccessible === true;
		}

		getVibeCodeItemAppChatId(item = {})
		{
			return normalizePositiveInteger(item?.appChatId);
		}

		/**
		 * An open is statistics only: novelty comes from the server `isNew`, so neither the list
		 * nor the new apps counter changes here.
		 */
		handleSharedRecordOpenOutcome(recordOpen, onOutcome = null)
		{
			try
			{
				void Promise.resolve(recordOpen())
					.then((outcome) => {
						onOutcome?.(outcome);
					})
					.catch((error) => {
						onOutcome?.({ isSuccess: false });
						console.error('[vibecode/catalog] failed to record item open', error);
					})
				;
			}
			catch (error)
			{
				onOutcome?.({ isSuccess: false });
				console.error('[vibecode/catalog] failed to record item open', error);
			}
		}

		showVibeCodeItemMenu(item = null, targetRef = null, analyticsSelection = null)
		{
			if (!item)
			{
				return;
			}

			this.vibeCodeItemPopupMenu?.hide?.();
			this.vibeCodeItemPopupMenu = new PopupMenu({
				items: this.getVibeCodeItemMenuItems(item, analyticsSelection),
				sections: [
					{
						id: VIBECODE_MENU_SECTION_CODE,
					},
				],
			});

			const showOptions = {
				position: targetRef ? PopupMenuPosition.BOTTOM : PopupMenuPosition.TOP_RIGHT,
			};
			if (targetRef)
			{
				showOptions.target = targetRef;
			}

			this.vibeCodeItemPopupMenu.show(showOptions);
		}

		getVibeCodeItemMenuItems(item = {}, analyticsSelection = null)
		{
			const isPinned = item?.isPinned === true;
			const isHidden = item?.isHidden === true;
			const isFavorite = item?.isFavorite === true;
			const respondsWithFavoriteAwareBackend = Object.hasOwn(item ?? {}, 'isFavorite');
			const items = [];

			if (this.getVibeCodeItemOpenUrl(item))
			{
				items.push({
					id: 'vibecode-open',
					testId: this.renderer.getTestId('vibecode-menu-open'),
					title: Loc.getMessage('MOBILE_VIBECODE_CATALOG_MENU_OPEN'),
					icon: Icon.OPEN_NEW,
					sectionCode: VIBECODE_MENU_SECTION_CODE,
					onItemSelected: () => this.openVibeCodeItem(item, analyticsSelection),
				});
			}

			if (!this.isItemClickOpensChat() && this.canOpenVibeCodeItemChat(item))
			{
				items.push({
					id: 'vibecode-open-chat',
					testId: this.renderer.getTestId('vibecode-menu-open-chat'),
					title: Loc.getMessage('MOBILE_VIBECODE_CATALOG_MENU_OPEN_CHAT'),
					icon: Icon.MESSAGE,
					sectionCode: VIBECODE_MENU_SECTION_CODE,
					onItemSelected: () => {
						void this.openVibeCodeItemChatFromMenu(item, analyticsSelection);
					},
				});
			}

			if (item?.canShare === true)
			{
				items.push({
					id: 'vibecode-share',
					testId: this.renderer.getTestId('vibecode-menu-share'),
					title: Loc.getMessage('MOBILE_VIBECODE_CATALOG_SHARE_MENU'),
					icon: Icon.SHARE,
					sectionCode: VIBECODE_MENU_SECTION_CODE,
					onItemSelected: () => {
						void this.openVibeCodeItemShare(item);
					},
				});
			}

			if (!isHidden && this.renderer.getProvider().getPreviewUserId() === null)
			{
				items.push({
					id: 'vibecode-pin',
					testId: this.renderer.getTestId('vibecode-menu-pin'),
					title: Loc.getMessage(
						isPinned
							? 'MOBILE_VIBECODE_CATALOG_MENU_UNPIN'
							: 'MOBILE_VIBECODE_CATALOG_MENU_PIN',
					),
					icon: isPinned ? Icon.UNPIN : Icon.PIN,
					sectionCode: VIBECODE_MENU_SECTION_CODE,
					onItemSelected: () => this.toggleVibeCodeItemPin(item),
				});
			}

			if (respondsWithFavoriteAwareBackend && this.renderer.getProvider().getPreviewUserId() === null)
			{
				items.push({
					id: isFavorite ? 'vibecode-unfavorite' : 'vibecode-favorite',
					testId: this.renderer.getTestId(isFavorite ? 'vibecode-menu-unfavorite' : 'vibecode-menu-favorite'),
					title: Loc.getMessage(
						isFavorite
							? 'MOBILE_VIBECODE_CATALOG_MENU_UNFAVORITE'
							: 'MOBILE_VIBECODE_CATALOG_MENU_FAVORITE',
					),
					icon: isFavorite ? Icon.SOLID_BOOKMARK : Icon.BOOKMARK,
					sectionCode: VIBECODE_MENU_SECTION_CODE,
					onItemSelected: () => this.toggleVibeCodeItemFavorite(item),
				});
			}

			const hiddenAction = this.getVibeCodeItemHiddenMenuItem(item);
			if (hiddenAction)
			{
				items.push(hiddenAction);
			}

			if (item?.canDelete === true)
			{
				items.push({
					id: 'vibecode-delete',
					testId: this.renderer.getTestId('vibecode-menu-delete'),
					title: Loc.getMessage('MOBILE_VIBECODE_CATALOG_MENU_DELETE'),
					icon: Icon.TRASHCAN,
					sectionCode: VIBECODE_MENU_SECTION_CODE,
					onItemSelected: () => {
						void this.openVibeCodeItemDelete(item);
					},
				});
			}

			return items;
		}

		async openVibeCodeItemShare(item = {})
		{
			if (normalizePositiveInteger(item?.id) === null)
			{
				return;
			}

			const { VibeCodeCatalogShareSheet } = await requireLazy('vibecode/catalog/share') ?? {};
			if (!VibeCodeCatalogShareSheet)
			{
				logger.error('[vibecode/catalog] failed to load the sharing extension');
				showErrorToast({
					message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_SHARE_LOAD_ERROR'),
				}, this.renderer.getParentWidget());

				return;
			}

			void VibeCodeCatalogShareSheet.open(
				{
					item,
					testId: this.renderer.getTestId('vibecode-share'),
				},
				this.renderer.getParentWidget() ?? PageManager,
			);
		}

		async openVibeCodeItemDelete(item = {})
		{
			const { VibeCodeCatalogDeleteSheet, showDeleteOutcome } = await requireLazy('vibecode/catalog/delete') ?? {};
			if (!VibeCodeCatalogDeleteSheet || !showDeleteOutcome)
			{
				logger.error('[vibecode/catalog] failed to load the deletion extension');
				showErrorToast({
					message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_DELETE_LOAD_ERROR'),
				}, this.renderer.getParentWidget());

				return;
			}

			const parentWidget = this.renderer.getParentWidget() ?? PageManager;
			const context = this.renderer.getRequestContext();

			void VibeCodeCatalogDeleteSheet.open(
				{
					item,
					testId: this.renderer.getTestId('vibecode-delete'),
					onOutcome: (outcome) => {
						showDeleteOutcome(outcome, item, parentWidget);

						if (outcome?.cardRemoved === true)
						{
							void this.removeVibeCodeItemFromList(item, context);
						}
						else if (outcome?.reloadList === true)
						{
							void this.synchronizeMutation(context);
						}
					},
				},
				parentWidget,
			);
		}

		async openVibeCodeDialog(dialogId)
		{
			const normalizedDialogId = String(dialogId ?? '').trim();
			if (normalizedDialogId === '')
			{
				throw new Error('Failed to resolve the dialog to open');
			}

			const { DialogOpener } = await requireLazy('im:messenger/api/dialog-opener');

			return DialogOpener.open({ dialogId: normalizedDialogId });
		}

		getVibeCodeItemHiddenMenuItem(item = {})
		{
			if (item?.isMine === true)
			{
				return null;
			}

			const isHidden = item?.isHidden === true;

			return {
				id: isHidden ? 'vibecode-unhide' : 'vibecode-hide',
				testId: this.renderer.getTestId(isHidden ? 'vibecode-menu-unhide' : 'vibecode-menu-hide'),
				title: Loc.getMessage(
					isHidden
						? 'MOBILE_VIBECODE_CATALOG_MENU_UNHIDE'
						: 'MOBILE_VIBECODE_CATALOG_MENU_HIDE',
				),
				icon: isHidden ? Icon.CHECK : Icon.CROSSED_EYE,
				sectionCode: VIBECODE_MENU_SECTION_CODE,
				onItemSelected: () => this.toggleVibeCodeItemHidden(item),
			};
		}

		toggleVibeCodeItemPin(item = {})
		{
			const catalogItemId = normalizePositiveInteger(item?.id);
			if (catalogItemId === null || this.renderer.getProvider().getPreviewUserId() !== null)
			{
				return;
			}

			const context = this.renderer.getRequestContext();
			const nextPinned = item.isPinned !== true;

			void this.renderer.getProvider().setPinned(catalogItemId, nextPinned)
				.then(() => this.synchronizeMutation(context, () => this.patchItem(catalogItemId, {
					isPinned: nextPinned,
				})))
				.catch((error) => {
					console.error('[vibecode/catalog] failed to toggle pin', error);
					if (!this.isMutationScopeCurrent(context))
					{
						return;
					}

					showErrorToast({
						message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_PIN_ERROR'),
					}, this.renderer.getParentWidget());
				})
			;
		}

		toggleVibeCodeItemFavorite(item = {}, optimistic = false)
		{
			const catalogItemId = normalizePositiveInteger(item?.id);
			if (catalogItemId === null || this.pendingFavoriteActions.has(String(catalogItemId)))
			{
				return;
			}

			const context = this.renderer.getRequestContext();
			const wasFavorite = item.isFavorite === true;
			const nextFavorite = !wasFavorite;
			this.pendingFavoriteActions.set(String(catalogItemId), context);
			if (optimistic)
			{
				this.pendingFavoriteGuards.set(String(catalogItemId), { value: nextFavorite, context });
				this.renderer.updateShelfItem?.(catalogItemId, {
					isFavorite: nextFavorite,
					favoritePending: true,
				});
			}

			void this.renderer.getProvider().setFavorite(catalogItemId, nextFavorite)
				.then(() => {
					if (!this.isMutationScopeCurrent(context))
					{
						// eslint-disable-next-line unicorn/no-useless-undefined -- Keep the cancelled branch synchronous.
						return undefined;
					}

					const guard = { value: nextFavorite, context, settledRevision: null };
					this.pendingFavoriteGuards.set(String(catalogItemId), guard);
					const refresh = this.synchronizeMutation(context, () => this.patchItem(catalogItemId, {
						isFavorite: nextFavorite,
					}));
					// synchronizeMutation invalidates the cache synchronously, before starting the re-read.
					guard.settledRevision = this.renderer.getProvider().getMutationRevision();

					return refresh;
				})
				.catch((error) => {
					console.error('[vibecode/catalog] failed to toggle favorite', error);
					if (!this.isMutationScopeCurrent(context))
					{
						return;
					}

					if (optimistic)
					{
						this.pendingFavoriteGuards.delete(String(catalogItemId));
						this.renderer.updateShelfItem?.(catalogItemId, { isFavorite: wasFavorite });
					}

					showErrorToast({
						message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_FAVORITE_ERROR'),
					}, this.renderer.getParentWidget());
				})
				.finally(() => {
					this.pendingFavoriteActions.delete(String(catalogItemId));
					if (optimistic && this.isMutationScopeCurrent(context))
					{
						this.renderer.updateShelfItem?.(catalogItemId, { favoritePending: false });
					}
				})
			;
		}

		handleReactionClick = async (itemId, item) => {
			const id = normalizePositiveInteger(itemId);
			const current = this.reactionStates.get(String(id));
			if (id === null || item?.isMine === true || current?.pending
				|| this.renderer.getProvider().getPreviewUserId() !== null)
			{
				return;
			}

			const context = this.renderer.getRequestContext();
			const previous = {
				isReacted: current?.patch.isReacted ?? item.isReacted === true,
				reactionCount: current?.patch.reactionCount ?? item.reactionCount ?? 0,
				reactionPending: false,
			};
			const desired = !previous.isReacted;
			const operation = {
				context,
				pending: true,
				ownerId: item.owner?.id,
				patch: {
					isReacted: desired,
					reactionCount: Math.max(0, previous.reactionCount + (desired ? 1 : -1)),
					reactionPending: true,
				},
			};
			this.reactionStates.set(String(id), operation);
			this.applyReactionState(id, operation.patch);
			const isCurrent = () => this.isMutationScopeCurrent(context)
				&& this.reactionStates.get(String(id)) === operation;
			try
			{
				const data = await this.renderer.getProvider().setReaction(id, desired);
				if (isCurrent())
				{
					operation.patch = { isReacted: data.isReacted, reactionCount: data.reactionCount, reactionPending: false };
				}
			}
			catch
			{
				if (isCurrent())
				{
					operation.patch = previous;
					showErrorToast({
						message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_REACTION_ERROR'),
					}, this.renderer.getParentWidget());
				}
			}
			finally
			{
				if (isCurrent())
				{
					operation.pending = false;
					this.renderer.getProvider().markCacheStale();
					operation.settledRevision = this.renderer.getProvider().getMutationRevision();
					this.applyReactionState(id, operation.patch);
				}
			}
		};

		applyPendingReactionGuards(responseData = {}, config = {})
		{
			if (!this.isMutationContextCurrent(config.context))
			{
				return;
			}

			(responseData.items ?? []).forEach((item) => {
				const id = String(item.id);
				const operation = this.reactionStates.get(id);
				if (!operation)
				{
					return;
				}

				if (!this.isMutationScopeCurrent(operation.context) || item.owner?.id !== operation.ownerId)
				{
					this.reactionStates.delete(id);

					return;
				}

				// Only a network answer requested after the reaction settled may replace the local state.
				if (!operation.pending && config.fromCache !== true
					&& config.context.mutationRevision >= operation.settledRevision)
				{
					this.reactionStates.delete(id);

					return;
				}

				Object.assign(item, operation.patch);
			});
		}

		applyReactionState(itemId, patch)
		{
			void this.patchItem(itemId, patch).catch(console.error);
		}

		/**
		 * Changes fields of every copy of a card in place: the flat list, the shelves and the search
		 * results. Positions and membership are never changed here; they come from the re-read.
		 *
		 * @param {number|string} itemId
		 * @param {object} patch
		 * @return {Promise<void>}
		 */
		patchItem(itemId, patch)
		{
			this.renderer.updateShelfItem(itemId, patch);
			this.renderer.updateSearchItem?.(itemId, patch);
			const list = this.renderer.statefulListRef;
			const item = list?.getItem(itemId);
			if (!item)
			{
				return Promise.resolve();
			}

			return list.updateItemsData([{ ...item, ...patch }]);
		}

		/**
		 * An archived card leaves the current list and the shelves at once; everything else about
		 * the archive is left to the re-read.
		 *
		 * @param {number|string} itemId
		 * @return {Promise<void>}
		 */
		removeArchivedItem(itemId, options = {})
		{
			this.renderer.removeShelfItem(itemId, options);
			const list = this.renderer.statefulListRef;
			if (!list?.hasItem(itemId))
			{
				return Promise.resolve();
			}

			return list.deleteItem(itemId).then(() => {
				if (list === this.renderer.statefulListRef)
				{
					this.renderer.setListItemsCount(list.getItems().length);
				}
			});
		}

		/**
		 * A deleted card leaves the list and the shelves like an archived one; a late page of
		 * the list must not bring it back, so the renderer remembers it first.
		 *
		 * @param {Object} item
		 * @param {VibeCodeCatalogRequestContext} context
		 * @return {Promise<void>}
		 */
		removeVibeCodeItemFromList(item = {}, context = this.renderer.getRequestContext())
		{
			this.renderer.rememberRemovedItem(item?.id);

			return this.synchronizeMutation(context, () => this.removeArchivedItem(item?.id));
		}

		applyPendingFavoriteGuards(responseData = {}, config = {})
		{
			if (this.pendingFavoriteGuards.size === 0 || !this.isMutationContextCurrent(config.context))
			{
				return;
			}

			const hasCursor = Object.hasOwn(config.context ?? {}, 'cursor');
			const isFirstPage = hasCursor
				? config.context.cursor === null
				: Boolean(config.navigation) && Number(config.navigation.page ?? 1) === 1;

			if ((hasCursor || config.navigation) && !isFirstPage)
			{
				return;
			}

			const items = Array.isArray(responseData?.items) ? responseData.items : [];
			this.pendingFavoriteGuards.forEach(({ value, context, settledRevision }, itemId) => {
				if (!this.isMutationScopeCurrent(context))
				{
					this.pendingFavoriteGuards.delete(itemId);

					return;
				}

				const item = items.find((currentItem) => String(currentItem?.id ?? '') === itemId);
				if (item)
				{
					item.isFavorite = value;
				}

				if (isFirstPage && config.fromCache !== true && settledRevision !== null
					&& config.context.mutationRevision >= settledRevision)
				{
					this.pendingFavoriteGuards.delete(itemId);
				}
			});
		}

		isMutationContextCurrent(context)
		{
			return !this.isDisposed && this.renderer.isRequestContextCurrent(context);
		}

		isMutationScopeCurrent(context)
		{
			const current = this.renderer.getRequestContext();

			return this.isMutationContextCurrent(current)
				&& context?.portal === current.portal
				&& context?.user === current.user
				&& context?.previewUserId === current.previewUserId;
		}

		/**
		 * The re-read is the source of truth after every confirmed mutation; the optional local
		 * update only bridges the time until it arrives.
		 *
		 * @param {VibeCodeCatalogRequestContext} context
		 * @param {?function(): Promise<void>} update
		 */
		async synchronizeMutation(context, update = null)
		{
			if (!this.isMutationScopeCurrent(context))
			{
				return;
			}

			this.renderer.getProvider().markCacheStale();
			try
			{
				if (update && this.isMutationContextCurrent(context))
				{
					await update();
				}
			}
			catch (error)
			{
				console.error('[vibecode/catalog] failed to update the confirmed mutation locally', error);
			}
			finally
			{
				// The re-read covers the overview and the current view: the flat list, every mounted
				// shelf (the others are marked dirty) or both search sections.
				if (this.isMutationScopeCurrent(context))
				{
					this.renderer.reloadStatefulList();
				}
			}
		}

		toggleVibeCodeItemHidden(item = {})
		{
			const context = this.renderer.getRequestContext();
			const isHidden = item?.isHidden === true;
			const nextHidden = !isHidden;
			const wasPinned = item?.isPinned === true;

			void this.setItemHidden(item, nextHidden)
				.then(() => this.synchronizeMutation(context, async () => {
					const newTotalAdjusted = this.adjustNewAppsCountAfterHiddenChange(item, nextHidden, context);
					if (nextHidden)
					{
						await this.removeArchivedItem(item.id, { newTotalAdjusted });
					}
				}))
				.then(() => {
					if (nextHidden && this.isMutationScopeCurrent(context))
					{
						this.showHideUndoToast({ ...item }, wasPinned, context);
					}
				})
				.catch((error) => {
					console.error('[vibecode/catalog] failed to toggle hidden state', error);
					if (!this.isMutationScopeCurrent(context))
					{
						return;
					}

					showErrorToast({
						message: Loc.getMessage(
							nextHidden
								? 'MOBILE_VIBECODE_CATALOG_HIDE_ERROR'
								: 'MOBILE_VIBECODE_CATALOG_UNHIDE_ERROR',
						),
					}, this.renderer.getParentWidget());
				})
			;
		}

		/**
		 * Only known New shelf membership adjusts its total locally; other cards await the re-read.
		 * Remember a counted hide so undo restores it once after its row has left the shelf.
		 */
		adjustNewAppsCountAfterHiddenChange(item = {}, isHidden = false, context = this.renderer.getRequestContext())
		{
			const itemId = String(item?.id ?? '');
			if (
				itemId === ''
				|| !this.isMutationScopeCurrent(context)
				|| this.newAppsCountHiddenStates.get(itemId) === isHidden
			)
			{
				return false;
			}

			const belongsToNew = isHidden
				? this.renderer.getShelfPager(CATALOG_SELECTION.NEW).items.some((entry) => String(entry.id) === itemId)
				: this.newAppsCountHiddenStates.get(itemId) === true;
			if (!belongsToNew)
			{
				return false;
			}

			this.newAppsCountHiddenStates.set(itemId, isHidden);
			this.renderer.adjustNewAppsCount(isHidden ? -1 : 1);

			return true;
		}

		setItemHidden(item, hidden)
		{
			const catalogItemId = normalizePositiveInteger(item?.id);
			if (catalogItemId === null)
			{
				return Promise.reject(new Error('Catalog item id is invalid'));
			}

			return this.renderer.getProvider().setHidden(catalogItemId, hidden);
		}

		showHideUndoToast(item = {}, wasPinned = false, context = this.renderer.getRequestContext())
		{
			showToast({
				message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_HIDE_SUCCESS'),
				buttonText: Loc.getMessage('MOBILE_VIBECODE_CATALOG_HIDE_UNDO'),
				shouldCloseOnTap: false,
				onButtonTap: () => {
					this.undoVibeCodeItemHide(item, wasPinned, context);
				},
			}, this.renderer.getParentWidget());
		}

		undoVibeCodeItemHide(item = {}, wasPinned = false, context = this.renderer.getRequestContext())
		{
			if (!this.isMutationScopeCurrent(context))
			{
				return;
			}

			const updateContext = this.renderer.getRequestContext();
			void this.setItemHidden(item, false)
				.then(() => {
					if (!wasPinned || !this.isMutationScopeCurrent(context))
					{
						return null;
					}

					return this.renderer.getProvider().setPinned(normalizePositiveInteger(item.id), true)
						.catch((error) => {
							console.error('[vibecode/catalog] failed to restore pin after undo', error);
							showErrorToast({
								message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_PIN_ERROR'),
							}, this.renderer.getParentWidget());
						})
					;
				})
				.then(() => this.synchronizeMutation(updateContext, async () => {
					this.adjustNewAppsCountAfterHiddenChange(item, false, updateContext);
				}))
				.catch((error) => {
					console.error('[vibecode/catalog] failed to undo hide', error);
					if (!this.isMutationScopeCurrent(context))
					{
						return;
					}

					showErrorToast({
						message: Loc.getMessage('MOBILE_VIBECODE_CATALOG_UNHIDE_ERROR'),
					}, this.renderer.getParentWidget());
				})
			;
		}
	}

	module.exports = {
		VibeCodeCatalogItemActionsController,
	};
});
