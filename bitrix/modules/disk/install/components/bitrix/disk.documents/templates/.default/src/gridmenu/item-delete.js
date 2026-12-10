import { Loc, ajax as Ajax } from 'main.core';
import { AirButtonStyle, Button } from 'ui.buttons';
import { formatFileName, showAirMessageBox } from 'disk.air-message-box';
import { Options as GridOptions } from '../options';
import Item from './item';

export default class ItemDelete extends Item
{
	object: {id: number, name: string, isLink: boolean};

	constructor(trackedObjectId, itemData)
	{
		super(trackedObjectId, itemData);
		this.object = {
			id: itemData['dataset']['objectId'],
			name: itemData['dataset']['objectName'],
			isLink: itemData.dataset.isLink === true,
		};

		this.data['onclick'] = this.handleClick.bind(this);
	}

	handleClick()
	{
		this.emit('close');

		const phrases = this.getConfirmPhrases();

		showAirMessageBox({
			title: phrases.title,
			message: formatFileName(phrases.message, this.object.name),
			className: 'disk-air-message-box-equal-buttons',
			buttonsFactory: (messageBox) => {
				const cancelButton = messageBox.getCancelButton({
					style: AirButtonStyle.PLAIN_NO_ACCENT,
				});

				return [
					new Button({
						text: phrases.okButton,
						useAirDesign: true,
						style: AirButtonStyle.FILLED,
						onclick: (button) => {
							button.setWaiting(true);
							this.deleteObject(messageBox, button);
						},
					}),
					cancelButton,
				];
			},
		});
	}

	// a link is removed without the trash, so its confirmation must not mention the trash
	getConfirmPhrases(): {title: string, message: string, okButton: string}
	{
		if (this.object.isLink)
		{
			return {
				title: Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_LINK_TITLE'),
				message: Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_LINK_MESSAGE'),
				okButton: Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_LINK_OK_BUTTON'),
			};
		}

		return {
			title: Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_TITLE'),
			message: Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_MESSAGE'),
			okButton: Loc.getMessage('DISK_DOCUMENTS_ACT_DELETE_OK_BUTTON'),
		};
	}

	// BX.Promise does not pass fulfillment down the chain, so the outcome is handled in a single then().
	deleteObject(messageBox, button): Promise
	{
		return Ajax.runAction('disk.api.commonActions.markDeleted', {
			analyticsLabel: 'folder.list.dd',
			data: {
				objectId: this.object.id,
			},
		}).then(() => {
			messageBox.close();
			GridOptions.getCommonGrid().removeItemById(this.trackedObjectId);
		}, () => {
			button.setWaiting(false);
		});
	}

	static detect(itemData)
	{
		return itemData['id'] === 'delete';
	}
}
