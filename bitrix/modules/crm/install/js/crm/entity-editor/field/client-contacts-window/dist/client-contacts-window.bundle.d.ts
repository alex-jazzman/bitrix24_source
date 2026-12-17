/* eslint-disable */
/**
 * The answer to the question on a change of the company and the contacts of the company in the order of the loader.
 */
type CompanyChange = null | {
	mode: 'all' | 'window';
	contactIds: number[];
};

/**
 * A contact shown in the field: id <= 0 for a contact being created,
 * index - its position in the submitted CONTACT_DATA.
 */
type ShownContact = {
	id: number;
	index: number;
};

type ContactChanges = {
	removed: number[];
	added: Array<number | string>;
	companyChange: null | {
		mode: 'all' | 'window';
		contactIds: number[];
		windowIds: number[];
	};
};

type SearchBox = {
	getEntity(): {
		getId(): number;
	} | null;
};

type Counters = {
	total: number;
	hidden: number;
};

type WindowFooterOptions = {
	onOpenTab?: () => void;
};

type CompanyChangeAnswer = 'all' | 'window' | null;

type CompanyChangeFlowOptions = {
	window: BX.Crm.ClientContactsWindow.ContactsWindow;
	ask: () => Promise<'all' | 'window' | null>;
	load: (companyId: number) => Promise<CompanyContactsLoadResult>;
};

type CompanyContactsLoadResult = {
	entityInfos: Object[];
	alreadyBoundIds: number[];
};

type CompanyChangeResult = {
	status: 'applied';
	entityInfos: Object[];
} | {
	status: 'cancelled' | 'stale' | 'failed';
};

declare namespace BX.Crm.ClientContactsWindow {
	/**
	 * The window of the contacts of the "Client" field: the first contacts of the saved composition
	 * and the total number of the bound contacts (CLIENT_INFO.CONTACTS_WINDOW of the server).
	 */
	class ContactsWindow {
		constructor(total: number, windowIds: number[], loadedIds: number[]);
		static fromClientInfo(clientInfo: Object | null): ContactsWindow | null;
		getTotal(): number;
		getWindowIds(): number[];
		/**
		 * The window contacts the field has data for and shows (a deleted contact may have no data).
		 */
		getLoadedIds(): number[];
		hasInvisible(): boolean;
		/**
		 * The server said the contact is bound to the card already; only contacts out of the window matter.
		 */
		markAlreadyBound(id: number): void;
		getKnownBoundIds(): number[];
		/**
		 * The answer to the question on a change of the company: it replaces the previous one, so a repeated change
		 * starts again from the window and the total of the last load of the field.
		 * alreadyBoundIds - the contacts of the company bound to the card already (ALREADY_BOUND_IDS of the loader).
		 */
		applyCompanyChange(mode: 'all' | 'window', companyContactIds: number[], alreadyBoundIds: number[]): void;
		/**
		 * The invisible contacts that came back with the company of the last answer.
		 */
		getReturnedBoundIds(): number[];
		getCompanyChange(): CompanyChange;
	}

	function buildContactChanges(contactsWindow: ContactsWindow, shown: ShownContact[], companyChange: CompanyChange): ContactChanges;

	/**
	 * The same selection and order as prepareEntitySubmitData() of the field: the boxes with an entity.
	 */
	function collectShownContacts(boxes: SearchBox[]): ShownContact[];

	function computeCounters(contactsWindow: ContactsWindow, shown: ShownContact[], companyChange: CompanyChange): Counters;

	/**
	 * The order of the contacts after a change of the company: the contacts of the company in the order of the loader,
	 * then, with "Only the visible 10", the invisible ones shown before it the server called bound (PRD Q-084 (m)).
	 */
	function resolveCompanyShownIds(contactsWindow: ContactsWindow, shownBefore: ShownContact[]): number[];

	/**
	 * The link "More (M)" under the contacts of the field to the "Contacts" tab, only when M > 0.
	 */
	class WindowFooter {
		constructor(options?: WindowFooterOptions);
		render(): HTMLElement;
		update(counters: Counters): void;
		destroy(): void;
	}

	/**
	 * The question on a change of the company when the card has contacts out of the block:
	 * "Yes, unbind" - 'all', "Keep bound" - 'window', closed without a choice - null.
	 */
	class CompanyChangeQuestion {
		static ask(): Promise<CompanyChangeAnswer>;
	}

	/**
	 * A change of the company in the field: the question about the invisible contacts (only when there are any),
	 * the contacts of the company, then the answer goes to the window. Every start makes the previous unfinished one
	 * stale; a failed load changes neither the contacts nor the decision.
	 */
	class CompanyChangeFlow {
		constructor(options: CompanyChangeFlowOptions);
		getWindow(): ContactsWindow;
		start(companyId: number): Promise<CompanyChangeResult>;
	}
}
