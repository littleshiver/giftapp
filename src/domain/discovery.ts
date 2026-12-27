import type { DiscoverySuggestion } from "./discoveryTypes";
export type { Audience, Relationship, Category, DiscoverySuggestion } from "./discoveryTypes";
export { ideaFromDiscovery, suggestionFits, suggestionName, suggestionPrice } from "./discoveryTypes";
// The discovery catalog is shared by the main Ideas experience and the
// interactive first-run guide. Keep one source for IDs, images and copy.
import artbook from "../assets/discovery/artbook-hires.jpg?inline";
import blanket from "../assets/discovery/blanket-hires.jpg?inline";
import mug from "../assets/discovery/mug-hires.jpg?inline";
import candle from "../assets/discovery/candle-hires.jpg?inline";

export const discoverySuggestions: DiscoverySuggestion[] = [
  { id: "discovery:ceramic-mug", name: "Ceramic mug", image: mug, price: 1200,
    note: "Handmade styles and different glazes",
    nameRu: "Керамическая кружка", noteRu: "Ручная работа и разные глазури",
    audiences: ["adult"], relationships: ["close", "friend", "colleague", "acquaintance"], category: "home" },
  { id: "discovery:throw-blanket", name: "Throw blanket", image: blanket, price: 2100,
    note: "Soft textures and cozy corners",
    nameRu: "Плед", noteRu: "Мягкий и уютный",
    audiences: ["adult", "child"], relationships: ["close", "friend"], category: "home" },
  { id: "discovery:art-book", name: "Art book", image: artbook, price: 1800,
    note: "Art, photography and illustration",
    nameRu: "Книга об искусстве", noteRu: "Живопись, фотография и иллюстрация",
    audiences: ["adult"], relationships: ["close", "friend", "acquaintance"], category: "books" },
  { id: "discovery:scented-candle", name: "Scented candle", image: candle, price: 900,
    note: "Atmospheric gifts for the home",
    nameRu: "Ароматическая свеча", noteRu: "Для уютного вечера дома",
    audiences: ["adult"], relationships: ["close", "friend", "colleague", "acquaintance"], category: "home" },
];

