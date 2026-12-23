import { checkedOn, genrank } from '../lib/site.ts';

/** 열려 있거나 담아 둔 화면이 지난 측정 주의 것인지 견줄 때 읽는다. */
export const GET = () => new Response(JSON.stringify({ week: genrank.latestWeek, checkedOn }));
