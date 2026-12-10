/* eslint-disable */
type PrivateSharingChange = {
	objectId: number;
	eventId: string;
};

type ChangeHandler = (change: PrivateSharingChange) => void;

declare namespace BX.Disk.SharingEvents {
	function emitPrivateSharingChanged(objectId: number): PrivateSharingChange;

	function subscribePrivateSharingChanged(handler: ChangeHandler): () => void;
}
