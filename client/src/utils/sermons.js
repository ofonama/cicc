export function searchSermons(sermons, searchQuery) {
  const query = searchQuery.trim().toLocaleLowerCase();
  if (!query) return sermons;

  return sermons.filter((sermon) =>
    [sermon.title, sermon.url].some((value) =>
      value?.toLocaleLowerCase().includes(query),
    ),
  );
}
