export type TokenStatus = "waiting" | "serving" | "completed" | "closed" | "cancelled";

export interface QueueToken {
  id: string;
  tokenNumber: string;
  visitorName: string;
  phone: string;
  purpose: string;
  counterName: string;
  status: TokenStatus;
  createdAt: string;
  calledAt?: string;
  completedAt?: string;
  skippedAt?: string;
  notes?: string;
  serviceId?: number;
  queuePosition?: number;
  estimatedWaitMinutes?: number;
}
