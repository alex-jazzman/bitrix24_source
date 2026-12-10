<?php

declare(strict_types=1);

use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Integration\AiAssistant\ActivityAiPropertyConverter;
use Bitrix\Bizproc\Integration\AiAssistant\Interface\IBPActivityAiDescription;
use Bitrix\Bizproc\Internal\Entity\Activity\Setting;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCollection;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingOption;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingOptionCollection;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\Loader;
use Bitrix\Vibecodeconnector\Public\Provider\CatalogProvider;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

class CBPAiVibecodeconnectorAppApiActivity implements IBPActivityAiDescription
{
	public function getAiDescribedSettings(array $documentType): SettingCollection
	{
		$appOptions = new SettingOptionCollection();
		if (Loader::includeModule('vibecodeconnector'))
		{
			$userId = (int)CurrentUser::get()->getId();
			$options = (new CatalogProvider())->getAiAppOptions($userId, requiresExternalApi: true);
			foreach ($options as $option)
			{
				$appOptions->add(new SettingOption(id: $option['id'], name: $option['name']));
			}
		}

		return (new SettingCollection())
			->add(new Setting(
				name: 'WaitResult',
				description: 'Y to wait for the answer of the solution and publish its fields to the next steps,'
					. ' N to send the call and go on at once.',
				type: ActivityAiPropertyConverter::settingTypeOf(FieldType::BOOL),
				defaultValue: 'N',
			))
			->add(new Setting(
				name: 'Timeout',
				description: 'How many seconds to wait for the answer when WaitResult is Y; greater than zero.',
				type: ActivityAiPropertyConverter::settingTypeOf(FieldType::INT),
			))
			->add(new Setting(
				name: 'AppId',
				description: 'Identifier of the Vibecode solution whose method the step calls. Only the solutions'
					. ' listed in the options are available to the author of the template. The token and the'
					. ' method of the solution are set by a person in the settings of the step.',
				type: ActivityAiPropertyConverter::settingTypeOf(FieldType::INT),
				required: true,
				options: $appOptions,
			))
		;
	}
}
