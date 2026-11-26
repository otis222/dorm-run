import { useQuery } from '@tanstack/react-query';

import { repos } from '@/data/repos';
import { bodyBase, bmi, type BodyBase } from '@/domain/rules';
import { qk } from '@/lib/queryClient';

export function useMyBody() {
  return useQuery({ queryKey: qk.body, queryFn: () => repos.body.getBody() });
}

export function useLatestWeight() {
  return useQuery({ queryKey: qk.latestWeight, queryFn: () => repos.body.latestWeight() });
}

/** 本人的真實體型（只給本人看）；資料還沒齊時用 normal */
export function useMyBodyBase(): BodyBase {
  const body = useMyBody();
  const weight = useLatestWeight();
  if (!body.data || !weight.data) return 'normal';
  return bodyBase(bmi(body.data.heightCm, weight.data.weightKg));
}
