export { ContactsWindow } from './model/contacts-window';
export {
	buildContactChanges,
	collectShownContacts,
	computeCounters,
	resolveCompanyShownIds,
} from './feature/contact-changes';
export type { CompanyChange, ContactChanges, Counters, ShownContact } from './feature/contact-changes';
export { WindowFooter } from './component/window-footer';
export type { WindowFooterOptions } from './component/window-footer';
export { CompanyChangeQuestion } from './component/company-change-question';
export type { CompanyChangeAnswer } from './component/company-change-question';
export { CompanyChangeFlow } from './feature/company-change-flow';
export type {
	CompanyChangeFlowOptions,
	CompanyChangeResult,
	CompanyContactsLoadResult,
} from './feature/company-change-flow';
