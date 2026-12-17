/* eslint-disable */
type ClientDto = {
	id: number;
	type: {
		module: string;
		code: string;
	};
	data: {
		name: string;
		image: string;
		phones: string[];
		emails: string[];
		isHidden?: boolean;
	};
	isReturning: boolean;
};

type ClientSaveRequest = {
	companies: ClientCompanyRef[];
	companiesToAdd: ClientToAdd[];
	companiesToUpdate: ClientToUpdate[];
	contactsToAdd: ClientToAdd[];
	contactsToUpdate: ClientToUpdate[];
};

type ClientCompanyRef = {
	id?: number;
};

type ClientToAdd = {
	name?: string;
	phones: string[];
	emails: string[];
};

type ClientToUpdate = ClientToAdd & {
	id: number;
	hasStoredPhone: boolean;
	hasStoredEmail: boolean;
};

type ClientSaveResponse = {
	addedCompanyIds: number[];
	addedContactIds: number[];
};

declare namespace BX.Booking.Infrastructure.Service {
	const crmClientService: CrmClientService;

	class CrmClientService {
		fromDto(clientDto: ClientDto): BX.Booking.Model.ClientModel | null;
		saveMany(request: ClientSaveRequest): Promise<BX.Booking.Const.ServiceResult<ClientSaveResponse>>;
		getContactById(id: number): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.ClientModel | null>>;
		getCompanyById(id: number): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.ClientModel | null>>;
		getLinkedContactByCompany(companyId: number): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.ClientModel | null>>;
		getPrimaryContactIdByDeal(dealId: number): Promise<BX.Booking.Const.ServiceResult<number | null>>;
	}
}
