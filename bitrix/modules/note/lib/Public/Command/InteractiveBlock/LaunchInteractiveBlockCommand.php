<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command\InteractiveBlock;

use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Error;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Integration\AiAssistant\CopilotRequestGate;
use Bitrix\Note\Internal\Repository\CollectionRepository;
use Bitrix\Note\Internal\Service\InteractiveBlock\GenerationContextBuilder;
use Bitrix\Note\Internal\Service\InteractiveBlock\InteractiveBlockAccess;
use Bitrix\Note\Internal\Service\InteractiveBlock\LaunchToken;
use Bitrix\Note\Internal\Service\InteractiveBlock\PresetRegistry;

/**
 * Starts the build of an interactive block: writes the author's request with the rules of the block into a new
 * copilot chat and hands back a token that lets the same tab adopt the answer of that chat.
 *
 * The rules are put into the request here, on the server, so the page cannot swap them. The text of the article is
 * not read here: the agent reads it itself, and an empty article is refused by the agent by its own rule.
 *
 * @return Result data: chatId, launchToken
 */
class LaunchInteractiveBlockCommand extends AbstractCommand
{
	public const INVALID_PROMPT = 'INVALID_PROMPT';

	private const PROMPT_MAX_LENGTH = 4000;

	public function __construct(
		private readonly int $userId,
		private readonly int $documentId,
		private readonly string $prompt,
		private readonly string $format,
		private readonly InteractiveBlockAccess $access = new InteractiveBlockAccess(),
		private readonly CopilotRequestGate $gate = new CopilotRequestGate(),
		private readonly GenerationContextBuilder $contextBuilder = new GenerationContextBuilder(),
		private readonly LaunchToken $launchToken = new LaunchToken(),
		private readonly PresetRegistry $presetRegistry = new PresetRegistry(),
	)
	{
	}

	protected function execute(): Result
	{
		$result = new Result();

		$access = $this->access->check($this->userId, $this->documentId);
		if (!$access->isSuccess())
		{
			return $result->addErrors($access->getErrors());
		}

		$prompt = trim($this->prompt);
		$length = mb_strlen($prompt);
		if ($length === 0 || $length > self::PROMPT_MAX_LENGTH)
		{
			return $result->addError(new Error('The request is empty or too long.', self::INVALID_PROMPT));
		}

		$format = $this->presetRegistry->isKnown($this->format) ? $this->format : PresetRegistry::FORMAT_OTHER;

		$collectionId = (int)$access->getData()['collectionId'];
		$title = (string)$access->getData()['title'];
		$document = [
			'product' => (string)Loc::getMessage('NOTE_INTERACTIVE_BLOCK_PRODUCT_NAME'),
			'id' => $this->documentId,
			'title' => $title,
			'collectionId' => $collectionId,
			'collectionTitle' => $this->readCollectionTitle($collectionId),
			'canEdit' => true,
		];

		$sent = $this->gate->send(
			$this->userId,
			$this->chatTitle($title),
			$prompt,
			$this->contextBuilder->build($document, $format),
		);
		if (!$sent->isSuccess())
		{
			return $result->addErrors($sent->getErrors());
		}

		$chatId = (int)$sent->getData()[CopilotRequestGate::CHAT_ID_KEY];

		return $result->setData([
			'chatId' => $chatId,
			'launchToken' => $this->launchToken->issue($this->documentId, $chatId, $this->userId),
		]);
	}

	protected function readCollectionTitle(int $collectionId): string
	{
		return (string)(new CollectionRepository())->getById($collectionId)?->getName();
	}

	private function chatTitle(string $title): string
	{
		$title = trim($title);

		return $title === ''
			? (string)Loc::getMessage('NOTE_INTERACTIVE_BLOCK_CHAT_TITLE_UNTITLED')
			: (string)Loc::getMessage('NOTE_INTERACTIVE_BLOCK_CHAT_TITLE', ['#TITLE#' => $title])
		;
	}
}
