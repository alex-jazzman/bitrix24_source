/**
 * @module im/messenger/controller/recent/service/server-load/chat
 */
jn.define('im/messenger/controller/recent/service/server-load/chat', (require, exports, module) => {
	const { Type } = require('type');
	const { uniqBy } = require('utils/array');

	const {
		MessengerInitRestMethod,
		DialogType,
		NavigationTabId,
		RecentFilterId,
		RefreshMode,
		ROOT_PARENT_CHAT_ID,
		ChatsTabExceptDialogTypes,
	} = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { DateHelper } = require('im/messenger/lib/helper');
	const { RecentRest } = require('im/messenger/provider/rest');
	const { isChatOutsideDraftRow } = require('im/messenger/model/recent');
	const { ShareDialogCache } = require('im/messenger/cache');
	const { BaseRecentService } = require('im/messenger/controller/recent/service/base');
	const { PaginationState } = require('im/messenger/controller/recent/service/pagination/lib/state');
	const { ServerLoadUtils } = require('im/messenger/controller/recent/service/server-load/lib/utils');
	const {
		getTitleRevision, bindPageTitleRevision, getPageTitleRevision, preserveTitlesChangedAfterRequest,
	} = require('im/messenger/model/dialogues/copilot/title-state');

	// The module default stays off, and that is what bounds the write radius: the forward selector and
	// the chat selector for an attachment build this service directly, on the section of the main list,
	// with no filter service and no request context - flipping this constant would enable the pass
	// there too. The chats tab enables it through `convergenceEnabled` in its config props instead.
	// Before this constant may be turned on, two things still have to hold: the refresh handler is
	// guaranteed to process the response of its own request, and the journal of the pass has been read
	// on an account with open lines, task chats and hidden dialog types - there an absent element means
	// "invisible for this slice", not "gone".
	const IS_CONVERGENCE_ENABLED = false;

	// The tab lists none of these types and the server page carries none of them either, so their
	// rows are never candidates. The same list the database load of the tab is cut by.
	const CONVERGENCE_EXCEPT_DIALOG_TYPES = ChatsTabExceptDialogTypes;

	// With boundary = null the stale set can be the whole section, so the journal keeps only a head
	// of it; its size travels in the `removed` field of the same record.
	const CONVERGENCE_LOG_STALE_IDS_LIMIT = 20;

	/**
	 * @implements {IServerLoadService}
	 * @class ChatServerLoadService
	 */
	class ChatServerLoadService extends BaseRecentService
	{
		/**
		 * Context each init request went out with, keyed by the response that request produced.
		 * Convergence and the safety net key off it, so it belongs to the response and not to the
		 * service: two first-page requests overlap as soon as the filter is switched twice, a resume
		 * meets a restored connection or the fallback meets the next update, and nothing serializes,
		 * dedupes or cancels them, so the response of the first lands after the options of the second
		 * are built.
		 *
		 * @type {WeakMap<object, ServerLoadRequestContext>}
		 */
		#requestContextByInitResult = new WeakMap();

		/**
		 * Signature of the rows the tab showed when a full answer confirmed the list empty, or null.
		 * While the rows stay the same, an empty short form is the truth and no failure: a personal
		 * folder keeps chats in the collection that the server selection drops, and without the
		 * latch every resume would fall back to the full request again.
		 *
		 * @type {?string}
		 */
		#emptyFullAnswerSignature = null;

		/**
		 * @param {RecentLocator} recentLocator
		 * @param {string} serviceId
		 * @param {any} props
		 */
		constructor(recentLocator, serviceId, props)
		{
			super(recentLocator, serviceId, props);

			this.shareDialogCache = new ShareDialogCache();
		}

		onInit()
		{
			this.logger.log('onInit');

			/** @type {IFilterService} */
			this.filterService = this.recentLocator.has('filter')
				? this.recentLocator.get('filter')
				: null;
		}

		/**
		 * Methods the tab contributes to a refresh of the given mode: either the whole first page or
		 * the two light fragments, the short form of that page and the page of the acquaintance
		 * section. There is no branch by the type of the user here - a guest sends the same set, and
		 * the fragment it is owed nothing of is cut by the server.
		 *
		 * @param {RefreshModeType} mode
		 * @param {{forceFullList?: boolean}} [context]
		 * @return {string|string[]}
		 */
		getInitRequestMethod(mode, { forceFullList = false } = {})
		{
			const isFullListRequired = this.isFullListRequired(mode, { forceFullList });

			const methods = isFullListRequired
				? MessengerInitRestMethod.chatsList
				: [MessengerInitRestMethod.recentShape, MessengerInitRestMethod.portalRecentList]
			;

			this.logger.log(`getInitRequestMethod mode:${mode} methods:`, methods);

			return methods;
		}

		/**
		 * @param {RefreshModeType} mode
		 * @param {ServerLoadRequestContext} [context]
		 * @return {object}
		 */
		getInitRequestOptions(mode, context = {})
		{
			const { currentFilterId, forceFullList = false } = context;
			const isFullListRequired = this.isFullListRequired(mode, { forceFullList });
			this.markInitRequest(context, !isFullListRequired);

			// the light fragments take none of the options of the full page, and the filter cannot
			// stand here at all: an active filter is one of the reasons the full list stays
			if (!isFullListRequired)
			{
				return {};
			}

			return currentFilterId === RecentFilterId.unread ? { unreadOnly: 'Y' } : {};
		}

		/**
		 * Reasons to keep asking for the whole first page. The rule is a white list and not a
		 * negation: everything unnamed here goes light.
		 *
		 * Three of the reasons are decisions and not consequences. A manual pull (`scrollUp`) is a
		 * request to repair the list, and the light refresh repairs neither a lost row, nor the order,
		 * nor the content. Local storage switched off leaves nothing to refresh the list from - there
		 * is neither a base nor a changelog behind it. And an unfinished startup is the explicit sign
		 * of a full load already made, taken instead of a guess from the mode: on a cold start without
		 * a network the restored connection outruns the postponed retry and would go light over an
		 * empty model.
		 *
		 * The last two reasons belong to the safety net of the light path. A request the tab makes
		 * because a light answer failed carries `forceFullList`. A synchronization whose last run
		 * reported the changelog broken keeps the full page in the batch for as long as it stays
		 * broken: the changelog no longer brings what the short form leaves out.
		 *
		 * Asked by the folder loaders too, which repeat the white list of this tab for their own page.
		 *
		 * @protected
		 * @param {RefreshModeType} mode
		 * @param {{forceFullList?: boolean}} [context]
		 * @return {boolean}
		 */
		isFullListRequired(mode, { forceFullList = false } = {})
		{
			if (!this.isLightRefreshEnabled || Feature.isRecentLightRefreshAvailable !== true)
			{
				return true;
			}

			if (forceFullList === true)
			{
				return true;
			}

			if (serviceLocator.get('sync-service')?.wasResetRequired?.() === true)
			{
				return true;
			}

			// a refresh with no mode of its own is the retry after a failed batch: it repairs a request
			// that never landed, so it asks for everything
			if (!Type.isStringFilled(mode) || mode === RefreshMode.startUp || mode === RefreshMode.scrollUp)
			{
				return true;
			}

			if (Feature.isLocalStorageEnabled !== true || this.filterService?.hasSelectedFilter() === true)
			{
				return true;
			}

			return serviceLocator.get('refresher')?.readyState?.isStartupComplete !== true;
		}

		/**
		 * Writes into the context of the request being built whether it goes out light. The options
		 * are built in the same synchronous step as the method and by the same white list, so the
		 * fact is the one the method was chosen by; the folder loaders call it from their own options.
		 *
		 * @protected
		 * @param {ServerLoadRequestContext} context
		 * @param {boolean} isLightRequested
		 */
		markInitRequest(context, isLightRequested)
		{
			if (Type.isPlainObject(context))
			{
				context.isLightRequested = isLightRequested;
				context.titleRevision = getTitleRevision();
			}
		}

		/**
		 * The context of the request the given response answers, or null for a response nobody bound.
		 *
		 * @protected
		 * @param {object} initResult
		 * @return {ServerLoadRequestContext|null}
		 */
		getInitRequestContext(initResult)
		{
			return Type.isObjectLike(initResult) ? (this.#requestContextByInitResult.get(initResult) ?? null) : null;
		}

		/**
		 * Whether the response is the answer to a light request. Read off the request the response
		 * answers and never off the service, so an answer is judged by its own request whatever was
		 * built after it; a response with no bound context was asked for by nobody light.
		 *
		 * @protected
		 * @param {object} initResult
		 * @return {boolean}
		 */
		isLightRequestOf(initResult)
		{
			return this.getInitRequestContext(initResult)?.isLightRequested === true;
		}

		/**
		 * The rows the tab draws its list from, read by the source the list is drawn by: the bucket
		 * of the section of the tab here, the chats of a personal folder or the union of the buckets
		 * of the composite one in the loaders of the folders.
		 *
		 * @protected
		 * @return {string[]}
		 */
		getVisibleRowIds()
		{
			const section = this.recentLocator.get('recentSection');
			const parentChatId = this.recentLocator.get('parentChatId') ?? ROOT_PARENT_CHAT_ID;
			const bucket = this.store.state.recentModel.nestedIdCollection[parentChatId]?.[section];

			return bucket ? [...bucket] : [];
		}

		/**
		 * @protected
		 * @return {boolean}
		 */
		hasVisibleRows()
		{
			return this.getVisibleRowIds().length > 0;
		}

		/**
		 * An empty short form over a tab that shows rows is a failure of the light answer - unless a
		 * full answer has already confirmed the list empty while the tab showed the same rows.
		 *
		 * @protected
		 * @param {Array<object>} shapeItems rows of the short form
		 * @return {boolean}
		 */
		isEmptyShapeFailure(shapeItems)
		{
			if (Type.isArrayFilled(shapeItems) || !this.hasVisibleRows())
			{
				return false;
			}

			return this.#getVisibleRowsSignature() !== this.#emptyFullAnswerSignature;
		}

		/**
		 * A short form none of whose rows the collection holds is a failure of the light answer too:
		 * a row is not invented out of an identifier, so the tab would be left with nothing to draw
		 * whatever it showed before - a collection emptied by a broken full page of a startup that
		 * still completed included. A form with at least one known row is applied as it is
		 * (deliberate): the rows it lacks the sync brings.
		 *
		 * @protected
		 * @param {string[]} rowIds identifiers of the rows of the short form
		 * @return {boolean}
		 */
		isUnknownShapeFailure(rowIds)
		{
			if (!Type.isArrayFilled(rowIds))
			{
				return false;
			}

			const collection = this.store.state.recentModel.collection;

			return !rowIds.some((rowId) => Object.hasOwn(collection, rowId));
		}

		/**
		 * Called with the rows of every full answer of the first page: an empty one latches the rows
		 * the tab still shows after it, a filled one releases the latch.
		 *
		 * @protected
		 * @param {?Array<object>} pageItems
		 */
		latchEmptyFullAnswer(pageItems)
		{
			this.#emptyFullAnswerSignature = Type.isArrayFilled(pageItems) ? null : this.#getVisibleRowsSignature();
		}

		/**
		 * @protected
		 * @param {FullListFallbackReason} reason
		 * @return {FullListFallbackOutcome}
		 */
		createFullListOutcome(reason)
		{
			this.logger.warn('handleInitResult: the light answer failed, the full list is required', reason);

			return { isFullListRequired: true, reason };
		}

		/**
		 * @return {string}
		 */
		#getVisibleRowsSignature()
		{
			return JSON.stringify([...this.getVisibleRowIds()].sort());
		}

		/**
		 * Ties the context of a request to the very response it produced, so the convergence
		 * precondition reads the filter of the page it is given and never the filter of the request
		 * built last. Called by the owner of the request right before it hands the response over; not
		 * part of `IServerLoadService`, because only this service keys off the context.
		 *
		 * @param {immobileTabChatsLoadResultV2} initResult
		 * @param {ServerLoadRequestContext|null} context
		 */
		bindInitResultContext(initResult, context)
		{
			if (Type.isPlainObject(initResult) && Type.isPlainObject(context))
			{
				this.#requestContextByInitResult.set(initResult, context);
			}
		}

		/**
		 * @return {MessengerCoreStore}
		 */
		get store()
		{
			return serviceLocator.get('core').getStore();
		}

		/**
		 * @returns {IPaginationService|null}
		 */
		get paginationService()
		{
			return this.recentLocator.get('pagination') ?? null;
		}

		/**
		 * @returns {IRenderService|null}
		 */
		get renderService()
		{
			return this.recentLocator.get('render') ?? null;
		}

		/**
		 * @return {boolean}
		 */
		get isConvergenceEnabled()
		{
			return this.props.convergenceEnabled ?? IS_CONVERGENCE_ENABLED;
		}

		/**
		 * Ships from the config of the chats tab and of the tabs served by a folder loader, and from
		 * nowhere else, for the same reason as the convergence: the forward selector and the chat
		 * selector for an attachment build this service directly, and a first page of theirs stays
		 * the full one. No module default stands behind the prop - the absence of the prop is the
		 * answer.
		 *
		 * @return {boolean}
		 */
		get isLightRefreshEnabled()
		{
			return this.props.lightRefreshEnabled === true;
		}

		/**
		 * @return {Promise<LoadNextPageResult>}
		 */
		async loadNextPage()
		{
			this.logger.log('loadNextPage');

			const currentLastItem = this.paginationService?.getLastItem(PaginationState.SERVER_SOURCE);
			if (!currentLastItem)
			{
				this.logger.error('loadNextPage currentLastItem is invalid, load aborted', currentLastItem);
				throw new Error('loadNextPage currentLastItem is invalid, load aborted');
			}

			const restOptions = this.getRestListOptions(currentLastItem);
			const resultRequestData = await this.createRequest(restOptions);
			await this.processResult(resultRequestData);
			const newLastItem = ServerLoadUtils.getLastItem(resultRequestData.items, this.logger);

			this.hideLoaderByNextPageResult(resultRequestData);

			return {
				hasMore: resultRequestData.hasMore,
				lastItem: newLastItem,
			};
		}

		/**
		 * @param {immobileTabChatsLoadResultChatsList|imV2RecentChatsResult} result
		 */
		showLoaderByRestResult(result)
		{
			if (result.hasMorePages || result.hasMore)
			{
				this.renderService?.showLoader();
			}
		}

		/**
		 * @param {imV2RecentChatsResult} result
		 */
		hideLoaderByNextPageResult(result)
		{
			if (!result.hasMorePages && !result.hasMore)
			{
				this.renderService?.hideLoader();
			}
		}

		/**
		 * @param {RecentItemData} lastItem
		 * @return {RecentListRestOptions}
		 */
		getRestListOptions(lastItem)
		{
			const lastActivityDate = lastItem.date_last_activity ?? lastItem.message.date;
			const enabledFilter = {};

			if (this.filterService?.hasSelectedFilter())
			{
				enabledFilter[this.filterService.getCurrentFilterId()] = true;
			}

			return {
				skipOpenlines: true,
				onlyCopilot: false,
				withCounters: false,
				lastActivityDate,
				...enabledFilter,
			};
		}

		/**
		 * @param {RecentListRestOptions} restOptions
		 * @return {imV2RecentChatsResult}
		 */
		async createRequest(restOptions)
		{
			try
			{
				const titleRevision = getTitleRevision();
				this.logger.log('createRequest the remaining rest options are formed, request...', restOptions);
				const resultRequest = await RecentRest.getList(restOptions);
				this.logger.log('createRequest result data:', resultRequest.data());

				const page = resultRequest.data();
				bindPageTitleRevision(page, titleRevision);

				return page;
			}
			catch (error)
			{
				this.logger.error(error);

				return Promise.reject(error);
			}
		}

		/**
		 * The outcome is given only for the answer to a light request, and only when that answer
		 * failed: the fragment of the short form is missing or unreadable, its application threw, it
		 * came empty over a tab that shows rows, or not one of its rows is in the collection. The
		 * owner of the request then asks for one full request of the tab. The page of the
		 * acquaintance section is no part of the verdict - an empty one is an ordinary answer.
		 *
		 * @param {RefreshModeType} mode
		 * @param {immobileTabChatsLoadResultV2} initResult
		 * @return {Promise<?FullListFallbackOutcome>}
		 */
		async handleInitResult(mode, initResult)
		{
			this.logger.log('handleInitResult:', mode, initResult);

			const isLightRequested = this.isLightRequestOf(initResult);
			const hasFullPage = Type.isPlainObject(initResult?.chatsList);
			const hasShape = Type.isPlainObject(initResult?.recentShape);
			const hasPortalSection = Type.isPlainObject(initResult?.portalRecentList);
			const shapeFailure = isLightRequested && !hasFullPage ? this.#getShapeFailure(initResult) : null;

			// An error is raised about the envelope and never about a fragment left out of it: the set
			// of methods depends on the mode of the refresh, and the server is free to cut a fragment
			// the reader is owed nothing of.
			if (!hasFullPage && !hasShape && !hasPortalSection)
			{
				const errorMsg = `handleInitResult: no known fragment in the result for mode "${mode}"`;
				this.logger.error(errorMsg, ServerLoadUtils.describeFragment(initResult));

				return shapeFailure ? this.createFullListOutcome(shapeFailure) : undefined;
			}

			let outcome;
			try
			{
				const requestContext = this.getInitRequestContext(initResult);

				if (hasFullPage)
				{
					await this.#applyFullFirstPage(initResult.chatsList, requestContext);
				}
				else if (shapeFailure)
				{
					// an unreadable, a suspiciously empty or a wholly unknown short form is not laid over
					// the list: the full request is on its way, and the list keeps its rows until it lands
					outcome = this.createFullListOutcome(shapeFailure);
				}
				else if (hasShape)
				{
					outcome = await this.#applyFirstPageShapeOfLightRequest(
						initResult.recentShape,
						requestContext,
						isLightRequested,
					);
				}

				// Strictly after the first page: the replacement of the id set would throw out the rows
				// this fragment has just added.
				if (hasPortalSection)
				{
					await this.#applyPortalSection(initResult.portalRecentList);
				}
			}
			catch (error)
			{
				this.logger.error('handleInitResult: processResult catch:', error);
			}

			return outcome;
		}

		/**
		 * @param {object} initResult
		 * @return {?FullListFallbackReason} null when the short form may be applied
		 */
		#getShapeFailure(initResult)
		{
			if (!Type.isPlainObject(initResult) || !Object.hasOwn(initResult, 'recentShape'))
			{
				return 'missing';
			}

			if (!ServerLoadUtils.hasPageRows(initResult.recentShape))
			{
				return 'malformed';
			}

			const { items } = ServerLoadUtils.normalizeV2Response(initResult.recentShape);
			const isEmptyShape = this.isEmptyShapeFailure(items)
				|| this.isUnknownShapeFailure(items.map((item) => String(item.id)))
			;

			return isEmptyShape ? 'empty-shape' : null;
		}

		/**
		 * An exception of the application of a light answer is a failure of it; one of an answer
		 * nobody asked light for keeps going to the log only, as it always did.
		 *
		 * @param {object} shape
		 * @param {ServerLoadRequestContext|null} requestContext
		 * @param {boolean} isLightRequested
		 * @return {Promise<?FullListFallbackOutcome>}
		 */
		async #applyFirstPageShapeOfLightRequest(shape, requestContext, isLightRequested)
		{
			if (!isLightRequested)
			{
				await this.#applyFirstPageShape(shape, requestContext);

				return undefined;
			}

			try
			{
				await this.#applyFirstPageShape(shape, requestContext);
			}
			catch (error)
			{
				this.logger.error('handleInitResult: the short form failed to apply', {
					error: error?.message,
					fragment: ServerLoadUtils.describeFragment(shape),
				});

				return this.createFullListOutcome('apply-error');
			}

			return undefined;
		}

		/**
		 * @param {immobileTabChatsLoadResultChatsList} chatsList
		 * @param {ServerLoadRequestContext|null} requestContext
		 * @return {Promise<void>}
		 */
		async #applyFullFirstPage(chatsList, requestContext)
		{
			if (!Type.isArray(chatsList.items))
			{
				this.logger.error(
					'applyFullFirstPage: the fragment carries no page',
					ServerLoadUtils.describeFragment(chatsList),
				);

				return;
			}

			await this.processResult(chatsList, true, requestContext);
			this.setPaginationState(chatsList);

			// a filtered page is a slice of the list and confirms nothing about the list itself
			if (requestContext?.currentFilterId !== RecentFilterId.unread)
			{
				this.latchEmptyFullAnswer(chatsList.items);
			}
		}

		/**
		 * The short form of the same first page goes the way the full one goes, minus the write of the
		 * data: the set of the tab is replaced, the known rows keep their binding to the section in the
		 * local base, the pin flag and the status of the last message of the known rows follow the page,
		 * the local state converges, the cursor moves and the loader follows. They read only `id`,
		 * `pinned`, `date_last_activity` and `hasMore`, and the short form carries all four; the status
		 * of the message is written only where the short form carries it.
		 *
		 * @param {object} fragment
		 * @param {ServerLoadRequestContext|null} requestContext
		 * @return {Promise<void>}
		 */
		async #applyFirstPageShape(fragment, requestContext)
		{
			if (!ServerLoadUtils.hasPageRows(fragment))
			{
				this.logger.error(
					'applyFirstPageShape: the fragment carries no page',
					ServerLoadUtils.describeFragment(fragment),
				);

				return;
			}

			// read on the level the normalizer takes it from, the wrappers `recent` and `recentList` too
			const shape = ServerLoadUtils.normalizeV2Response(fragment);
			const section = this.recentLocator.get('recentSection');

			// The intersection is taken over the whole collection and not over the section: a row that
			// has no place on this tab the short form no longer brings, and that is a guarantee of the
			// server, while a row the client knows from another tab or from the journal is a row of the
			// page all the same.
			await this.store.dispatch('recentModel/setFirstPageShapeByRecentSection', {
				recentSection: section,
				itemIds: shape.items.map((item) => String(item.id)),
				parentChatId: this.recentLocator.get('parentChatId'),
				tabId: this.recentLocator.get('id'),
			});

			// The full page repaired the binding of its rows to the section in the local base, and the
			// short form keeps doing it for the rows the collection holds: a row without the binding is
			// not read from the base on the next cold start.
			const collection = this.store.state.recentModel.collection;
			const knownIds = shape.items
				.map((item) => String(item.id))
				.filter((itemId) => Object.hasOwn(collection, itemId))
			;
			if (knownIds.length > 0)
			{
				await serviceLocator.get('core').getRepository().recent
					.ensureSectionForDialogIds(knownIds, section);
			}

			await this.#updatePinnedFlagByShape(shape.items);
			await this.#updateMessageStatusByShape(shape.items);
			await this.#convergeLocalStateWithServerPage(shape, section, requestContext);
			this.setPaginationState(shape);
			this.showLoaderByRestResult(shape);
		}

		/**
		 * A pin or an unpin made elsewhere goes past the journal, and the full page used to be what
		 * brought it to the screen. The short form carries the flag, so it is written - and only it:
		 * to a row the collection already holds and only where it differs, because the writer of the
		 * model saves the whole row into the local base. A row unknown to the collection is not
		 * invented out of the flag.
		 *
		 * @param {Array<object>} items rows of the short form
		 * @return {Promise<void>}
		 */
		async #updatePinnedFlagByShape(items)
		{
			const collection = this.store.state.recentModel.collection;
			const changedRows = items
				.map((item) => ({ id: String(item.id), pinned: item.pinned }))
				.filter(({ id, pinned }) => {
					return Type.isBoolean(pinned) && Object.hasOwn(collection, id) && collection[id].pinned !== pinned;
				})
			;

			if (changedRows.length === 0)
			{
				return;
			}

			await this.store.dispatch('recentModel/update', changedRows);
		}

		/**
		 * A read of an own message made while the client was away goes past the journal too. The short
		 * form of an `im` that knows it carries the status of the message of a row and of the own
		 * message of a collab row redirected to a child chat; an older `im` carries none, and nothing is
		 * written. The model matches each fact against the messages of a known row by id, so a status
		 * of another message is not laid over the row and a row is not invented.
		 *
		 * @param {Array<object>} items rows of the short form
		 * @return {Promise<void>}
		 */
		async #updateMessageStatusByShape(items)
		{
			const facts = [];
			items.forEach((item) => {
				[item.message, item.ownMessage].forEach((message) => {
					const messageId = Number(message?.id);
					if (Type.isPlainObject(message) && Type.isStringFilled(message.status) && messageId > 0)
					{
						facts.push({ id: String(item.id), messageId, status: message.status });
					}
				});
			});

			if (facts.length === 0)
			{
				return;
			}

			await this.store.dispatch('recentModel/updateMessageStatus', facts);
		}

		/**
		 * The page of the acquaintance section, applied on top of the list of chats: profiles, stub
		 * dialogues for the rows carrying no chat of their own, and the rows themselves, added to the
		 * set of the tab instead of replacing it. Neither the set of the tab, nor the cursor, nor the
		 * convergence, nor the loader belongs to this fragment: it is a section of the list and not the
		 * page of it.
		 *
		 * @param {object} portalSection
		 * @return {Promise<void>}
		 */
		async #applyPortalSection(portalSection)
		{
			// The page is read on the level the normalizer takes it from: it unwraps `recent` and
			// `recentList` too, and a guard reading the outer envelope would reject a live wrapped page.
			const page = portalSection?.recent ?? portalSection?.recentList ?? portalSection;
			if (!Type.isArray(page?.recentItems) && !Type.isArray(page?.items))
			{
				this.logger.error(
					'applyPortalSection: the fragment carries no rows',
					ServerLoadUtils.describeFragment(portalSection),
				);

				return;
			}

			const sectionData = ServerLoadUtils.normalizeV2Response(portalSection);
			if (sectionData.items.length === 0)
			{
				return;
			}

			const users = Type.isArray(sectionData.users) ? uniqBy(sectionData.users, 'id') : [];

			await Promise.all([
				this.store.dispatch('usersModel/set', users),
				this.store.dispatch(
					'dialoguesModel/setCollection',
					ServerLoadUtils.buildDialoguesWithoutChat(sectionData.items, users),
				),
			]);

			await this.store.dispatch('recentModel/setChat', {
				itemList: sectionData.items,
				parentChatId: this.recentLocator.get('parentChatId'),
			});

			const dialogIds = sectionData.items.map((item) => String(item.dialogId ?? item.id));
			await serviceLocator.get('core').getRepository().recent
				.ensureSectionForDialogIds(dialogIds, this.recentLocator.get('recentSection'));
		}

		/**
		 * @param {immobileTabChatsLoadResultChatsList|imV2RecentChatsResult} recentData
		 * @param {boolean} [firstPage]
		 * @param {ServerLoadRequestContext|null} [requestContext] context the page was requested with
		 * @return {Promise<void>}
		 */
		async processResult(recentData, firstPage = false, requestContext = null)
		{
			if (!recentData || !Type.isArray(recentData.items))
			{
				const errorMsg = 'processResult: invalid recentData structure';
				this.logger.error(errorMsg, recentData);

				return;
			}

			const modelData = this.prepareDataForModels(recentData);
			const changedTitles = preserveTitlesChangedAfterRequest(
				modelData, this.store, requestContext?.titleRevision ?? getPageTitleRevision(recentData),
			);

			try
			{
				const dispatches = [
					this.store.dispatch('usersModel/set', modelData.users),
					this.store.dispatch('dialoguesModel/set', modelData.dialogues),
					this.store.dispatch('dialoguesModel/copilotModel/setCollection', modelData.copilot),
				];

				// Use set (DB write) so the source chat resolves on cold start; it does not mark
				// wasCompletelySync, so opening that chat still triggers a full server load.
				if (modelData.nestedDialogues.length > 0)
				{
					dispatches.push(
						this.store.dispatch('dialoguesModel/set', modelData.nestedDialogues),
					);
				}

				await Promise.all(dispatches);

				const recentAction = firstPage ? 'recentModel/setFirstPageByRecentSection' : 'recentModel/setChat';
				await this.store.dispatch(
					recentAction,
					{
						recentSection: this.recentLocator.get('recentSection'),
						itemList: modelData.recent,
						parentChatId: this.recentLocator.get('parentChatId'),
					},
				);

				const section = this.recentLocator.get('recentSection');
				const dialogIds = modelData.recent.map((item) => String(item.id));
				// The response asserts membership in this tab's section only: the sections a dialog has
				// on nested levels and in folders come from sync and pull, so they must survive here.
				await serviceLocator.get('core').getRepository().recent
					.ensureSectionForDialogIds(dialogIds, section);

				this.#saveShareDialogCache();
				this.showLoaderByRestResult(recentData);

				if (firstPage)
				{
					await this.#convergeLocalStateWithServerPage(recentData, section, requestContext);
				}
				ServerLoadUtils.refreshStaleCopilotTitles(this.store, changedTitles);
			}
			catch (error)
			{
				this.logger.error('processResult: dispatch failed', error);
			}
		}

		/**
		 * Brings the local rows of the responding slice to the state of the first-page response: rows
		 * the window covers and the response misses are deleted, rows present in the response get its
		 * pinned flag, and rows the response misses lose theirs. Runs only when the switch is on.
		 *
		 * A page asserts nothing about a chat the user is holding with unsent text: such a chat is no
		 * row of the server feed, and it is never deleted here.
		 *
		 * @param {immobileTabChatsLoadResultChatsList|imV2RecentChatsResult} recentData
		 * @param {string} section
		 * @param {ServerLoadRequestContext|null} requestContext
		 * @return {Promise<void>}
		 */
		async #convergeLocalStateWithServerPage(recentData, section, requestContext)
		{
			if (!this.isConvergenceEnabled)
			{
				this.logger.info('recent-convergence', {
					section,
					parentChatId: this.recentLocator.get('parentChatId') ?? null,
					skipped: 'the convergence is disabled',
				});

				return;
			}

			const filteredPageReason = this.#getFilteredPageReason(requestContext);
			if (filteredPageReason)
			{
				this.logger.info('recent-convergence', {
					section,
					parentChatId: this.recentLocator.get('parentChatId') ?? null,
					skipped: filteredPageReason,
				});

				return;
			}

			if (!Type.isArrayFilled(recentData.items))
			{
				return;
			}

			try
			{
				const hasMorePages = Boolean(recentData.hasMorePages || recentData.hasMore);
				const boundary = hasMorePages ? this.#resolveCursorActivityDate(recentData.items) : null;
				if (hasMorePages && !boundary)
				{
					this.logger.warn('convergeLocalStateWithServerPage: a page with a tail carries no cursor date');

					return;
				}

				const parentChatId = this.recentLocator.get('parentChatId') ?? null;
				const repository = serviceLocator.get('core').getRepository().recent;
				// the read is narrowed to the rows a verdict can be reached about: with a tail the page
				// says nothing about the section beyond its window, so the whole section is read only
				// when the server confirmed there is no next page
				const rows = await repository.getSectionRowStates({
					section,
					parentChatId,
					exceptDialogTypes: CONVERGENCE_EXCEPT_DIALOG_TYPES,
					boundary,
					dialogIds: recentData.items.map((item) => String(item.id)),
				});

				const {
					staleIds,
					pinnedIds,
					unpinnedIds,
					keptByDraft,
				} = this.#splitSectionRows(rows, recentData.items, boundary);

				this.logger.info('recent-convergence', {
					section,
					parentChatId,
					boundary: boundary?.toISOString() ?? null,
					rows: rows.length,
					removed: staleIds.length,
					keptByDraft,
					staleIds: staleIds.slice(0, CONVERGENCE_LOG_STALE_IDS_LIMIT),
					pinned: pinnedIds.length,
					unpinned: unpinnedIds.length,
					convergenceEnabled: this.isConvergenceEnabled,
				});

				await Promise.all([
					repository.setPinnedByIds(pinnedIds, true),
					repository.setPinnedByIds(unpinnedIds, false),
				]);

				await repository.deleteByIds(staleIds);
			}
			catch (error)
			{
				this.logger.error('convergeLocalStateWithServerPage failed', error);
			}
		}

		/**
		 * Convergence reads the local slice with no filter applied, so it may only be run against a
		 * response that covers that whole slice. A filtered page is not such a response: the unread
		 * filter drops every read chat, pinned ones included, and their absence would be read as "no
		 * longer pinned" and as a deletion candidate. A page asserts nothing about what it never listed.
		 *
		 * @param {ServerLoadRequestContext|null} requestContext
		 * @return {string|null} why the page is filtered, null when it covers the slice
		 */
		#getFilteredPageReason(requestContext)
		{
			const requestFilterId = requestContext?.currentFilterId;
			if (Type.isStringFilled(requestFilterId) && requestFilterId !== RecentFilterId.all)
			{
				return `the page was requested with the filter ${requestFilterId}`;
			}

			// the request may have gone out unfiltered and the filter been applied while it flew
			if (this.filterService?.hasSelectedFilter())
			{
				return 'a filter is applied to the tab';
			}

			return null;
		}

		/**
		 * The window boundary is the cursor of the next page: the activity date of the last item in
		 * server order, the very one `getRestListOptions` sends back. Not the minimum of the response
		 * dates - the page comes sorted pinned first, so a pinned chat with old activity would drop
		 * the boundary below the cursor and pull rows of the next page into the window.
		 *
		 * @param {Array<RecentItemData>} items
		 * @return {Date|null}
		 */
		#resolveCursorActivityDate(items)
		{
			const cursorItem = ServerLoadUtils.getLastItem(items, this.logger);

			return DateHelper.cast(cursorItem?.date_last_activity ?? cursorItem?.message?.date, null);
		}

		/**
		 * @param {Array<{
		 *   id: string, pinned: boolean, lastActivityDate: Date|null, hasDraft: boolean
		 * }>} rows
		 * @param {Array<RecentItemData>} items
		 * @param {Date|null} boundary
		 * @return {{
		 *   staleIds: Array<string>,
		 *   pinnedIds: Array<string>,
		 *   unpinnedIds: Array<string>,
		 *   keptByDraft: number,
		 * }}
		 */
		#splitSectionRows(rows, items, boundary)
		{
			const serverIds = new Set();
			const serverPinnedById = new Map();
			items.forEach((item) => {
				const dialogId = String(item.id);
				serverIds.add(dialogId);

				if (Type.isBoolean(item.pinned))
				{
					serverPinnedById.set(dialogId, item.pinned);
				}
			});

			const staleIds = [];
			const pinnedIds = [];
			const unpinnedIds = [];
			let keptByDraft = 0;

			rows.forEach(({ id, pinned, lastActivityDate, hasDraft }) => {
				if (!serverIds.has(id))
				{
					// Every pinned chat is in the first page, so absence from the response asserts
					// "no longer pinned" - but not "gone": the row may have moved to the next page by
					// date, and only the window decides whether it still exists.
					if (pinned)
					{
						unpinnedIds.push(id);
					}

					if (this.#isInsideWindow(lastActivityDate, boundary))
					{
						// A chat held by a draft with text is no row of the server feed: the page says
						// nothing about it, so the window reaches no verdict either. Every such row is
						// held, not only the ones a draft created.
						if (hasDraft && this.#isHeldByDraft(id))
						{
							keptByDraft += 1;
						}
						else
						{
							staleIds.push(id);
						}
					}

					return;
				}

				if (!serverPinnedById.has(id) || serverPinnedById.get(id) === pinned)
				{
					return;
				}

				if (serverPinnedById.get(id))
				{
					pinnedIds.push(id);
				}
				else
				{
					unpinnedIds.push(id);
				}
			});

			return { staleIds, pinnedIds, unpinnedIds, keptByDraft };
		}

		/**
		 * Whether the draft of a row may hold it, asked of a row whose draft has text. The hold is no
		 * longer than the life of the chat: a chat the model no longer knows is a chat the user has
		 * lost - access revoked, chat deleted - and its row has to go on the very pass that finds it
		 * missing from the page. And it is no wider than the feature: the channels are in it, the
		 * channel of a guest is not, and neither is an open line or a task chat the dialogue takes for
		 * a plain chat - told by the sections the server put it into. The sections the table keeps are
		 * not read here. The model of the recent list, the other point of the hold, asks the same
		 * predicate.
		 *
		 * @param {string} dialogId
		 * @return {boolean}
		 */
		#isHeldByDraft(dialogId)
		{
			return !isChatOutsideDraftRow(this.store.getters['dialoguesModel/getById'](dialogId));
		}

		/**
		 * A row exactly on the boundary stays outside the window: equality is read in favour of
		 * keeping the row.
		 *
		 * @param {Date|null} lastActivityDate
		 * @param {Date|null} boundary null covers the whole section
		 * @return {boolean}
		 */
		#isInsideWindow(lastActivityDate, boundary)
		{
			if (!boundary)
			{
				return true;
			}

			return Boolean(lastActivityDate) && lastActivityDate.getTime() > boundary.getTime();
		}

		/**
		 * @param {immobileTabChatLoadResultRecentList|imV2RecentChatsResult} recentData
		 * @return {object}
		 */
		prepareDataForModels(recentData)
		{
			const messagesAutoDeleteConfigs = ServerLoadUtils.prepareAutoDeleteConfigs(
				recentData.messagesAutoDeleteConfigs,
			);
			const copilotChatsInitial = ServerLoadUtils.prepareCopilotChats(recentData.copilot?.chats);

			let users = [];
			const dialogues = [];
			const nestedDialogues = [];
			const recent = [];
			const copilotChats = { ...copilotChatsInitial };

			recentData.items.forEach((item) => {
				const result = this.processRecentItem(
					item,
					messagesAutoDeleteConfigs,
					copilotChats,
				);

				if (result.user)
				{
					users.push(result.user);
				}

				dialogues.push(result.dialogue);

				if (result.nestedChatDialogue)
				{
					nestedDialogues.push(result.nestedChatDialogue);
				}

				recent.push(result.recentItem);

				if (result.updateCopilotChat)
				{
					copilotChats[item.id] = item;
				}
			});

			const copilot = ServerLoadUtils.buildCopilotResults({
				copilotChats,
				recentData,
			});

			users = uniqBy(users, 'id');

			return {
				users,
				dialogues,
				nestedDialogues,
				recent,
				copilot,
			};
		}

		/**
		 * @param {RecentItemData} item
		 * @param {Object} messagesAutoDeleteConfigs
		 * @param {Record<string,boolean>} copilotChats
		 * @return {{user,dialogue,nestedChatDialogue,recentItem,updateCopilotChat}}
		 */
		processRecentItem(item, messagesAutoDeleteConfigs, copilotChats)
		{
			let user = null;
			let updateCopilotChat = false;

			if (item.user && item.user.id > 0)
			{
				user = item.user;
			}

			const dialogue = this.buildDialogueItem(item, messagesAutoDeleteConfigs);
			const nestedChatDialogue = this.buildNestedChatDialogueItem(item);

			const recentItem = ServerLoadUtils.prepareRecentItem(item);

			if (copilotChats[item.id])
			{
				updateCopilotChat = true;
			}

			return {
				user,
				dialogue,
				nestedChatDialogue,
				recentItem,
				updateCopilotChat,
			};
		}

		/**
		 * Builds a dialogue item for the inline nestedChat source chat; returns null when the row carries none.
		 *
		 * @param {RecentItemData} item
		 * @return {DialoguesModelState|null}
		 */
		buildNestedChatDialogueItem(item)
		{
			if (!Type.isPlainObject(item.nestedChat) || !(item.nestedChat.id > 0))
			{
				return null;
			}

			const nc = item.nestedChat;

			// Emit extranet and parentChatId only when present: a default fallback would overwrite
			// an existing dialoguesModel entry's real value via mergeImmutable.
			const result = {
				dialogId: nc.dialogId ?? `chat${nc.id}`,
				chatId: nc.id,
				name: nc.name,
				type: nc.type,
				avatar: nc.avatar,
				color: nc.color,
				entityType: nc.entityType ?? '',
			};

			if (!Type.isUndefined(nc.extranet))
			{
				result.extranet = nc.extranet;
			}

			if (!Type.isUndefined(nc.parentChatId))
			{
				result.parentChatId = nc.parentChatId;
			}

			return result;
		}

		/**
		 * @param {RecentItemData} item
		 * @param {Object} messagesAutoDeleteConfigs
		 * @return {DialoguesModelState}
		 */
		buildDialogueItem(item, messagesAutoDeleteConfigs)
		{
			let dialogItem = {};

			if (item.chat)
			{
				dialogItem = {
					...item.chat,
					dialogId: item.id,
				};
				if (item.message)
				{
					dialogItem.lastMessageId = item.message.id;
				}
			}

			const isUserDialog = item.type === DialogType.user || item.type === DialogType.private;
			if (isUserDialog && item.user)
			{
				dialogItem = {
					dialogId: item.user.id,
					avatar: item.user.avatar,
					color: item.user.color,
					name: item.user.name,
					type: DialogType.private,
					permissions: ChatPermission.getActionGroupsByChatType(DialogType.user),
				};

				if (!Type.isUndefined(item.chat?.text_field_enabled)
					|| !Type.isUndefined(item.chat?.background_id)
				)
				{
					dialogItem.textFieldEnabled = item.chat.text_field_enabled;
					dialogItem.backgroundId = item.chat.background_id;
				}

				if (!Type.isUndefined(item.chat.mute_list))
				{
					dialogItem.mute_list = item.chat.mute_list;
				}

				if (item.message)
				{
					dialogItem.lastMessageId = item.message.id;
				}

				if (item.chat_id > 0)
				{
					dialogItem.chatId = item.chat_id;
				}
			}

			if (item.last_id)
			{
				dialogItem.last_id = item.last_id;
			}

			if (messagesAutoDeleteConfigs[item.chat_id])
			{
				dialogItem.messagesAutoDeleteDelay = messagesAutoDeleteConfigs[item.chat_id].delay;
			}

			return dialogItem;
		}

		setLastItem(lastItem)
		{}

		/**
		 * @param {immobileTabChatsLoadResultChatsList} initResultList
		 */
		setPaginationState(initResultList)
		{
			const lastItem = ServerLoadUtils.getLastItem(initResultList.items, this.logger);

			this.paginationService?.setFirstPageData(
				PaginationState.SERVER_SOURCE,
				{
					hasMore: initResultList.hasMore,
					nextPage: 2,
					lastItem,
				},
			);
		}

		#saveShareDialogCache()
		{
			this.shareDialogCache.saveRecentItemListThrottled();
		}

		subscribeEvents()
		{
			this.logger.log('subscribeEvents');
		}

		unsubscribeEvents()
		{
			this.logger.log('unsubscribeEvents');
		}
	}

	module.exports = ChatServerLoadService;
});
