import { Loc, Tag, Text } from 'main.core';
import { Api } from 'sign.v2.api';
import { UI } from 'ui.notification';
import { Uploader } from 'ui.stamp.uploader';
import Dummy from './dummy';
import Block from './block';

export default class MyStamp extends Dummy
{
	static currentBlock: Block;

	dataSrc: string;
	#uploader: Uploader;
	#api: Api;

	constructor(block: Block)
	{
		super(block);

		const member = block.blocksManager.getMemberByPart(block.getMemberPart());
		this.#uploader = new Uploader({
			controller: {
				upload: 'sign.upload.stampUploadController',
			},
			contact: {
				id: 0,
				label: member?.name ?? '',
			},
		});
		this.#uploader.subscribe('onSaveAsync', async (event) => {
			MyStamp.currentBlock.await(true);
			const eventData = event.getData();
			if (!eventData?.file?.serverId)
			{
				return;
			}

			this.dataSrc = eventData.file.serverPreviewUrl;
			this.#saveStamp(MyStamp.currentBlock, eventData.file.serverId);
		});
		this.#api = new Api();
	}

	/**
	 * Returns true if block is in singleton mode.
	 * @return {boolean}
	 */
	isSingleton(): boolean
	{
		return true;
	}

	/**
	 * Returns true if style panel mast be showed.
	 * @return {boolean}
	 */
	isStyleAllowed(): boolean
	{
		return false;
	}

	/**
	 * Returns initial dimension of block.
	 * @return {width: number, height: number}
	 */
	getInitDimension(): {width: number, height: number}
	{
		return {
			width: 151,
			height: 151
		};
	}

	/**
	 * Returns action button for edit content.
	 * @return {HTMLElement}
	 */
	getActionButton(): HTMLElement
	{
		const title = this.data.__view?.base64 ?
			Loc.getMessage('SIGN_EDITOR_BLOCK_CHANGE_STAMP') :
			Loc.getMessage('SIGN_EDITOR_BLOCK_LOAD_STAMP');

		return Tag.render`
			<div class="sign-document__block-style-btn --funnel">
				<button onclick="${this.#onActionClick.bind(this)}" data-role="action">
					${title}
				</button>
			</div>
		`;
	}

	/**
	 * Calls when action button was clicked.
	 * @param {PointerEvent} event
	 */
	#onActionClick(event: PointerEvent)
	{
		MyStamp.currentBlock = this.block;
		this.#uploader.show();
	}

	/**
	 * Saves stamp to backend.
	 * @param {Block} block
	 * @param {string} fileId
	 */
	async #saveStamp(block: Block, fileId: string)
	{
		const memberPart = block.getMemberPart();
		const member = block.blocksManager.getMemberByPart(memberPart);
		// The answer is taken as it comes and shown here, so the notification of the api layer is turned
		// off: the stamp of the company is refused whenever the caller may not change that company in
		// CRM, and that is a reason the user has to read, not a silently closed dialog.
		const response = await this.#api.saveStamp(member.uid, fileId, false);
		const error = response?.errors?.[0];
		if (response?.status === 'error' || error)
		{
			this.#notifyStampError(error?.message);
			// Without this the block would keep the awaiting state it was put in before the upload and
			// promise a stamp that was never stored.
			block.await(false);

			return;
		}

		block.assign();
		const layout = MyStamp.currentBlock.getLayout();
		const button = layout.querySelector('button[data-role="action"]');
		button.textContent = Loc.getMessage('SIGN_EDITOR_BLOCK_CHANGE_STAMP');
	}

	#notifyStampError(message: ?string)
	{
		UI.Notification.Center.notify({
			content: Text.encode(message || Loc.getMessage('SIGN_EDITOR_ERROR_STAMP_NOT_SAVED')),
			autoHideDelay: 3000,
			width: 480,
		});
	}

	/**
	 * Returns type's content in view mode.
	 * @return {HTMLElement | string}
	 */
	getViewContent(): HTMLElement | string
	{
		let src = null;

		if (this.data.__view?.base64)
		{
			src = 'data:image;base64,' + this.data.__view.base64;
		}

		if (src)
		{
			return Tag.render`
				<div class="sign-document__block-content_stamp" style="background-image: url(${src})"></div>
			`;
		}
		else
		{
			return Tag.render`
				<div class="sign-document__block-content_member-nodata --stamp"></div>
			`;
		}
	}
}
