/** 이 기기에만 남기는 값: 걸음, 집에서 걸리는 시간, 마지막 계획 */
export const store = {
  get: (): Record<string, string> => {
    try {
      return Object(JSON.parse(localStorage.getItem('haegeoreum') ?? '{}'));
    } catch {
      return {};
    }
  },
  set: (v: Record<string, string>) => {
    try {
      localStorage.setItem('haegeoreum', JSON.stringify({ ...store.get(), ...v }));
    } catch {}
  },
};
