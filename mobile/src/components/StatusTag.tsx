import { STATUS_LABEL } from "@/lib/format";
import type { BookingStatus } from "@/lib/types";
import { Tag } from "./ui";

export function StatusTag({ status }: { status: BookingStatus }) {
  const tone = status === "CONFIRMED" ? "success" : status === "PENDING_PAYMENT" ? "warn" : status === "COMPLETED" ? "brand" : "muted";
  return <Tag label={STATUS_LABEL[status]} tone={tone} />;
}
