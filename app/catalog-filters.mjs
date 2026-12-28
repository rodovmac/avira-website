import { choices } from "./artwork-options.mjs";
import {
  fields,
  flags,
  numbers,
  states,
} from "../deploy/admin/desk-fields.mjs";

export const filterKeys = (tab) => [
  "state",
  ...new Set(
    tab === 2 ? fields("project") : [...fields("art"), ...fields("resale")],
  ),
];
export const options = {
  ...choices,
  state: Object.entries(states).map(([key, label]) => [
    key,
    ...label.split("|"),
  ]),
  currency: ["ILS", "USD", "EUR", "GBP"].map((c) => [c, c, c, c, c]),
};
const fold = (s) =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replaceAll("ё", "е");
export function matchesFilters(filters, values) {
  return Object.entries(filters).every(([key, query]) => {
    const [field, bound] = key.split(":");
    const raw = values[field];
    if (bound) {
      if (
        (field === "price" || field === "fee") &&
        values.currency !== (filters.currency || "ILS")
      )
        return false;
      if (raw == null || !String(raw).trim()) return false;
      const n = Number(String(raw).replace(",", "."));
      return bound === "min" ? n >= Number(query) : n <= Number(query);
    }
    if (flags.includes(field)) return raw != null && String(raw) === query;
    if (options[field]) {
      if (field === "state" || field === "currency") return raw === query;
      const row = options[field].find((r) => r[0] === query);
      return row
        ? row.some((name) => fold(name) === fold(raw))
        : fold(raw) === fold(query);
    }
    return fold(query)
      .split(/\s+/)
      .every((word) => fold(raw).includes(word));
  });
}
export function attributes(work) {
  const v = work.card?.v || {};
  const width = v.width || work.width || undefined;
  const height =
    v.height ||
    work.height ||
    work.size?.split(" × ")[0]?.replace(",", ".") ||
    undefined;
  const medium = v.technique || work.medium;
  const index = choices.materials.findIndex((row) =>
    row.some((s) => fold(s) === fold(medium)),
  );
  return {
    ...v,
    width,
    height,
    title: work.title,
    author: v.author || work.artist,
    description: v.description || work.description,
    state: work.card?.state || "sale",
    currency: v.currency || "ILS",
    price: v.price || work.cost,
    materials: v.materials || (index >= 0 ? medium : ""),
    technique: index >= 0 && index < 3 ? choices.technique[index][0] : medium,
    orientation:
      v.orientation ||
      (width && height
        ? choices.orientation[
            +width > +height ? 0 : +width < +height ? 1 : 2
          ][0]
        : ""),
  };
}
export const isRange = (field) => numbers.includes(field);
