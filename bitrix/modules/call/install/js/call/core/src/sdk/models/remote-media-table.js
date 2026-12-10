import { Track } from './track';

// The kind of a remote medium comes from the signaling, while the Track that carries it lives on
// and gets its media object replaced. The table keeps the two in step through a pair of invariants:
// one source holds one Track, and one media object belongs to one source. Every record the table
// had to give up is reported back, so the caller can announce the freed kind and log the crossing.
export const RemoteMediaDetachReason = {
	Sid: 'sid',
	Media: 'media',
};

// Table keys are source ids, and an object key is always a string: numeric kinds have to be
// restored so a reported source is comparable with the one the caller passed in.
function restoreSource(key: string)
{
	const numeric = Number(key);

	return key === '' || Number.isNaN(numeric) ? key : numeric;
}

function detachCrossedSources({ tracks, sid, source, mediaTrack }): Array<Object>
{
	const detached = [];

	Object.keys(tracks).forEach((key) => {
		if (String(key) === String(source))
		{
			return;
		}

		const track = tracks[key];
		if (!track)
		{
			return;
		}

		let reason = null;
		if (track.id === sid)
		{
			// The sid changed its kind, so the record under the previous kind is dead.
			reason = RemoteMediaDetachReason.Sid;
		}
		else if (mediaTrack && track.track === mediaTrack)
		{
			// The media object moved to another kind, so the previous record holds what is not its own.
			reason = RemoteMediaDetachReason.Media;
		}

		if (reason)
		{
			// eslint-disable-next-line no-param-reassign -- the caller owns the table, it is kept in place
			delete tracks[key];
			detached.push({ source: restoreSource(key), track, reason });
		}
	});

	return detached;
}

export function attachRemoteMedia({ tracks, sid, source, mediaTrack }): Object
{
	const detached = detachCrossedSources({ tracks, sid, source, mediaTrack });
	// Only a key the table owns can hold a Track: an inherited one would answer with a member of
	// the prototype.
	const current = Object.hasOwn(tracks, source) ? tracks[source] : null;

	let track = null;
	if (current && current.id === sid)
	{
		// The camera placeholder without media and a repeated subscription of the same kind: the
		// object is the same one, only the media behind it arrives or is renewed.
		track = current;
		if (mediaTrack)
		{
			track.setTrack(mediaTrack);
		}
	}
	else
	{
		track = new Track(sid, source, mediaTrack);
	}

	// eslint-disable-next-line no-param-reassign -- the caller owns the table, it is kept in place
	tracks[source] = track;

	return { track, detached };
}

export function releaseRemoteMedia({ tracks, source }): ?Track
{
	if (!tracks || !Object.hasOwn(tracks, source))
	{
		return null;
	}

	const track = tracks[source] ?? null;
	// eslint-disable-next-line no-param-reassign -- the caller owns the table, it is kept in place
	delete tracks[source];

	return track;
}
