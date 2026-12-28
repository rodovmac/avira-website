import test from "node:test";
import assert from "node:assert/strict";
import {
  attributes,
  filterKeys,
  matchesFilters,
  options,
} from "../app/catalog-filters.mjs";
import { fields, labels } from "../deploy/admin/desk-fields.mjs";
test("catalogue covers each public artwork field in all four languages", () => {
  for (const kind of ["art", "resale", "project"])
    for (const field of fields(kind)) {
      assert(filterKeys(kind === "project" ? 2 : 1).includes(field));
      assert.equal(labels[field].split("|").length, 4);
    }
  for (const [key, rows] of Object.entries(options))
    for (const row of rows)
      for (const value of row.slice(-4))
        assert(
          matchesFilters(
            { [key]: row[0] },
            { [key]: key === "state" ? row[0] : value },
          ),
          key,
        );
});
test("legacy, translated, custom, price and range matches", () => {
  const work = attributes({
    artist: "Григорий Родов",
    medium: "масло",
    width: 35,
    size: "25 × 35",
    cost: 2000,
  });
  assert(
    matchesFilters(
      {
        author: "родов",
        technique: "Живопись маслом",
        materials: "Масло",
        "height:min": "25",
        "width:max": "35",
        "price:max": "2000",
      },
      work,
    ),
  );
  assert(!matchesFilters({ "height:max": "24" }, work));
  assert(!matchesFilters({ "depth:max": "2" }, work));
  assert(
    !matchesFilters({ "price:max": "3000" }, { ...work, currency: "USD" }),
  );
  assert(
    matchesFilters(
      {
        style: "Реализм",
        pickup: "true",
        base: "Старая доска",
        "year:min": "2000",
      },
      { style: "Realism", pickup: true, base: "Старая доска", year: "2025" },
    ),
  );
  assert(!matchesFilters({ pickup: "false" }, {}));
});
