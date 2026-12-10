import { avatarFallbackColor } from 'note.ui.avatar-stack';

export function participant(user)
{
	return {
		id: user.id,
		name: user.name || user.title || '',
		avatar: user.photoUrl || user.avatar || '',
		color: user.color || avatarFallbackColor(user.id),
	};
}
