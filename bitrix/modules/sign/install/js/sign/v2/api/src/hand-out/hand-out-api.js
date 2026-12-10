import { post, postDownload } from '../request';
import {
	type HandOutDeliveryMethod,
	type HandOutGetResponse,
	type HandOutPreviewVolumeResponse,
	type HandOutRecipient,
	type HandOutRunResponse,
} from './type';

/**
 * Transport of handing documents out to a group of employees. Both calls speak in entities of the
 * selector and never in people: the composition of a group is read on the server, so the screen the
 * group was chosen on never learns who stands behind it.
 *
 * A set of templates is sent as plain identifiers - a kit chosen in the field is unfolded by the caller
 * through the data of its element, not by this transport.
 */
export class HandOutApi
{
	get(operationId: number, cursor: string = '', limit: number = 0): Promise<HandOutGetResponse>
	{
		return post('sign.api_v1.b2e.handOut.get', { operationId, cursor, limit });
	}

	/**
	 * Starts the hand-out. The answer comes back before the copies do: the operation and its positions
	 * are written, the queue builds the documents afterwards, so the caller gets the identifier of the
	 * operation and the volume it was accepted with.
	 */
	run(
		recipients: HandOutRecipient[],
		templateIds: number[],
		deliveryMethods: HandOutDeliveryMethod[],
	): Promise<HandOutRunResponse>
	{
		return post('sign.api_v1.b2e.handOut.run', { recipients, templateIds, deliveryMethods });
	}

	/**
	 * The volume the hand-out would have and what the person starting it should know beforehand. Nothing
	 * is written, so an unfilled field arrives as a warning of a successful answer and not as a refusal:
	 * the form asks about its own state on every change.
	 */
	previewVolume(
		recipients: HandOutRecipient[],
		templateIds: number[],
		deliveryMethods: HandOutDeliveryMethod[],
	): Promise<HandOutPreviewVolumeResponse>
	{
		return post('sign.api_v1.b2e.handOut.previewVolume', { recipients, templateIds, deliveryMethods });
	}

	downloadArchive(operationId: number, itemIds: number[]): void
	{
		postDownload('sign.api_v1.b2e.handOut.downloadArchive', {
			operationId,
			itemIds: [...itemIds],
		});
	}
}
