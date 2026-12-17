declare type SidebarOpenlineCrmRowLocKey =
	'IMMOBILE_SIDEBAR_OPENLINE_CRM_DEAL'
	| 'IMMOBILE_SIDEBAR_OPENLINE_CRM_LEAD'
	| 'IMMOBILE_SIDEBAR_OPENLINE_CRM_CONTACT'
	| 'IMMOBILE_SIDEBAR_OPENLINE_CRM_COMPANY'
;

declare type SidebarOpenlineCrmRow = {
	id: OpenlinesCrmLinkKey,
	entityId: number,
	titleLocKey: SidebarOpenlineCrmRowLocKey,
	titleLocReplacements: { '#ID#': string },
};

declare type SidebarOpenlineViewCallbacks = {
	callUserProfile?: () => any,
	openCrmEntity?: (entity: OpenlinesCrmLinkKey) => void,
};

declare type SidebarOpenlineViewProps = SidebarViewDefaultProps & {
	callbacks?: SidebarOpenlineViewCallbacks,
};
