/**
 * @module im/messenger/controller/dialog/lib/message-menu/src/saver/disk-saver
 */
jn.define('im/messenger/controller/dialog/lib/message-menu/src/saver/disk-saver', (require, exports, module) => {
	const { FileDownloadType, Analytics, ErrorType } = require('im/messenger/const');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { getRestErrorCode } = require('im/messenger/provider/services/disk');
	const { BaseSaver } = require('im/messenger/controller/dialog/lib/message-menu/src/saver/base-saver');
	const { showDownloadRestrictedToast } = require(
		'im/messenger/controller/dialog/lib/message-menu/src/saver/save-toast',
	);

	/**
	 * @class DiskSaver
	 */
	class DiskSaver extends BaseSaver
	{
		async save()
		{
			try
			{
				const filesIds = this.getFiles().map((file) => file.id);
				await this.dialogLocator.get('disk-service').save(filesIds);
				this.showSuccessSaveToast();
				this.sendAnalytics();
			}
			catch (error)
			{
				this.logger.error('DiskSaver.onDownloadToDisk.catch', error);

				// The refusal of the policy is named to the person: the portal does not allow the
				// export, and that must not look like a save that failed on its way.
				if (getRestErrorCode(error) === ErrorType.file.videoNoteDownloadRestricted)
				{
					showDownloadRestrictedToast({ parentWidget: this.parentWidget });

					return;
				}

				this.downloadFailure(Analytics.DownloadErrorStatus.toDisk);
			}
		}

		getType()
		{
			return FileDownloadType.disk;
		}

		sendAnalytics()
		{
			AnalyticsService.getInstance().sendDownloadToDisk(this.getAnalyticsParams());
		}
	}

	module.exports = {
		/**
		 * @param {BaseSaver} props
		 * @returns {DiskSaver}
		 */
		diskSaver: (props) => new DiskSaver(props),
	};
});
