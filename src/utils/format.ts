import type { EventRecord } from "../types";

export const formatEventDate = (startsAt: string) =>
  new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(startsAt));

export const formatCheckInTime = (value?: string | null) => {
  if (!value) {
    return "Not arrived";
  }

  return `Arrived ${new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value))}`;
};

export const countArrivals = (event: EventRecord) =>
  event.guests.filter((guest) => guest.status === "ARRIVED").length;
