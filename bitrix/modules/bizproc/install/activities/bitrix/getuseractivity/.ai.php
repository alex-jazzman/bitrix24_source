<?php

use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Integration\AiAssistant\ActivityAiPropertyConverter;
use Bitrix\Bizproc\Integration\AiAssistant\Interface\IBPActivityAiDescription;
use Bitrix\Bizproc\Internal\Entity\Activity\Setting;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCollection;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingOption;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingOptionCollection;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * Hand-written schema: the activity predates the machine-readable properties map and draws its dialog in
 * `properties_dialog.php`, so the auto-describer had nothing to read. Every setting it holds travelled as a
 * passthrough name instead ({@see CBPGetUserActivity::getAiPassthroughSettingNames}) - accepted by name, with
 * neither a type nor a list of values behind it - and the agent was told only that eight names exist.
 *
 * Covers exactly the eight names a save writes ({@see CBPGetUserActivity::GetPropertiesDialogValues} assigns a
 * fresh `Properties` built of those eight and nothing else). `GetUser` is the result of the block, not a
 * setting, and stays out.
 *
 * `UserType` carries `allowSelection`, and that is not decoration: the dialog offers an expression field beside
 * the list and stores what it holds under the same name, so a template whose type is `{=Variable:Whom}` would be
 * refused by the option check without it - and a refused block costs the agent the whole template, since a write
 * replaces the graph whole.
 *
 * Values outside the lists below are what an older template may still hold: they pass only where the published
 * version already carries them on that very block, and an agent cannot compose one through this schema.
 */
class CBPAiGetUserActivity extends CBPGetUserActivity implements IBPActivityAiDescription
{
	private const YES = 'Y';
	private const NO = 'N';

	public function __construct($name = 'getuseractivity')
	{
		parent::__construct($name);
	}

	public function getAiDescribedSettings(array $documentType): SettingCollection
	{
		$settings = new SettingCollection();

		$settings->add(new Setting(
			name: 'UserType',
			description: 'How the block picks one person out of the people listed in UserParameter.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::SELECT),
			required: true,
			options: $this->userTypeOptions(),
			// No default is published, though the dialog opens on "random": a published default completes a
			// name the agent left out, and completing THIS one would hide the refusal instead of standing in
			// for the value. Nothing writes it into the block - the reverse converter carries values, it does
			// not fill them in - so a block saved without a type reaches a runtime whose every branch tests
			// the type for equality ({@see CBPGetUserActivity::execute()}) and falls through to the reserve
			// people, which is not "one of them at random" at all.
			allowSelection: true,
		));

		$settings->add(new Setting(
			name: 'UserParameter',
			description:
				'The people to pick from. Required and never empty: with nobody listed the block has nothing to'
				. ' choose between and refuses to be saved.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::USER),
			required: true,
			multiple: true,
		));

		$settings->add(new Setting(
			name: 'ReserveUserParameter',
			description:
				'Whom to fall back on when the pick above yields nobody - everyone listed is inactive, absent or'
				. ' off the clock. Leave it out and the block simply returns nobody.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::USER),
			multiple: true,
		));

		$settings->add(new Setting(
			name: 'MaxLevel',
			description:
				'How many levels up the department tree to climb when UserType is "boss": 1 is the immediate'
				. ' head, and 1 is what to send unless a higher head is wanted. Ignored by the other types.'
				. ' Left out entirely, the block climbs the whole chain of heads rather than stopping at the'
				. ' first one, so the level is worth stating.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::INT),
			// No default is published, though the dialog opens on "1": nothing writes it into a block the
			// agent left it out of - the reverse converter carries values, it does not fill them in - and the
			// runtime reads the absent value as "no limit" ({@see CBPGetUserActivity::execute()} tests
			// `$maxLevel > 0`). A published default would promise the immediate head and deliver the whole
			// chain, which is what the recommended value above says instead.
			minimum: 1,
			maximum: 10,
		));

		$settings->add($this->makeFlag(
			name: 'SkipAbsent',
			description: 'Whether people who are away are passed over when picking from UserParameter.',
			defaultValue: self::YES,
		));

		$settings->add($this->makeFlag(
			name: 'SkipAbsentReserve',
			description:
				'The same rule for ReserveUserParameter. "N" lets an absent person be chosen as the fallback,'
				. ' which is the point of having one.',
			defaultValue: self::YES,
		));

		$settings->add($this->makeFlag(
			name: 'SkipTimeman',
			description:
				'Whether people whose working day is not open right now are passed over when picking from'
				. ' UserParameter. Needs the time tracking module; without it nobody is passed over.',
			defaultValue: self::NO,
		));

		$settings->add($this->makeFlag(
			name: 'SkipTimemanReserve',
			description: 'The same rule for ReserveUserParameter.',
			defaultValue: self::NO,
		));

		return $settings;
	}

	/**
	 * The types the dialog offers, `lead` among them only where the portal supports cross-functional teams -
	 * the same predicate the dialog is rendered with, so the schema never offers a type the editor hides. On a
	 * portal without it the activity answers `null` for that type and falls through to the reserve, which is
	 * exactly what the agent must not be told to ask for.
	 */
	private function userTypeOptions(): SettingOptionCollection
	{
		$options = (new SettingOptionCollection())
			->add(new SettingOption(id: 'random', name: 'Any one of them, chosen at random'))
			->add(new SettingOption(
				id: 'sequent',
				name: 'The next one in the list, continuing from the previous run of this block',
			))
			->add(new SettingOption(
				id: 'boss',
				name: 'The head of the first listed person, up to MaxLevel levels above them',
			))
		;

		if (static::useLeadType())
		{
			$options->add(new SettingOption(
				id: 'lead',
				name: 'The head of the cross-functional team of the first listed person',
			));
		}

		return $options;
	}

	/**
	 * A "Y"/"N" switch. The four skip flags are the same control four times over, and spelling each of them out
	 * would put four copies of the same option list where a drift between them is invisible.
	 */
	private function makeFlag(string $name, string $description, string $defaultValue): Setting
	{
		return new Setting(
			name: $name,
			description: $description,
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::SELECT),
			options: (new SettingOptionCollection())
				->add(new SettingOption(id: self::YES, name: 'Pass them over'))
				->add(new SettingOption(id: self::NO, name: 'Consider them all the same'))
			,
			defaultValue: $defaultValue,
		);
	}
}
