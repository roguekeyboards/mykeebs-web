export type ItemNoun = { one: string; other: string };

export function countSuffix(total: number, filtered: boolean, noun: ItemNoun): string {
	const word = total === 1 ? noun.one : noun.other;
	return filtered ? `of ${total} ${word}` : word;
}
