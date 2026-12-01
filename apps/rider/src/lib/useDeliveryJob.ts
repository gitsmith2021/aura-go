import { router } from 'expo-router';
import { useEffect } from 'react';
import { deliveryPath, stepOf, type Step } from './job';
import { useRider, type Job } from './rider';

/**
 * The acknowledged job a delivery screen shows, kept in step with the server:
 * if the order moved on (e.g. picked up), the screen replaces itself with the right step.
 * `gone` = the job no longer belongs to this rider (cancelled, reassigned or finished).
 */
export function useDeliveryJob(orderId: string | undefined, step: Step): { job: Job | null; gone: boolean } {
  const { job, loading } = useRider();
  const mine = job && job.assignmentStatus === 'acknowledged' && job.order.id === orderId ? job : null;
  const status = mine?.order.status;

  useEffect(() => {
    if (mine && status && stepOf(status) !== step) router.replace(deliveryPath(mine.order.id, status));
  }, [mine, status, step]);

  return { job: mine, gone: !mine && !loading };
}
