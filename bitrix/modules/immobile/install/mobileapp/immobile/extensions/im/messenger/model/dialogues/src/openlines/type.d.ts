import { MessengerModel } from '../../../base';

declare type OpenlinesModelState = {
	collection: Record<number, OpenlinesSessionModelState>,
};

declare type OpenlinesSessionModelState = {
	id: number,
	operatorId: number,
	chatId: number,
	status: OpenlinesSessionStatus,
	queueId: number,
	pinned: boolean,
	isClosed: boolean,
	operatorIsBot: boolean,
	silentMode: boolean,
	lineId: number,
	lineName: string,
	connectorId: string,
	connectorName: string,
	blockDate: number,
	blockReason: string,
	crm: OpenlinesCrm | null,
};

declare type OpenlinesCrm = {
	crmEnabled: boolean,
	crmEntityType: string,
	crmEntityId: number,
	leadId: number,
	companyId: number,
	contactId: number,
	dealId: number,
	links: OpenlinesCrmLinks,
};

declare type OpenlinesCrmLinkKey = 'lead' | 'deal' | 'contact' | 'company';

declare type OpenlinesCrmLinks = Partial<Record<OpenlinesCrmLinkKey, string>>;

declare type OpenlinesModelActions =
	'dialoguesModel/openlinesModel/set'
	| 'dialoguesModel/openlinesModel/update'
	| 'dialoguesModel/openlinesModel/delete'
;

declare type OpenlinesModelMutation =
	'update'
	| 'add'
	| 'delete'
;

declare type OpenlinesUpdateAction = 'update';
declare type OpenlinesUpdateData = Array<{
	chatId: number,
	fields: OpenlinesSessionModelState,
}>

declare type OpenlinesSetAction = 'set';
declare type OpenlinesSetData = Array<{
	chatId: number,
	fields: OpenlinesSessionModelState,
}>

declare type OpenlinesDeleteAction = 'delete';
declare type OpenlinesDeleteData = {
	chatId: number,
};

declare type OpenlinesModel = MessengerModel<OpenlinesModelState>;

declare type OpenlinesSessionStatus = 'new' | 'work' | 'answered';
