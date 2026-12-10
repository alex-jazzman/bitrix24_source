// A participant card holds two video elements, and the media in them is not interchangeable: a
// live screen belongs to the big element and the camera of whoever shares it to the round preview
// over it. The card assigns the roles by the kind of renderer it is given, so crossed kinds look
// correct from inside the card while the picture is swapped. That is why the record names the
// media in each role and not only the roles: id and size of the track tell a wrong kind from the
// media layer apart from a card that placed a right one badly.
const NO_MEDIA = 'none';

export function describeRendererRole(renderer: ?Object): Object
{
	const track = renderer?.stream?.getVideoTracks?.()[0] ?? null;
	const settings = track?.getSettings?.() ?? {};

	return {
		kind: renderer?.kind ?? NO_MEDIA,
		trackId: track?.id ?? null,
		width: settings.width ?? null,
		height: settings.height ?? null,
	};
}

export function describeRendererRoles({ videoRenderer, previewRenderer }): Object
{
	return {
		main: describeRendererRole(videoRenderer),
		preview: describeRendererRole(previewRenderer),
	};
}

// The roles are the pair of kinds: media that changed inside an unchanged role is the normal course
// of a call -- a republished camera, a new layer of the same screen -- and belongs in no log.
export function rendererRolesKey(roles: Object): string
{
	return `${roles.main.kind}/${roles.preview.kind}`;
}
