/**
 * @module im/messenger/provider/services/recent/draft-row
 */
jn.define('im/messenger/provider/services/recent/draft-row', (require, exports, module) => {
	const { Type } = require('type');
	const { CacheNamespace, RecentTab } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { RecentSectionValues, isDraftTextFilled, isChatOutsideDraftRow } = require('im/messenger/model/recent');

	/**
	 * @desc The sections of the answer this build has a word for. The name of a section is composed
	 *   by the server out of the extended type of the chat, the types of the ExternalTypeRegistry
	 *   among them, so a name the client does not know is a normal answer of a newer portal and not
	 *   an error. Such a name is dropped here, before the row is compared against the sets and
	 *   before anything is written: the model refuses it anyway, and a section counted as missing
	 *   would never stop being missing - every save of the draft would create the row anew, a write
	 *   every three seconds for as long as the text stays.
	 * @param {?Array<string>} sections
	 * @return {Array<string>}
	 */
	const knownSections = (sections) => (Type.isArrayFilled(sections)
		? sections.filter((section) => RecentSectionValues.has(section))
		: []);

	/**
	 * @desc The sections a draft may put the row into. The showcase of the open channels is ordered by
	 *   the date of the message and not by the date of the draft, and its order stays the one it had
	 *   before the feature: a channel gets the row in every section of its own but that one.
	 * @param {Array<string>} sections
	 * @return {Array<string>}
	 */
	const withoutChannelShowcase = (sections) => sections.filter((section) => section !== RecentTab.openChannel);

	const HIDDEN_CHATS_STORAGE_ID = `${CacheNamespace}recent-hidden-chats`;
	const HIDDEN_CHATS_KEY = 'marks';
	const HIDDEN_CHAT_LIMIT = 100;

	/**
	 * @desc The chats the user hid from the list, each with the last message it had at that moment.
	 *   Hiding takes the row off the sets and leaves the dialogue and the draft where they are, so
	 *   to the service a hidden chat looks exactly like a chat outside the list - and the next save
	 *   of its draft would bring the row back. A hidden chat returns to the list the way it always
	 *   did, with a new message, and the mark goes with it.
	 *
	 *   The marks are kept in the key-value storage of the application, under the namespace of the
	 *   user and the portal the rest of the client storage of the messenger uses: the draft outlives
	 *   a restart of the application, and so has to the mark, or the first save of the draft after
	 *   the start brings the hidden chat back. The storage answers synchronously and is read at the
	 *   moment of the check, so there is no window after the start in which a mark is not there yet,
	 *   and the many instances of the service share one set of marks.
	 *   A mark of a chat the user never comes back to has nothing to lift it, so the oldest marks
	 *   give way to fresh ones past the limit.
	 * @class HiddenChatMarks
	 */
	class HiddenChatMarks
	{
		static STORAGE_ID = HIDDEN_CHATS_STORAGE_ID;
		static KEY = HIDDEN_CHATS_KEY;
		static LIMIT = HIDDEN_CHAT_LIMIT;

		/**
		 * @param {DialogId} dialogId
		 * @return {?number} the last message the chat had when it was hidden, null with no mark
		 */
		static get(dialogId)
		{
			const lastMessageId = readHiddenChats().get(String(dialogId));

			return Type.isNumber(lastMessageId) ? lastMessageId : null;
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {number} lastMessageId
		 */
		static set(dialogId, lastMessageId)
		{
			const key = String(dialogId);
			const marks = readHiddenChats();
			// written anew even when it stands already: the id then moves to the end and the oldest
			// mark, not the freshest one, is the one the limit drops
			marks.delete(key);
			marks.set(key, lastMessageId);

			writeHiddenChats(marks);
		}

		/**
		 * @param {DialogId} dialogId
		 */
		static delete(dialogId)
		{
			const marks = readHiddenChats();
			if (marks.delete(String(dialogId)))
			{
				writeHiddenChats(marks);
			}
		}
	}

	/**
	 * The marks are stored as a list of pairs and not as an object: the keys of an object that look
	 * like numbers - the dialogId of every private chat - go first in ascending order whatever the
	 * order they were written in, and the limit would drop the private chats before the oldest marks.
	 *
	 * @return {Map<string, number>} the marks from the oldest to the freshest
	 */
	function readHiddenChats()
	{
		const { marks } = getHiddenChatsStorage().getObject(HIDDEN_CHATS_KEY, { marks: [] });
		if (!Type.isArray(marks))
		{
			return new Map();
		}

		return new Map(marks.filter((mark) => Type.isArray(mark) && mark.length === 2));
	}

	/**
	 * @param {Map<string, number>} marks
	 */
	function writeHiddenChats(marks)
	{
		const kept = [...marks.entries()].slice(-HIDDEN_CHAT_LIMIT);

		getHiddenChatsStorage().setObject(HIDDEN_CHATS_KEY, { marks: kept });
	}

	function getHiddenChatsStorage()
	{
		// eslint-disable-next-line no-undef
		return Application.storageById(HIDDEN_CHATS_STORAGE_ID);
	}

	/**
	 * @class DraftRowService
	 * @desc Which chat earns the row a draft holds, and when the draft takes it off again. The row is
	 *   put down by the very action the loaders of the list use and taken off by the one action of the
	 *   feature. Keeping the row is the other half of the policy and lives in the model: the set of a
	 *   section replaced by the first page keeps the rows a draft holds, see isRowHeldByDraft there,
	 *   and the convergence of the chats tab spares them too.
	 *
	 *   An element already in the collection is no row of the feature: the draft only puts it back
	 *   into the sets it had fallen out of and notes them in options.draftReturn, and an emptied
	 *   draft takes it off those sets alone - the element and the sections it had besides stay.
	 */
	class DraftRowService
	{
		/**
		 * @desc The answer of the table of the sections for the last chat it was read for, while
		 *   recentConfig of that chat is empty. Every save of the draft asks for the sections, and in
		 *   that window - offline, before the answer of the server - each ask would be a round to
		 *   SQLite in the queue of the draft. The answer is taken again for another chat and after any
		 *   write to the table, see RecentRepository.getSectionsRevision: a pull, a page of the list
		 *   or a removal that changed the sections of the chat is seen by the very next save.
		 *   An answer of the server closes the window, and the next empty recentConfig reads the table
		 *   anew. The answer is not dropped then: while the revision holds, it is still what the table
		 *   keeps, and the write of a row tells by it the sections it adds from the ones already there.
		 * @type {?{dialogId: string, revision: number, sections: Array<string>, isWindowClosed?: boolean}}
		 */
		#storedSections = null;

		constructor()
		{
			this.logger = getLoggerWithContext('recent--draft-row', this);
			this.store = serviceLocator.get('core').getStore();
			this.recentRepository = serviceLocator.get('core').getRepository().recent;
		}

		/**
		 * @desc Brings the row of the chat in line with its draft. Only a transition costs anything:
		 *   while the row is on the screen and the text keeps changing, the call ends in the same
		 *   update the draft manager did before the feature.
		 * @param {DialogId} dialogId
		 * @param {{isSent?: boolean}} [options] isSent - the draft was emptied by sending it
		 * @return {Promise<void>}
		 */
		async applyDraft(dialogId, { isSent = false } = {})
		{
			// Several callers clear the draft past the queue of the manager and do not wait for the
			// call, so a failed write to the database has to end here and not as an unhandled rejection.
			try
			{
				await this.#bringRowInLineWithDraft(dialogId, isSent);
			}
			catch (error)
			{
				this.logger.error('applyDraft error', dialogId, error);
			}
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {boolean} isSent
		 * @return {Promise<void>}
		 */
		async #bringRowInLineWithDraft(dialogId, isSent)
		{
			const draft = this.store.getters['draftModel/getById'](dialogId);
			const hasDraftText = isDraftTextFilled(draft?.text);
			let holdsRow = hasDraftText;

			if (hasDraftText && !this.#isHiddenByUser(dialogId))
			{
				const hiddenSections = await this.#getSectionsWithoutRow(dialogId);
				if (Type.isArrayFilled(hiddenSections))
				{
					await this.#createRow(dialogId, draft, hiddenSections);

					return;
				}

				// The text of a chat out of the scope of the feature holds nothing, so the marks its row
				// got while the chat was in the scope - a channel the user has since left as a guest,
				// or a chat whose data told its type only later - go the way an emptied draft takes them
				// off: while the text stays, nothing else would.
				if (hiddenSections === null)
				{
					holdsRow = false;
				}
			}

			// after the await of the branch above and not before it: the collection could have changed
			// while the sections were read
			const recentItem = this.store.getters['recentModel/getById'](dialogId);
			if (!holdsRow && recentItem?.options?.draftRow === true)
			{
				// The send clears the draft before its message reaches the row: an upload puts it in
				// only when the file is registered, a text when the server answers. The row belongs to
				// that message from now on, so it stays and loses the mark the next emptied draft
				// would take it off by.
				if (isSent)
				{
					await this.store.dispatch('recentModel/update', [{ id: dialogId, options: { draftRow: false } }]);

					return;
				}

				await this.store.dispatch('recentModel/deleteDraftRow', { dialogId });

				return;
			}

			const draftReturn = recentItem?.options?.draftReturn;
			if (!holdsRow && Type.isPlainObject(draftReturn))
			{
				await this.#takeBackReturnedRow(recentItem, draftReturn, isSent);

				return;
			}

			if (!recentItem)
			{
				return;
			}

			await this.store.dispatch('recentModel/update', [{ id: dialogId }]);
		}

		/**
		 * @desc An emptied draft takes the element it put back off the sets it put it into, and off
		 *   the sections it wrote to the table, and nothing else: the element stays in the collection
		 *   and in every other section, the way it was before the draft. The note goes in any case.
		 *   A row whose message changed since is a row of the server feed again - a message came in,
		 *   or the user wrote one from another device - and stays where the list put it; so does the
		 *   row of a draft that went out as a message. A section a first page of the server brought the
		 *   element into since is off the note already, see withDraftReturnReleased in the model.
		 * @param {RecentModelState} recentItem
		 * @param {RecentDraftReturn} draftReturn
		 * @param {boolean} isSent
		 * @return {Promise<void>}
		 */
		async #takeBackReturnedRow(recentItem, draftReturn, isSent)
		{
			const { id } = recentItem;
			if (!isSent && isSameMessage(recentItem.message?.id, draftReturn.messageId))
			{
				await this.store.dispatch('recentModel/hideByRecentConfigTabs', {
					id,
					fromSections: draftReturn.sections,
				});
				await this.recentRepository.removeSections(String(id), draftReturn.storedSections);
			}

			await this.store.dispatch('recentModel/update', [{ id, options: { draftReturn: null } }]);
		}

		/**
		 * @desc The user hid the chat: its draft creates no row until a new message brings the chat
		 *   back. Called before the row is taken off, so a save of the draft already on its way
		 *   finds the mark in place.
		 * @param {DialogId} dialogId
		 */
		markHidden(dialogId)
		{
			HiddenChatMarks.set(dialogId, this.#getLastMessageId(dialogId));
		}

		/**
		 * @desc The hiding did not happen after all - the request failed and the row was put back.
		 * @param {DialogId} dialogId
		 */
		unmarkHidden(dialogId)
		{
			HiddenChatMarks.delete(dialogId);
		}

		/**
		 * @desc A chat stays hidden until a message newer than the one it was hidden with arrives:
		 *   that message brings the row back by itself, and the draft is free to hold it from then on.
		 * @param {DialogId} dialogId
		 * @return {boolean}
		 */
		#isHiddenByUser(dialogId)
		{
			const lastMessageIdWhenHidden = HiddenChatMarks.get(dialogId);
			if (lastMessageIdWhenHidden === null)
			{
				return false;
			}

			if (this.#getLastMessageId(dialogId) > lastMessageIdWhenHidden)
			{
				HiddenChatMarks.delete(dialogId);

				return false;
			}

			return true;
		}

		/**
		 * @param {DialogId} dialogId
		 * @return {number}
		 */
		#getLastMessageId(dialogId)
		{
			const lastMessageId = Number(this.store.getters['dialoguesModel/getById'](dialogId)?.lastMessageId);

			return Number.isFinite(lastMessageId) ? lastMessageId : 0;
		}

		/**
		 * @desc The sections of the chat the row is not in. The screen is built from the sets of the
		 *   sections and not from the collection, so an element left in the collection says nothing
		 *   about the chat being visible: the first page replaces the set of its section wholesale,
		 *   and hiding a chat takes its id off the sets and leaves the element where it is.
		 * @param {DialogId} dialogId
		 * @return {Promise<?Array<string>>} null for a chat out of the scope of the feature
		 */
		async #getSectionsWithoutRow(dialogId)
		{
			const sections = await this.#getSections(dialogId);
			if (sections === null)
			{
				return null;
			}

			if (!Type.isArrayFilled(sections))
			{
				return [];
			}

			const sectionsWithRow = new Set(
				this.store.getters['recentModel/getSectionsContainingItem'](dialogId)
					.map(({ recentSection }) => recentSection),
			);

			return sections.filter((section) => !sectionsWithRow.has(section));
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {DraftModelState} draft
		 * @param {Array<string>} sections
		 * @return {Promise<void>}
		 */
		async #createRow(dialogId, draft, sections)
		{
			// The element is read here and not by the caller: the sections were fetched through an
			// await - a real round to SQLite while recentConfig is still empty - and a pull or a page
			// load landing in that window brings the element in. Read before the await, a "there is
			// no element yet" would send the date of the draft and the mark of the feature to a row
			// of the list: `set` merges the fields into the element that is already there, and the
			// next emptied draft would take that row away.
			let recentItem = this.store.getters['recentModel/getById'](dialogId);
			const storedDialogId = String(dialogId);

			// What the table holds for an element of the list tells which of the sections the draft
			// adds to it. The element is read again past that await, for the reason above.
			let sectionsInTable = [];
			if (recentItem && recentItem.options?.draftRow !== true)
			{
				sectionsInTable = await this.#getSectionsInTable(storedDialogId);
				recentItem = this.store.getters['recentModel/getById'](dialogId);
			}

			let itemList = null;
			if (!recentItem)
			{
				itemList = [{
					id: dialogId,
					lastActivityDate: Type.isDate(draft.lastActivityDate) ? draft.lastActivityDate : new Date(),
					options: { draftRow: true },
				}];
			}
			else if (recentItem.options?.draftRow === true)
			{
				itemList = [{ id: dialogId }];
			}
			else
			{
				// An element already in the collection belongs to the list and not to the feature: `set`
				// rewrites neither the date it keeps its place in the order by nor the mark that lets an
				// emptied draft take the whole row off. It is given the note of the sections the draft
				// puts it back into, and an emptied draft takes it off those alone.
				itemList = [{
					id: dialogId,
					options: { draftReturn: composeDraftReturn(recentItem, sections, sectionsInTable) },
				}];
			}

			await this.store.dispatch('recentModel/setByRecentConfigTabs', { sections, itemList });

			// The sections of a row live in a table of their own, and the writer of the model does not
			// fill it: without this the row would come back from the database belonging to no section.
			const revisionBeforeWrite = this.recentRepository.getSectionsRevision();
			await this.recentRepository.ensureSectionsForDialogId(storedDialogId, sections);
			this.#keepStoredSectionsThroughOwnWrite(storedDialogId, revisionBeforeWrite, sections);
		}

		/**
		 * @desc The sections the table holds for the chat: the answer kept from the last read while
		 *   the table is still the one it was read from, a read of its own otherwise. Nothing read
		 *   here is kept as the source of the sections of a row.
		 * @param {string} storedDialogId
		 * @return {Promise<Array<string>>}
		 */
		async #getSectionsInTable(storedDialogId)
		{
			const stored = this.#storedSections;
			if (stored?.dialogId === storedDialogId && stored.revision === this.recentRepository.getSectionsRevision())
			{
				return stored.sections;
			}

			const sectionsByDialogId = await this.recentRepository.getSectionsByDialogIds([storedDialogId]);

			return sectionsByDialogId?.get(storedDialogId) ?? [];
		}

		/**
		 * @desc The write of the row moves the revision of the table, yet in the window of the empty
		 *   recentConfig it adds nothing to the sections kept for the chat: the row is written to the
		 *   very sections that were read. Past the window the written sections join the kept ones -
		 *   the table holds them after the insert. The kept answer goes on with the new revision,
		 *   unless another write got in between - then the next save reads the table again.
		 * @param {string} storedDialogId
		 * @param {number} revisionBeforeWrite
		 * @param {Array<string>} writtenSections
		 */
		#keepStoredSectionsThroughOwnWrite(storedDialogId, revisionBeforeWrite, writtenSections)
		{
			const stored = this.#storedSections;
			const revision = this.recentRepository.getSectionsRevision();
			if (
				stored?.dialogId === storedDialogId
				&& stored.revision === revisionBeforeWrite
				&& revision === revisionBeforeWrite + 1
			)
			{
				this.#storedSections = {
					...stored,
					revision,
					sections: [...new Set([...stored.sections, ...writtenSections])],
				};
			}
		}

		/**
		 * @desc The sections of the chat as the server composed them, kept down to the ones this
		 *   build has a word for. No mapping of a chat type to a section is made here: a chat
		 *   neither source knows anything about earns no row (fail-closed), and then the chat stays
		 *   missing from the list - an observable sign for the manual check. A chat whose every
		 *   section was dropped by the filter is refused the same way.
		 *
		 *   A chat out of the scope of the feature - a type the feature leaves out, told by the sections
		 *   of either source as well, or a channel of a guest, see isChatOutsideDraftRow - is answered
		 *   with null and not with an empty list: its text must not hold the marks of a row either.
		 *   The showcase of the open channels is left out of the sections of both sources.
		 * @param {DialogId} dialogId
		 * @return {Promise<?Array<string>>}
		 */
		async #getSections(dialogId)
		{
			const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
			if (!dialog || dialog.parentChatId > 0)
			{
				return [];
			}

			if (isChatOutsideDraftRow(dialog))
			{
				return null;
			}

			// The fall through to the table below is the window before the answer of the server. An
			// answer that brought sections closes it whether or not one of them survived the filter;
			// an answer with an empty list of sections is read the same as no answer and goes on to
			// the table.
			const sections = dialog.recentConfig?.sections;
			if (Type.isArrayFilled(sections))
			{
				if (this.#storedSections)
				{
					this.#storedSections = { ...this.#storedSections, isWindowClosed: true };
				}

				const sectionsOfTheBuild = knownSections(sections);
				if (sectionsOfTheBuild.length !== sections.length)
				{
					this.logger.log('getSections: a section this build has no word for', dialogId, sections);
				}

				return withoutChannelShowcase(sectionsOfTheBuild);
			}

			// recentConfig is not kept locally and arrives with the answer of the server: in the window
			// before it lands, and offline, the sections are read from the table the loaders of the
			// list fill. A chat that has never been in the list is in neither source, and that limit
			// of the offline window is accepted.
			// the table keys the sections by the dialogId as a string, and a private chat may come here
			// with the numeric id of the user
			const storedSections = await this.#getStoredSections(String(dialogId));
			if (isChatOutsideDraftRow(dialog, storedSections))
			{
				return null;
			}

			if (Type.isArrayFilled(storedSections))
			{
				return withoutChannelShowcase(storedSections);
			}

			this.logger.log('getSections skip: the chat belongs to no recent section this build knows', dialogId);

			return [];
		}

		/**
		 * @desc An empty answer is kept too: a chat that has never been in the list would otherwise
		 *   be read for on every save. The revision is taken before the read, so a write that lands
		 *   while the read is on its way sends the next save to the table again.
		 * @param {string} storedDialogId
		 * @return {Promise<Array<string>>}
		 */
		async #getStoredSections(storedDialogId)
		{
			const revision = this.recentRepository.getSectionsRevision();
			const stored = this.#storedSections;
			if (stored?.dialogId === storedDialogId && stored.revision === revision && !stored.isWindowClosed)
			{
				return stored.sections;
			}

			const sectionsByDialogId = await this.recentRepository.getSectionsByDialogIds([storedDialogId]);
			const sections = knownSections(sectionsByDialogId?.get(storedDialogId));
			this.#storedSections = { dialogId: storedDialogId, revision, sections };

			return sections;
		}
	}

	/**
	 * @param {?(number|string)} messageId
	 * @param {number|string} notedMessageId
	 * @return {boolean}
	 */
	function isSameMessage(messageId, notedMessageId)
	{
		return String(messageId ?? 0) === String(notedMessageId);
	}

	/**
	 * @desc The note of the sections a draft puts an element of the list back into: the sets, and the
	 *   sections of them the table did not hold yet - the only ones the draft adds there. A note left
	 *   from before goes on while the message of the element is the same and is replaced once it is not.
	 * @param {RecentModelState} recentItem
	 * @param {Array<string>} sections
	 * @param {Array<string>} sectionsInTable
	 * @return {RecentDraftReturn}
	 */
	function composeDraftReturn(recentItem, sections, sectionsInTable)
	{
		const messageId = recentItem.message?.id ?? 0;
		const previous = recentItem.options?.draftReturn;
		const kept = Type.isPlainObject(previous) && isSameMessage(messageId, previous.messageId)
			? previous
			: { sections: [], storedSections: [] };
		const inTable = new Set(sectionsInTable);

		return {
			sections: [...new Set([...kept.sections, ...sections])],
			storedSections: [...new Set([
				...kept.storedSections,
				...sections.filter((section) => !inTable.has(section)),
			])],
			messageId,
		};
	}

	module.exports = {
		DraftRowService,
		HiddenChatMarks,
	};
});
