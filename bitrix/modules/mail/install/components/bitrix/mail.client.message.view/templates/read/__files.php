<?php

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Viewer;
use Bitrix\Disk\ZipNginx;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) die();

/** @var array $message */

?>
<?php
if (!empty($message['__files'])):
	$viewerItemAttributes = function ($item) use (&$message)
	{
		$attributes = Viewer\ItemAttributes::tryBuildByFileId($item['fileId'], $item['url'])
			->setTitle($item['name'])
			->setGroupBy(sprintf('mail_msg_%u_file', $message['ID']))
			->addAction(array(
				'type' => 'download',
			));

		if (isset($item['objectId']) && $item['objectId'] > 0)
		{
			$attributes->addAction(array(
				'type' => 'copyToMe',
				'text' => Loc::getMessage('MAIL_DISK_ACTION_SAVE_TO_OWN_FILES'),
				'action' => 'BX.Disk.Viewer.Actions.runActionCopyToMe',
				'params' => array(
					'objectId' => $item['objectId'],
				),
				'extension' => 'disk.viewer.actions',
				'buttonIconClass' => 'ui-btn-icon-cloud',
			));
		}

		return $attributes;
	};

	$diskFiles = $message['__diskFiles'] ?? [];
	?>
	<div id="mail_msg_<?=$message['ID'] ?>_files_images_list" class="mail-msg-view-file-inner">
		<?php foreach ($message['__files'] as $item): ?>
			<?php if (empty($item['preview'])) continue; ?>
			<a class="mail-msg-view-file-item-image mail-msg-view-file-item-clickable"
				data-testid="mail-message-view-attachment"
				href="<?=htmlspecialcharsbx($item['url']) ?>"
				target="_blank"
				<?=$viewerItemAttributes($item) ?>>
				<span class="mail-msg-view-file-link-image">
					<img class="mail-msg-view-file-item-img" data-testid="mail-message-view-attachment-preview"
						src="<?=htmlspecialcharsbx($item['preview']) ?>" alt="">
				</span>
				<span class="mail-msg-view-file-content">
					<span class="mail-msg-view-file-link"><?=htmlspecialcharsbx($item['name']) ?></span>
					<span class="mail-msg-view-file-link-info"><?=htmlspecialcharsbx($item['size']) ?></span>
				</span>
			</a>
		<?php endforeach ?>
	</div>
	<div class="mail-msg-view-file-inner">
		<?php foreach ($message['__files'] as $item): ?>
			<?php if (!empty($item['preview'])) continue; ?>
			<?php $extension = \Bitrix\Main\IO\Path::getExtension($item['name']); ?>
			<div class="mail-msg-view-file-item mail-msg-view-file-item-clickable diskuf-files-entity"
				data-testid="mail-message-view-attachment">
				<?php // the icon of the file type is built on the client over this placeholder ?>
				<span class="mail-msg-view-file-icon" data-extension="<?=htmlspecialcharsbx($extension) ?>" aria-hidden="true"></span>
				<div class="mail-msg-view-file-content">
					<a class="mail-msg-view-file-link" data-testid="mail-message-view-attachment-open" href="<?=htmlspecialcharsbx($item['url']) ?>" target="_blank"
						<?php if (preg_match('/^n\d+$/i', $item['id'])) echo $viewerItemAttributes($item); ?>>
						<?=htmlspecialcharsbx($item['name']) ?>
					</a>
					<div class="mail-msg-view-file-link-info"><?=htmlspecialcharsbx($item['size']) ?></div>
				</div>
				<a class="mail-msg-view-file-download" href="<?=htmlspecialcharsbx($item['url']) ?>"
					download="<?=htmlspecialcharsbx($item['name']) ?>"
					data-testid="mail-message-view-attachment-download"
					title="<?=htmlspecialcharsbx((string)Loc::getMessage('MAIL_MESSAGE_ATTACHMENT_DOWNLOAD')) ?>"
					aria-label="<?=htmlspecialcharsbx((string)Loc::getMessage('MAIL_MESSAGE_ATTACHMENT_DOWNLOAD')) ?>: <?=htmlspecialcharsbx($item['name']) ?>">
					<span class="ui-icon-set --o-download" aria-hidden="true"></span>
				</a>
			</div>
		<?php endforeach ?>
	</div>
	<?php
	// Re-downloading is offered for every letter with files: a resync also replaces broken files and
	// puts inline images back into the body when the count of attachments is already complete.
	$canDownloadArchive = \Bitrix\Main\Loader::includeModule('disk')
		&& !empty($diskFiles)
		&& ZipNginx\Configuration::isEnabled()
	;
	?>
	<div class="mail-msg-view-file-toolbar">
		<div class="mail-msg-view-file-secondary-actions">
			<button type="button" id="mail_msg_<?=$message['ID'] ?>_refresh_files_button" class="mail-msg-refresh-files-button" data-testid="mail-message-view-refresh-attachments">
				<span class="mail-msg-refresh-files-button-icon" aria-hidden="true"></span>
				<span><?=Loc::getMessage('MAIL_MESSAGE_REFRESH_FILES');?></span>
			</button>
		</div>
		<?php // the menu of the switch is built on the client over this trigger ?>
		<button type="button" class="mail-msg-view-file-view-switch js-msg-view-attachments-view"
			data-testid="mail-message-view-attachments-view"
			aria-label="<?=htmlspecialcharsbx((string)Loc::getMessage('MAIL_MESSAGE_ATTACHMENTS_VIEW')) ?>"></button>
	</div>
	<?php if ($canDownloadArchive): ?>
		<?php $href = \Bitrix\Disk\Driver::getInstance()->getUrlManager()->getUrlDownloadController('downloadArchive', array(
			'fileId' => 0,
			'objectIds' => array_column($diskFiles, 'objectId'),
			'signature' => \Bitrix\Disk\Security\ParameterSigner::getArchiveSignature(array_column($diskFiles, 'objectId')),
			'mail_uf_message_token' => (string)($_REQUEST['mail_uf_message_token'] ?? ''),
		)) ?>
		<div class="mail-msg-view-file-archive-block">
			<a class="mail-msg-view-file-archive-link" href="<?=htmlspecialcharsbx($href) ?>" data-testid="mail-message-view-download-archive"><?=Loc::getMessage('MAIL_MESSAGE_ATTACHMENTS_DOWNLOAD_ALL') ?></a>
			<span class="mail-msg-view-file-link-info">&nbsp;(<?=\CFile::formatSize(array_sum(array_column($diskFiles, 'bytes'))) ?>)</span>
		</div>
	<?php endif ?>
<?php endif ?>
