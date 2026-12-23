import { courses } from '../data/courses.ts';

const PAD_KM = 0.9;
const boxes = Object.fromEntries(
  courses.map((c) => {
    const lat = c.stops.map((s) => s.lat);
    const lon = c.stops.map((s) => s.lon);
    return [c.slug, [Math.min(...lat) - PAD_KM / 111, Math.min(...lon) - PAD_KM / 89, Math.max(...lat) + PAD_KM / 111, Math.max(...lon) + PAD_KM / 89]];
  }),
);
console.log(JSON.stringify(boxes));
