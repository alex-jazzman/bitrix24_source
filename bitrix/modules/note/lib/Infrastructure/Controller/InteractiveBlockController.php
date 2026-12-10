<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Command\Exception\CommandException;
use Bitrix\Main\Engine\ActionFilter\CloseSession;
use Bitrix\Main\Engine\ActionFilter\HttpMethod;
use Bitrix\Main\Engine\Controller;
use Bitrix\Main\Error;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Viewer\ItemAttributes;
use Bitrix\Note\Internal\Integration\AiAssistant\CopilotRequestGate;
use Bitrix\Note\Internal\Service\InteractiveBlock\HtmlBlockValidator;
use Bitrix\Note\Internal\Service\InteractiveBlock\HtmlFileImporter;
use Bitrix\Note\Internal\Service\InteractiveBlock\InteractiveBlockAccess;
use Bitrix\Note\Internal\Service\NoteFileUrlService;
use Bitrix\Note\Public\Command\InteractiveBlock\AdoptInteractiveBlockFileCommand;
use Bitrix\Note\Public\Command\InteractiveBlock\LaunchInteractiveBlockCommand;

/**
 * Interactive block built by BitrixGPT: `launch` writes the request into a new copilot chat, `adopt` takes the file
 * of the bot from that chat into the article. The class name is part of the action ids the editor calls.
 */
class InteractiveBlockController extends Controller
{
	private const ERROR_CODES = [
		InteractiveBlockAccess::ACCESS_DENIED => ErrorCodeDictionary::ACCESS_DENIED,
		InteractiveBlockAccess::DOCUMENT_UNAVAILABLE => ErrorCodeDictionary::INTERACTIVE_BLOCK_DOCUMENT_UNAVAILABLE,
		InteractiveBlockAccess::AI_UNAVAILABLE => ErrorCodeDictionary::INTERACTIVE_BLOCK_AI_UNAVAILABLE,
		LaunchInteractiveBlockCommand::INVALID_PROMPT => ErrorCodeDictionary::INTERACTIVE_BLOCK_INVALID_PROMPT,
		CopilotRequestGate::BOT_NOT_REGISTERED => ErrorCodeDictionary::INTERACTIVE_BLOCK_LAUNCH_FAILED,
		CopilotRequestGate::CHAT_NOT_CREATED => ErrorCodeDictionary::INTERACTIVE_BLOCK_LAUNCH_FAILED,
		CopilotRequestGate::MESSAGE_NOT_WRITTEN => ErrorCodeDictionary::INTERACTIVE_BLOCK_LAUNCH_FAILED,
		AdoptInteractiveBlockFileCommand::INVALID_TOKEN => ErrorCodeDictionary::INTERACTIVE_BLOCK_INVALID_TOKEN,
		AdoptInteractiveBlockFileCommand::CHAT_NOT_PRIVATE => ErrorCodeDictionary::INTERACTIVE_BLOCK_CHAT_NOT_PRIVATE,
		AdoptInteractiveBlockFileCommand::NOT_BOT_FILE => ErrorCodeDictionary::INTERACTIVE_BLOCK_NOT_BOT_FILE,
		HtmlFileImporter::FILE_NOT_FOUND => ErrorCodeDictionary::INTERACTIVE_BLOCK_FILE_NOT_FOUND,
		HtmlFileImporter::SAVE_FAILED => ErrorCodeDictionary::INTERACTIVE_BLOCK_SAVE_FAILED,
		AdoptInteractiveBlockFileCommand::BUSY => ErrorCodeDictionary::INTERACTIVE_BLOCK_BUSY,
		HtmlBlockValidator::NOT_HTML => ErrorCodeDictionary::INTERACTIVE_BLOCK_NOT_HTML,
		HtmlBlockValidator::TOO_LARGE => ErrorCodeDictionary::INTERACTIVE_BLOCK_TOO_LARGE,
		HtmlBlockValidator::EXTERNAL_RESOURCE => ErrorCodeDictionary::INTERACTIVE_BLOCK_EXTERNAL_RESOURCE,
	];

	private const MESSAGE_PREFIX = 'NOTE_INTERACTIVE_BLOCK_ERROR_';

	protected function getDefaultPreFilters(): array
	{
		return array_merge(
			parent::getDefaultPreFilters(),
			[
				new ActionFilter\NoteAccess(),
			],
		);
	}

	public function configureActions(): array
	{
		return [
			'launch' => [
				'+prefilters' => [
					new HttpMethod([HttpMethod::METHOD_POST]),
					new CloseSession(),
					new ActionFilter\InteractiveBlockLaunchRateLimiter(),
				],
			],
			'adopt' => [
				'+prefilters' => [
					new HttpMethod([HttpMethod::METHOD_POST]),
					new CloseSession(),
				],
			],
		];
	}

	/**
	 * @return array{chatId: int, launchToken: string}|null
	 */
	public function launchAction(int $documentId = 0, string $prompt = '', string $format = ''): ?array
	{
		$data = $this->runCommand(
			$this->createLaunchCommand($this->getCurrentUserId(), $documentId, $prompt, $format),
		);
		if ($data === null)
		{
			return null;
		}

		return [
			'chatId' => (int)$data['chatId'],
			'launchToken' => (string)$data['launchToken'],
		];
	}

	/**
	 * The answer has the fields the uploader of the editor puts into customData of a file it has just loaded.
	 *
	 * @return array{fileId: int, documentId: int, collectionId: int, name: string, size: int, showUrl: string,
	 *     downloadUrl: string, viewerAttrs: array}|null
	 */
	public function adoptAction(
		int $documentId = 0,
		int $chatId = 0,
		int $messageId = 0,
		int $diskFileId = 0,
		string $launchToken = '',
	): ?array
	{
		$data = $this->runCommand(
			$this->createAdoptCommand(
				$this->getCurrentUserId(),
				$documentId,
				$chatId,
				$messageId,
				$diskFileId,
				$launchToken,
			),
		);
		if ($data === null)
		{
			return null;
		}

		$fileId = (int)$data['fileId'];
		$name = (string)$data['name'];
		$showUrl = $this->createShowUrl($fileId);

		return [
			'fileId' => $fileId,
			'documentId' => $documentId,
			'collectionId' => (int)$data['collectionId'],
			'name' => $name,
			'size' => (int)$data['size'],
			'showUrl' => $showUrl,
			'downloadUrl' => $showUrl,
			'viewerAttrs' => $this->createViewerAttrs($fileId, $showUrl, $name),
		];
	}

	protected function createLaunchCommand(
		int $userId,
		int $documentId,
		string $prompt,
		string $format,
	): AbstractCommand
	{
		return new LaunchInteractiveBlockCommand($userId, $documentId, $prompt, $format);
	}

	protected function createAdoptCommand(
		int $userId,
		int $documentId,
		int $chatId,
		int $messageId,
		int $diskFileId,
		string $launchToken,
	): AbstractCommand
	{
		return new AdoptInteractiveBlockFileCommand(
			userId: $userId,
			documentId: $documentId,
			chatId: $chatId,
			messageId: $messageId,
			diskFileId: $diskFileId,
			launchToken: $launchToken,
		);
	}

	protected function createShowUrl(int $fileId): string
	{
		return NoteFileUrlService::createShowUrl($fileId);
	}

	protected function createViewerAttrs(int $fileId, string $showUrl, string $name): array
	{
		return ItemAttributes::tryBuildByFileId($fileId, $showUrl)->setTitle($name)->toDataSet();
	}

	protected function getCurrentUserId(): int
	{
		return (int)$this->getCurrentUser()?->getId();
	}

	private function runCommand(AbstractCommand $command): ?array
	{
		try
		{
			$result = $command->run();
		}
		catch (CommandException $exception)
		{
			Application::getInstance()->getExceptionHandler()->writeToLog($exception->getPrevious() ?? $exception);
			$this->addInteractiveBlockError('');

			return null;
		}

		if (!$result->isSuccess())
		{
			$this->addInteractiveBlockError((string)$result->getError()?->getCode());

			return null;
		}

		return $result->getData();
	}

	private function addInteractiveBlockError(string $commandCode): void
	{
		$code = self::ERROR_CODES[$commandCode] ?? ErrorCodeDictionary::INTERACTIVE_BLOCK_FAILED;
		// The phrase is named by the wire code without the prefix of the module: NOTE_ACCESS_DENIED -> ACCESS_DENIED.
		$message = Loc::getMessage(self::MESSAGE_PREFIX . preg_replace('/^NOTE_(INTERACTIVE_BLOCK_)?/', '', $code));

		$this->addError(new Error((string)$message, $code));
	}
}
