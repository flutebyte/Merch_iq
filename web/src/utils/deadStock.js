// Dead stock = units sitting on the shelf that aren't selling.
// A product counts once it has stock and has gone DEAD_STOCK_DAYS without a sale
// (or, if it has never sold, has been in the system that long).
// Missing price/quantity is a data-completeness issue handled by the Action Center, not dead stock.
export const DEAD_STOCK_DAYS = 60;

export function idleDays(p) {
  if (p.daysUnmoved != null) return p.daysUnmoved;
  if (!p.createdAt) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(p.createdAt).getTime()) / 86400000));
}

export function isDeadStock(p, totalQty) {
  return totalQty > 0 && idleDays(p) >= DEAD_STOCK_DAYS;
}
