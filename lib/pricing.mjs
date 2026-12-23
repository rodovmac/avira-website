export const futurePrice = (n) =>
  (n +
    Math.floor(
      (n * (n <= 50000 ? 20 : n <= 150000 ? 15 : n <= 300000 ? 12 : 10) + 50) /
        100,
    )) /
  100
// Future tariffs cannot take effect from a calendar transition alone.
export const price = (agorot) => agorot / 100
