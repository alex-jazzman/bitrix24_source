/* eslint-disable */
type SaveManyResult = {
	clients?: BX.Booking.Model.ClientData[];
	error?: Error;
};

declare namespace BX.Booking.Feature {
	const clientFeature: ClientFeature;

	class ClientFeature {
		saveMany(clients: BX.Booking.Model.ClientModel[]): Promise<SaveManyResult>;
		getLinkedContactByCompany(companyData: BX.Booking.Model.ClientData): Promise<BX.Booking.Model.ClientModel | undefined>;
		getContactById(id: number): Promise<BX.Booking.Model.ClientModel | undefined>;
		getCompanyById(id: number): Promise<BX.Booking.Model.ClientModel | undefined>;
		getLinkedContactByDeal(id: number): Promise<BX.Booking.Model.ClientModel | undefined>;
	}
}
