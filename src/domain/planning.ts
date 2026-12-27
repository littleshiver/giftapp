import type { AppData, Event, Idea } from "./models";
import { enabledEvents, giftsFor } from "./selectors";
import { today } from "../utils/format";

/** Events a gift for this person can go to: theirs first, nearest first, no past ones. */
export function giftEventOptions(data: AppData, personId: string, keepId = "", from = today()) {
  const allowed = (event: Event) =>
    event.kind !== "birthday" || event.people.length !== 1 || event.people[0] === personId;
  const upcoming = enabledEvents(data).filter((event) => event.date >= from && allowed(event));
  const own = upcoming.filter((event) => event.people.includes(personId));
  const other = upcoming.filter((event) => !event.people.includes(personId));
  // An event that is already chosen stays selectable even after its date.
  const kept = data.events.find((event) => event.id === keepId);
  if (kept && allowed(kept) && !upcoming.includes(kept)) own.unshift(kept);
  return { own, other };
}
export const nearestEventId = (data: AppData, personId: string, from = today()) =>
  personId ? giftEventOptions(data, personId, "", from).own[0]?.id ?? "" : "";

/** The gift made from this idea, if it is planned for some event. */
export const plannedGift = (data: AppData, idea: Pick<Idea, "id">) =>
  data.gifts.find((gift) => gift.sourceIdeaId === idea.id);

export type EventStatus =
  | { kind: "nobody" }
  | { kind: "missing"; people: number }
  | { kind: "to_buy"; count: number }
  | { kind: "ready" };
/** What is still left to do for an event, most urgent first. */
export function eventStatus(data: AppData, event: Event): EventStatus {
  if (!event.people.length) return { kind: "nobody" };
  const missing = event.people.filter((id) => !giftsFor(data, event.id, id).length).length;
  if (missing) return { kind: "missing", people: missing };
  const count = giftsFor(data, event.id).filter((gift) => gift.status === "to_buy").length;
  return count ? { kind: "to_buy", count } : { kind: "ready" };
}
