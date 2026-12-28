import { flags, labels, shipping } from "../deploy/admin/desk-fields.mjs";
import { filterKeys, isRange, options } from "./catalog-filters.mjs";
import { numericChoices } from "./artwork-options.mjs";

export function CatalogFilters({ t, l, tab, filters, setFilters, works }) {
  const update = (key, value) =>
    setFilters((prev) => {
      const next = { ...prev };
      if (value) next[key] = value;
      else delete next[key];
      return next;
    });
  const bind = (key) => ({
    value: filters[key] || "",
    onChange: (e) => update(key, e.target.value),
  });
  const groups = [
    [
      "Поиск и цена|חיפוש ומחיר|البحث والسعر|Search and price",
      "title author state price currency bargain description",
    ],
    [
      "Характеристики картины|מאפייני היצירה|خصائص اللوحة|Artwork details",
      "style genre theme technique materials base colors year",
    ],
    [
      "Размеры и оформление|מידות ומסגור|الأبعاد والتأطير|Dimensions and framing",
      "width height depth orientation stretcher frame signature certificate",
    ],
    [
      tab === 2
        ? "Условия заказа|תנאי הזמנה|شروط الطلب|Commission terms"
        : "Перепродажа|מכירה חוזרת|إعادة البيع|Resale",
      tab === 2 ? "duration terms payment" : "origin condition documents",
    ],
    [
      "Получение работы|קבלת היצירה|استلام اللوحة|Delivery and pickup",
      shipping.join(" "),
    ],
    ["Видео|וידאו|فيديو|Video", "caption"],
  ];
  const keys = filterKeys(tab);
  function control(field) {
    const name = t(
      field === "state" ? "Статус|מצב|الحالة|Status" : labels[field],
    ).split(" · ")[0];
    if (isRange(field))
      return (
        <div key={field}>
          {name}
          {["price", "fee"].includes(field)
            ? " · " + (filters.currency || "ILS")
            : ""}
          <div className="rangePair">
            {["min", "max"].map((bound, i) => {
              const hint = t(i ? "До|עד|إلى|To" : "От|מ־|من|From");
              return (
                <input
                  key={bound}
                  aria-label={name + " " + hint}
                  placeholder={hint}
                  type="number"
                  min="0"
                  step={field === "year" ? 1 : "any"}
                  list={"range-" + field}
                  {...bind(field + ":" + bound)}
                />
              );
            })}
          </div>
          {numericChoices[field] && (
            <datalist id={"range-" + field}>
              {numericChoices[field].map((v) => (
                <option value={v} key={v} />
              ))}
            </datalist>
          )}
        </div>
      );
    const rows = options[field];
    const entries = flags.includes(field)
      ? [
          ["true", t("Да|כן|نعم|Yes")],
          ["false", t("Нет|לא|لا|No")],
        ]
      : rows?.map((row) => [row[0], row[row.length === 5 ? l + 1 : l]]);
    if (rows && rows[0].length === 4) {
      for (const v of new Set(works.map((w) => w[field]).filter(Boolean)))
        if (
          !rows.some((row) =>
            row.some((x) => x.toLowerCase() === String(v).toLowerCase()),
          )
        )
          entries.push([v, v]);
    }
    return (
      <label key={field}>
        {name}
        {entries ? (
          <select {...bind(field)}>
            <option value="">{t("Любой вариант|הכול|الكل|Any")}</option>
            {entries.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        ) : (
          <input type="search" {...bind(field)} />
        )}
      </label>
    );
  }
  return (
    <div className="catalogFields">
      {groups.map(([name, list], i) => {
        const fields = list.split(" ").filter((f) => keys.includes(f));
        const count = fields.filter((f) =>
          Object.keys(filters).some((k) => k.split(":")[0] === f),
        ).length;
        return (
          <details key={name.split("|")[0]} open={i === 0}>
            <summary>
              {t(name)} {count ? " · " + count : ""}
            </summary>
            <div>{fields.map(control)}</div>
          </details>
        );
      })}
    </div>
  );
}
