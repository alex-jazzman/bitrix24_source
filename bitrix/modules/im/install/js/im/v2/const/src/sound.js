export const SoundType = {
	reminder: 'reminder',
	newMessage1: 'newMessage1',
	newMessage2: 'newMessage2',
	send: 'send',
	dialtone: 'dialtone',
	ringtone: 'ringtone',
	ringtoneModern: 'ringtoneModern',
	start: 'start',
	stop: 'stop',
	error: 'error',
};

export const SoundCategory = Object.freeze({
	messages: 'messages',
	notifications: 'notifications',
	calls: 'calls',
	service: 'service',
});

export const SoundTypeCategory = Object.freeze({
	[SoundType.newMessage1]: SoundCategory.messages,
	[SoundType.newMessage2]: SoundCategory.messages,
	[SoundType.reminder]: SoundCategory.notifications,
	[SoundType.ringtone]: SoundCategory.calls,
	[SoundType.ringtoneModern]: SoundCategory.calls,
	[SoundType.dialtone]: SoundCategory.calls,
	[SoundType.start]: SoundCategory.calls,
	[SoundType.send]: SoundCategory.service,
	[SoundType.stop]: SoundCategory.service,
	[SoundType.error]: SoundCategory.service,
});

export const SoundCategoryPreview = Object.freeze({
	[SoundCategory.messages]: SoundType.newMessage1,
	[SoundCategory.notifications]: SoundType.reminder,
	[SoundCategory.calls]: SoundType.ringtoneModern,
	[SoundCategory.service]: SoundType.send,
});
