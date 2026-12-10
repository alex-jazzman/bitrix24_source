<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\AiAssistant;

use Bitrix\Im\V2\Chat;
use Bitrix\Im\V2\Chat\ChatFactory;
use Bitrix\Imbot\Bot\CopilotChatBot;
use Bitrix\Main\Diag\LoggerFactory;
use Bitrix\Main\Error;
use Bitrix\Main\Loader;
use Bitrix\Main\Result;

/**
 * Writes the request that builds an interactive block into a new copilot chat of the user and the bot, and
 * removes the chat when the message could not be written. Ported from
 * biconnector/lib/Internal/Integration/AiAssistant/AiAgentsChatGate.php (launch and its rollback).
 *
 * Every request opens a chat of its own: the chat is the block's conversation, so an earlier one is never reused.
 * Calls into im sit behind protected seams, so the gate is unit-testable without a portal.
 */
class CopilotRequestGate
{
	public const BOT_NOT_REGISTERED = 'BOT_NOT_REGISTERED';
	public const CHAT_NOT_CREATED = 'CHAT_NOT_CREATED';
	public const MESSAGE_NOT_WRITTEN = 'MESSAGE_NOT_WRITTEN';

	public const CHAT_ID_KEY = 'chatId';

	// IM_MESSAGE_CHAT: a literal, since the constant exists only once im is loaded.
	private const MESSAGE_TYPE_CHAT = 'C';
	private const LOGGER_ID = 'note.interactive_block.copilot_gate';

	/**
	 * @param array $pageContext COPILOT_PAGE_CONTEXT of the author's message.
	 * @return Result Chat id in CHAT_ID_KEY, or a refusal code.
	 */
	public function send(int $userId, string $chatTitle, string $prompt, array $pageContext): Result
	{
		$result = new Result();

		$botId = $this->getBotId();
		if ($botId <= 0)
		{
			return $result->addError(new Error('Copilot chat bot is not registered.', self::BOT_NOT_REGISTERED));
		}

		$chatId = $this->createChat($userId, $botId, $chatTitle);
		if ($chatId <= 0)
		{
			return $result->addError(new Error('Copilot chat was not created.', self::CHAT_NOT_CREATED));
		}

		// The agent mode lets the bot call note.document.get; without it the request still goes, only weaker.
		if (!$this->setAgentMode($chatId))
		{
			$this->log('Interactive block: agent mode was not set for the copilot chat', ['chatId' => $chatId]);
		}

		try
		{
			$messageId = $this->addMessage([
				'FROM_USER_ID' => $userId,
				'TO_CHAT_ID' => $chatId,
				'MESSAGE' => $prompt,
				'MESSAGE_TYPE' => self::MESSAGE_TYPE_CHAT,
				'PARAMS' => [
					'COPILOT_PAGE_CONTEXT' => $pageContext,
				],
				// The message is stored before the deferred AI request runs.
				'WAIT_FULL_EXECUTION' => 'N',
			]);
		}
		catch (\Throwable $throwable)
		{
			$this->log('Interactive block: request message was not written', [
				'chatId' => $chatId,
				'exception' => $throwable,
			]);
			$messageId = false;
		}

		if ($messageId === false)
		{
			$this->deleteChat($chatId);

			return $result->addError(new Error('Request message was not written.', self::MESSAGE_NOT_WRITTEN));
		}

		return $result->setData([self::CHAT_ID_KEY => $chatId]);
	}

	/**
	 * The bot that answers in the chat; 0 when im or imbot is missing.
	 */
	public function getBotId(): int
	{
		return Loader::includeModule('im') && Loader::includeModule('imbot')
			? (int)CopilotChatBot::getBotId()
			: 0
		;
	}

	protected function createChat(int $userId, int $botId, string $title): int
	{
		$addResult = ChatFactory::getInstance()->addChat([
			'TYPE' => Chat::IM_TYPE_COPILOT,
			'TITLE' => $title,
			'AUTHOR_ID' => $userId,
			'USERS' => [$userId, $botId],
		]);

		return $addResult->isSuccess() && $addResult->hasResult() ? (int)$addResult->getChatId() : 0;
	}

	/**
	 * aiassistant keeps the mode per chat and routes every request of an orchestrated chat to the agent.
	 */
	protected function setAgentMode(int $chatId): bool
	{
		try
		{
			$repository = \Bitrix\AiAssistant\Core\Repository\ChatRouterModeRepository::class;

			return Loader::includeModule('aiassistant')
				&& class_exists($repository)
				&& method_exists($repository, 'setOrchestratedMode')
				&& (new $repository())->setOrchestratedMode($chatId)
			;
		}
		catch (\Throwable $throwable)
		{
			$this->log('Interactive block: agent mode failed', ['chatId' => $chatId, 'exception' => $throwable]);

			return false;
		}
	}

	protected function addMessage(array $fields): int|false
	{
		$messageId = \CIMMessenger::Add($fields);

		return $messageId === false ? false : (int)$messageId;
	}

	protected function deleteChat(int $chatId): void
	{
		try
		{
			Chat::getInstance($chatId)->deleteChat();
		}
		catch (\Throwable $throwable)
		{
			$this->log('Interactive block: rollback of the copilot chat failed', [
				'chatId' => $chatId,
				'exception' => $throwable,
			]);
		}
	}

	private function log(string $message, array $context): void
	{
		try
		{
			(new LoggerFactory())
				->createDefault()
				?->warning($message, ['loggerId' => self::LOGGER_ID, ...$context])
			;
		}
		catch (\Throwable)
		{
		}
	}
}
