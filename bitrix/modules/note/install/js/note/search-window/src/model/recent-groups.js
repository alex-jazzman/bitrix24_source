export function groupRecent(items, now = new Date())
{
	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const yesterday = new Date(today);
	yesterday.setDate(today.getDate() - 1);
	const week = new Date(today);
	week.setDate(today.getDate() - ((today.getDay() + 6) % 7));
	const tomorrow = new Date(today);
	tomorrow.setDate(today.getDate() + 1);
	const groups = { today: [], yesterday: [], week: [], earlier: [] };

	items.forEach((item) => {
		const viewedAt = new Date(item.viewedAt);
		if (viewedAt >= today && viewedAt < tomorrow)
		{
			groups.today.push(item);
		}
		else if (viewedAt >= yesterday && viewedAt < today)
		{
			groups.yesterday.push(item);
		}
		else if (viewedAt >= week && viewedAt < yesterday)
		{
			groups.week.push(item);
		}
		else
		{
			groups.earlier.push(item);
		}
	});

	return groups;
}
