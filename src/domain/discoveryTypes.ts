import type { Idea } from "./models";
import { currencyCode, t } from "../utils/format";

export type Audience = "adult" | "child";
export type Relationship = "close" | "friend" | "colleague" | "acquaintance";
export type Category = "home" | "books";
export interface DiscoverySuggestion {
  id: string;
  name: string;
  image: string;
  price: number;
  note: string;
  nameRu: string;
  noteRu: string;
  audiences: Audience[];
  relationships: Relationship[];
  category: Category;
}
export const suggestionName = (item: DiscoverySuggestion) => t(item.name, item.nameRu || item.name);
export const suggestionNote = (item: DiscoverySuggestion) => t(item.note, item.noteRu || item.note);
/** Catalog prices are in rubles; other currencies start without a price. */
export const suggestionPrice = (item: DiscoverySuggestion) => currencyCode === "RUB" ? item.price : 0;
/** One line about who the idea suits, e.g. "For a friend, colleague". */
export function suggestionFits(item: DiscoverySuggestion) {
  if (item.relationships.length === 4) return t("Suits almost anyone", "Подойдёт почти любому");
  const names: Record<Relationship, string> = {
    close: t("someone close", "близкому"), friend: t("a friend", "другу"),
    colleague: t("a colleague", "коллеге"), acquaintance: t("an acquaintance", "знакомому"),
  };
  const list = item.relationships.map((key) => names[key]).join(", ");
  return t("For ", "Подойдёт ") + list + (item.audiences.includes("child") ? t(", children too", ", ребёнку") : "");
}
/** Snapshot conversion: testable without importing web image assets. */
export function ideaFromDiscovery(suggestion: DiscoverySuggestion, personId: string, id: string): Idea {
  return {
    id, name: suggestionName(suggestion), personId, price: suggestionPrice(suggestion),
    image: suggestion.image, note: suggestionNote(suggestion), link: "",
    sourceDiscoveryId: suggestion.id,
  };
}
